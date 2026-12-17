using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Text.Json;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Orders;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Modules.Catalog;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace LedgerAI.Api.Modules.Operations;

/// <summary>
/// Orchestrates the Orders lifecycle: unit conversion, fractional checks, credit exposure,
/// human-in-the-loop approval routing, FEFO batch stock reservations, and cancellations.
/// </summary>
public class OrderLifecycleService : IOrderLifecycleService
{
    private const decimal AiApprovalConfidenceThreshold = 0.85m;

    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<OrderLifecycleService> _logger;

    public OrderLifecycleService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<OrderLifecycleService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public static decimal CalculateOrderTotal(IEnumerable<OrderItem> items) =>
        Round4(items.Sum(i => Round4(i.OrderedQuantity * i.OrderedUnitPrice)));

    public async Task<Result<OrderLifecycleResult>> CreateAndRouteOrderAsync(
        CreateOrderDto dto,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<OrderLifecycleResult>("Tenant context is not set.");

        if (dto.Items is null || dto.Items.Count == 0)
            return Result.Failure<OrderLifecycleResult>("Order must contain at least one line item.");

        if (dto.AiConfidenceScore.HasValue && (dto.AiConfidenceScore.Value < 0m || dto.AiConfidenceScore.Value > 1m))
            return Result.Failure<OrderLifecycleResult>("AiConfidenceScore must be between 0 and 1.");

        var metadataJson = string.IsNullOrWhiteSpace(dto.ExecutionMetadataJson) ? "{}" : dto.ExecutionMetadataJson.Trim();
        if (!IsValidJson(metadataJson))
            return Result.Failure<OrderLifecycleResult>("ExecutionMetadataJson must be valid JSON.");

        var idempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey)
            ? Guid.NewGuid().ToString()
            : dto.IdempotencyKey.Trim();

        try
        {
            var existingIdempotent = await _context.Orders
                .AsNoTracking()
                .Include(o => o.Items)
                .FirstOrDefaultAsync(
                    o => o.TenantId == tenantId.Value && o.IdempotencyKey == idempotencyKey,
                    cancellationToken);

            if (existingIdempotent is not null)
            {
                var existingReservations = await LoadOrderReservationsAsync(tenantId.Value, existingIdempotent.Id, cancellationToken);
                var existingExposure = ComputeCreditExposure(existingIdempotent.PaymentTerms, existingIdempotent.TotalAmount, existingIdempotent.UpfrontPaidAmount);
                return Result.Success(new OrderLifecycleResult
                {
                    Order = existingIdempotent,
                    CreditExposure = existingExposure,
                    Reservations = existingReservations
                });
            }

            var account = await _context.Accounts
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    a => a.TenantId == tenantId.Value && a.Id == dto.AccountId && a.IsActive && !a.IsDeleted,
                    cancellationToken);

            if (account is null)
                return Result.Failure<OrderLifecycleResult>("Active account not found.");

            var preparedResult = await BuildPreparedItemsAsync(tenantId.Value, dto.Items, cancellationToken);
            if (preparedResult.IsFailure)
                return Result.Failure<OrderLifecycleResult>(preparedResult.Error!);

            var preparedItems = preparedResult.Value;
            var totalAmount = Round4(preparedItems.Sum(i => Round4(i.OrderedQuantity * i.OrderedUnitPrice)));

            var termsResult = ResolvePaymentTermsAndExposure(dto.PaymentTerms, totalAmount, dto.UpfrontPaidAmount);
            if (termsResult.IsFailure)
                return Result.Failure<OrderLifecycleResult>(termsResult.Error!);

            var (upfrontPaid, creditExposure) = termsResult.Value;

            var (targetStatus, requiresApproval, approvalReason) = EvaluateApprovalRouting(
                dto.AiConfidenceScore,
                creditExposure,
                account);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var order = new Order
            {
                TenantId = tenantId.Value,
                AccountId = account.Id,
                OrderStatus = targetStatus,
                PaymentTerms = dto.PaymentTerms,
                TotalAmount = totalAmount,
                UpfrontPaidAmount = upfrontPaid,
                AiConfidenceScore = dto.AiConfidenceScore.HasValue ? Round4(dto.AiConfidenceScore.Value) : null,
                RequiresApproval = requiresApproval,
                ApprovalReason = approvalReason,
                IdempotencyKey = idempotencyKey,
                RawIntentSummary = string.IsNullOrWhiteSpace(dto.RawIntentSummary) ? null : dto.RawIntentSummary.Trim(),
                ExecutionMetadataJson = metadataJson,
                CreatedBy = createdBy,
                Items = preparedItems
            };

            order.OrderCode = $"ORD-{DateTimeOffset.UtcNow:yyyyMMddHHmmss}-{order.Id.ToString("N")[..6].ToUpperInvariant()}";

            foreach (var item in order.Items)
            {
                item.TenantId = tenantId.Value;
                item.OrderId = order.Id;
            }

            await _context.Orders.AddAsync(order, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            IReadOnlyList<StockReservation> reservations = Array.Empty<StockReservation>();

            if (targetStatus == OrderStatus.Validated)
            {
                var reserveResult = await ReserveOrderStockAndCreditAsync(
                    tenantId.Value,
                    order,
                    creditExposure,
                    enforceCreditLimit: true,
                    cancellationToken);

                if (reserveResult.IsFailure)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return Result.Failure<OrderLifecycleResult>(reserveResult.Error!);
                }

                reservations = reserveResult.Value;
                await _context.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new OrderLifecycleResult
            {
                Order = order,
                CreditExposure = creditExposure,
                Reservations = reservations
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error creating order for tenant {TenantId}", tenantId);
            return Result.Failure<OrderLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating order for tenant {TenantId}", tenantId);
            return Result.Failure<OrderLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating order for tenant {TenantId}", tenantId);
            return Result.Failure<OrderLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<OrderLifecycleResult>> UpdatePendingOrderAsync(
        Guid orderId,
        UpdatePendingOrderDto dto,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<OrderLifecycleResult>("Tenant context is not set.");

        if (dto.Items is null || dto.Items.Count == 0)
            return Result.Failure<OrderLifecycleResult>("Order must contain at least one line item.");

        if (dto.AiConfidenceScore.HasValue && (dto.AiConfidenceScore.Value < 0m || dto.AiConfidenceScore.Value > 1m))
            return Result.Failure<OrderLifecycleResult>("AiConfidenceScore must be between 0 and 1.");

        var metadataJson = string.IsNullOrWhiteSpace(dto.ExecutionMetadataJson) ? "{}" : dto.ExecutionMetadataJson.Trim();
        if (!IsValidJson(metadataJson))
            return Result.Failure<OrderLifecycleResult>("ExecutionMetadataJson must be valid JSON.");

        try
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (order is null)
                return Result.Failure<OrderLifecycleResult>("Order not found.");

            if (order.OrderStatus != OrderStatus.PendingApproval)
                return Result.Failure<OrderLifecycleResult>(
                    $"Only PENDING_APPROVAL orders can be edited (current status: {order.OrderStatus}). Use lifecycle actions (/approve, /reject, or /cancel) instead.");

            var account = await _context.Accounts
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    a => a.TenantId == tenantId.Value && a.Id == order.AccountId && a.IsActive && !a.IsDeleted,
                    cancellationToken);

            if (account is null)
                return Result.Failure<OrderLifecycleResult>("Active account not found.");

            var preparedResult = await BuildPreparedItemsAsync(tenantId.Value, dto.Items, cancellationToken);
            if (preparedResult.IsFailure)
                return Result.Failure<OrderLifecycleResult>(preparedResult.Error!);

            var newItems = preparedResult.Value;
            var totalAmount = Round4(newItems.Sum(i => Round4(i.OrderedQuantity * i.OrderedUnitPrice)));

            var termsResult = ResolvePaymentTermsAndExposure(dto.PaymentTerms, totalAmount, dto.UpfrontPaidAmount);
            if (termsResult.IsFailure)
                return Result.Failure<OrderLifecycleResult>(termsResult.Error!);

            var (upfrontPaid, creditExposure) = termsResult.Value;

            var effectiveConfidence = dto.AiConfidenceScore ?? order.AiConfidenceScore;
            var (_, requiresApproval, approvalReason) = EvaluateApprovalRouting(
                effectiveConfidence,
                creditExposure,
                account);

            _context.OrderItems.RemoveRange(order.Items);
            order.Items.Clear();

            foreach (var item in newItems)
            {
                item.TenantId = tenantId.Value;
                item.OrderId = order.Id;
                order.Items.Add(item);
            }

            order.PaymentTerms = dto.PaymentTerms;
            order.TotalAmount = totalAmount;
            order.UpfrontPaidAmount = upfrontPaid;
            order.AiConfidenceScore = effectiveConfidence.HasValue ? Round4(effectiveConfidence.Value) : null;
            order.RequiresApproval = requiresApproval || effectiveConfidence is < AiApprovalConfidenceThreshold;
            order.ApprovalReason = approvalReason;
            order.RawIntentSummary = string.IsNullOrWhiteSpace(dto.RawIntentSummary) ? null : dto.RawIntentSummary.Trim();
            order.ExecutionMetadataJson = metadataJson;

            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(new OrderLifecycleResult
            {
                Order = order,
                CreditExposure = creditExposure,
                Reservations = Array.Empty<StockReservation>()
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error updating pending order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating pending order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating pending order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<OrderLifecycleResult>> ApproveOrderAsync(
        Guid orderId,
        ApproveOrderDto? dto = null,
        Guid? currentUserId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<OrderLifecycleResult>("Tenant context is not set.");

        try
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (order is null)
                return Result.Failure<OrderLifecycleResult>("Order not found.");

            if (order.OrderStatus != OrderStatus.PendingApproval)
                return Result.Failure<OrderLifecycleResult>($"Only PENDING_APPROVAL orders can be approved (current status: {order.OrderStatus}).");

            var approverId = await ResolveApproverUserIdAsync(tenantId.Value, dto?.ApprovedBy ?? currentUserId, cancellationToken);
            if (!approverId.HasValue)
                return Result.Failure<OrderLifecycleResult>("An active tenant user (ApprovedBy) is required to satisfy approval audit constraints.");

            var creditExposure = ComputeCreditExposure(order.PaymentTerms, order.TotalAmount, order.UpfrontPaidAmount);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            order.OrderStatus = OrderStatus.Validated;
            order.RequiresApproval = false;
            order.ApprovedBy = approverId.Value;
            order.ApprovedAt = DateTimeOffset.UtcNow;

            if (!string.IsNullOrWhiteSpace(dto?.Notes))
                order.ApprovalReason = dto.Notes.Trim();

            var reserveResult = await ReserveOrderStockAndCreditAsync(
                tenantId.Value,
                order,
                creditExposure,
                enforceCreditLimit: false,
                cancellationToken);

            if (reserveResult.IsFailure)
            {
                await transaction.RollbackAsync(cancellationToken);
                return Result.Failure<OrderLifecycleResult>(reserveResult.Error!);
            }

            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "ORDER_APPROVED",
                "Order",
                order.Id,
                oldValues: new { OrderStatus = nameof(OrderStatus.PendingApproval) },
                newValues: new { OrderStatus = nameof(OrderStatus.Validated), order.TotalAmount, CreditExposure = creditExposure },
                userId: approverId.Value,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new OrderLifecycleResult
            {
                Order = order,
                CreditExposure = creditExposure,
                Reservations = reserveResult.Value
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error approving order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation approving order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error approving order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<OrderLifecycleResult>> RejectOrderAsync(
        Guid orderId,
        RejectOrderDto? dto = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<OrderLifecycleResult>("Tenant context is not set.");

        try
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (order is null)
                return Result.Failure<OrderLifecycleResult>("Order not found.");

            if (order.OrderStatus != OrderStatus.PendingApproval)
                return Result.Failure<OrderLifecycleResult>($"Only PENDING_APPROVAL orders can be rejected (current status: {order.OrderStatus}).");

            order.OrderStatus = OrderStatus.Rejected;
            order.RequiresApproval = false;
            if (!string.IsNullOrWhiteSpace(dto?.Reason))
                order.ApprovalReason = dto.Reason.Trim();

            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "ORDER_REJECTED",
                "Order",
                order.Id,
                oldValues: new { OrderStatus = nameof(OrderStatus.PendingApproval) },
                newValues: new { OrderStatus = nameof(OrderStatus.Rejected), order.ApprovalReason },
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(new OrderLifecycleResult
            {
                Order = order,
                CreditExposure = 0m,
                Reservations = Array.Empty<StockReservation>()
            });
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error rejecting order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<OrderLifecycleResult>> CancelOrderAsync(
        Guid orderId,
        CancelOrderDto? dto = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<OrderLifecycleResult>("Tenant context is not set.");

        try
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (order is null)
                return Result.Failure<OrderLifecycleResult>("Order not found.");

            if (order.OrderStatus is not (OrderStatus.PendingApproval or OrderStatus.Validated))
                return Result.Failure<OrderLifecycleResult>($"Only PENDING_APPROVAL or VALIDATED orders can be cancelled (current status: {order.OrderStatus}).");

            var previousStatus = order.OrderStatus;
            var creditExposure = ComputeCreditExposure(order.PaymentTerms, order.TotalAmount, order.UpfrontPaidAmount);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var openReservations = await _context.StockReservations
                .AsNoTracking()
                .Where(r => r.TenantId == tenantId.Value
                            && r.OrderId == order.Id
                            && (r.ReservedQuantity - r.ReleasedQuantity - r.CommittedQuantity) > 0m)
                .ToListAsync(cancellationToken);

            foreach (var reservation in openReservations)
            {
                await ReleaseStockReservationAsync(tenantId.Value, reservation.Id, cancellationToken);
            }

            if (previousStatus == OrderStatus.Validated && creditExposure > 0m)
            {
                await ApplyAccountBalanceDeltaAsync(
                    tenantId.Value,
                    order.AccountId,
                    balanceDelta: 0m,
                    reservedCreditDelta: -creditExposure,
                    enforceCreditLimit: false,
                    cancellationToken);
            }

            order.OrderStatus = OrderStatus.Cancelled;
            order.RequiresApproval = false;
            if (!string.IsNullOrWhiteSpace(dto?.Reason))
                order.ApprovalReason = dto.Reason.Trim();

            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "ORDER_CANCELLED",
                "Order",
                order.Id,
                oldValues: new { OrderStatus = previousStatus.ToString(), CreditExposure = creditExposure },
                newValues: new { OrderStatus = nameof(OrderStatus.Cancelled), ReleasedReservations = openReservations.Count },
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            var updatedReservations = await LoadOrderReservationsAsync(tenantId.Value, order.Id, cancellationToken);

            return Result.Success(new OrderLifecycleResult
            {
                Order = order,
                CreditExposure = 0m,
                Reservations = updatedReservations
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error cancelling order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation cancelling order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error cancelling order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<OrderLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<bool>> DeleteOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<bool>("Tenant context is not set.");

        try
        {
            var order = await _context.Orders
                .Include(o => o.Items)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (order is null)
                return Result.Failure<bool>("Order not found.");

            if (order.OrderStatus is OrderStatus.Validated or OrderStatus.Committed)
            {
                var guidance = order.OrderStatus == OrderStatus.Validated
                    ? "Use POST /api/orders/{id}/cancel to release reservations and cancel first."
                    : "Committed orders are linked to invoicing/ledger history; use invoice return or void flows instead.";
                return Result.Failure<bool>($"Cannot delete a {order.OrderStatus} order. {guidance}");
            }

            var hasActiveReservations = await _context.StockReservations
                .AsNoTracking()
                .AnyAsync(
                    r => r.TenantId == tenantId.Value
                         && r.OrderId == order.Id
                         && (r.ReservedQuantity - r.ReleasedQuantity - r.CommittedQuantity) > 0m,
                    cancellationToken);

            if (hasActiveReservations)
                return Result.Failure<bool>("Cannot delete order with active stock reservations. Use POST /api/orders/{id}/cancel first.");

            var hasLinkedInvoices = await _context.Invoices
                .AsNoTracking()
                .AnyAsync(i => i.TenantId == tenantId.Value && i.OrderId == order.Id, cancellationToken);

            if (hasLinkedInvoices)
                return Result.Failure<bool>("Cannot delete order because it is referenced by one or more invoices.");

            var hasLinkedLedger = await _context.LedgerEntries
                .AsNoTracking()
                .AnyAsync(e => e.TenantId == tenantId.Value && e.OrderId == order.Id, cancellationToken);

            if (hasLinkedLedger)
                return Result.Failure<bool>("Cannot delete order because it is referenced by ledger entries.");

            _context.Orders.Remove(order);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(true);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation deleting order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<bool>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deleting order {OrderId} for tenant {TenantId}", orderId, tenantId);
            return Result.Failure<bool>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<StockReservation>>> GetOrderReservationsAsync(
        Guid orderId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<StockReservation>>("Tenant context is not set.");

        try
        {
            var orderExists = await _context.Orders
                .AsNoTracking()
                .AnyAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

            if (!orderExists)
                return Result.Failure<IReadOnlyList<StockReservation>>("Order not found.");

            var reservations = await LoadOrderReservationsAsync(tenantId.Value, orderId, cancellationToken);
            return Result.Success(reservations);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving reservations for order {OrderId} and tenant {TenantId}", orderId, tenantId);
            return Result.Failure<IReadOnlyList<StockReservation>>(ex.Message);
        }
    }

    private async Task<Result<List<OrderItem>>> BuildPreparedItemsAsync(
        Guid tenantId,
        IReadOnlyList<CreateOrderItemDto> itemDtos,
        CancellationToken cancellationToken)
    {
        var productIds = itemDtos.Select(i => i.ProductId).Distinct().ToList();
        var warehouseIds = itemDtos.Select(i => i.WarehouseId).Distinct().ToList();
        var unitIds = itemDtos.Select(i => i.OrderedUnitId).Distinct().ToList();

        var products = await _context.Products
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && productIds.Contains(p.Id) && p.IsActive && !p.IsDeleted)
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var warehouses = await _context.Warehouses
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && warehouseIds.Contains(w.Id) && w.IsActive)
            .Select(w => w.Id)
            .ToListAsync(cancellationToken);

        var warehouseSet = warehouses.ToHashSet();

        var units = await _context.UnitsOfMeasure
            .AsNoTracking()
            .Where(u => u.TenantId == tenantId && unitIds.Contains(u.Id) && u.IsActive)
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        var items = new List<OrderItem>(itemDtos.Count);

        foreach (var dto in itemDtos)
        {
            if (dto.OrderedQuantity <= 0m)
                return Result.Failure<List<OrderItem>>("OrderedQuantity must be greater than 0.");

            if (dto.OrderedUnitPrice < 0m)
                return Result.Failure<List<OrderItem>>("OrderedUnitPrice cannot be negative.");

            if (!products.TryGetValue(dto.ProductId, out var product))
                return Result.Failure<List<OrderItem>>($"Active product {dto.ProductId} not found.");

            if (!warehouseSet.Contains(dto.WarehouseId))
                return Result.Failure<List<OrderItem>>($"Active warehouse {dto.WarehouseId} not found.");

            if (!units.TryGetValue(dto.OrderedUnitId, out var unit))
                return Result.Failure<List<OrderItem>>($"Active unit of measure {dto.OrderedUnitId} not found.");

            decimal conversionFactor;
            if (dto.OrderedUnitId == product.BaseUnitId)
                conversionFactor = 1m;
            else if (product.SecondaryUnitId.HasValue && dto.OrderedUnitId == product.SecondaryUnitId.Value)
                conversionFactor = Round6(product.PackSize);
            else
                return Result.Failure<List<OrderItem>>($"Unit {unit.UnitCode} is not configured for product {product.ProductCode}.");

            var orderedQty = Round4(dto.OrderedQuantity);
            if (!unit.AllowFractional && orderedQty % 1m != 0m)
                return Result.Failure<List<OrderItem>>($"Unit '{unit.UnitCode}' does not allow fractional quantities.");

            if (dto.BatchId.HasValue)
            {
                var batchValid = await _context.StockBatches
                    .AsNoTracking()
                    .AnyAsync(
                        b => b.TenantId == tenantId
                             && b.Id == dto.BatchId.Value
                             && b.WarehouseId == dto.WarehouseId
                             && b.ProductId == dto.ProductId,
                        cancellationToken);

                if (!batchValid)
                    return Result.Failure<List<OrderItem>>($"Batch {dto.BatchId.Value} does not belong to warehouse/product.");
            }

            var baseQuantity = Round4(orderedQty * conversionFactor);
            var orderedUnitPrice = Round4(dto.OrderedUnitPrice);

            items.Add(new OrderItem
            {
                ProductId = dto.ProductId,
                WarehouseId = dto.WarehouseId,
                BatchId = dto.BatchId,
                OrderedUnitId = dto.OrderedUnitId,
                OrderedQuantity = orderedQty,
                OrderedUnitPrice = orderedUnitPrice,
                ConversionFactor = conversionFactor,
                BaseQuantity = baseQuantity,
                UnitCostAtSale = Round4(product.WeightedAvgCost)
            });
        }

        return Result.Success(items);
    }

    private async Task<Result<IReadOnlyList<StockReservation>>> ReserveOrderStockAndCreditAsync(
        Guid tenantId,
        Order order,
        decimal creditExposure,
        bool enforceCreditLimit,
        CancellationToken cancellationToken)
    {
        var itemsToProcess = order.Items.ToList();
        var reservationIds = new List<Guid>();

        foreach (var item in itemsToProcess)
        {
            if (item.BatchId.HasValue)
            {
                var reservationId = await ReserveBatchStockAsync(
                    tenantId,
                    order.Id,
                    item.Id,
                    item.BatchId.Value,
                    item.BaseQuantity,
                    cancellationToken);

                reservationIds.Add(reservationId);
                continue;
            }

            var fefoBatches = await _context.StockBatches
                .AsNoTracking()
                .Where(b => b.TenantId == tenantId
                            && b.WarehouseId == item.WarehouseId
                            && b.ProductId == item.ProductId
                            && (b.QuantityOnHand - b.QuantityReserved) > 0m)
                .OrderBy(b => b.ExpiresAt == null)
                .ThenBy(b => b.ExpiresAt)
                .ThenBy(b => b.CreatedAt)
                .Select(b => new
                {
                    b.Id,
                    Available = b.QuantityOnHand - b.QuantityReserved
                })
                .ToListAsync(cancellationToken);

            var totalAvailable = Round4(fefoBatches.Sum(b => b.Available));
            if (totalAvailable < item.BaseQuantity)
                return Result.Failure<IReadOnlyList<StockReservation>>(
                    $"Insufficient FEFO stock for product {item.ProductId} in warehouse {item.WarehouseId} (required: {item.BaseQuantity}, available: {totalAvailable}).");

            var remainingBaseQty = item.BaseQuantity;
            var isFirstSlice = true;

            foreach (var batch in fefoBatches)
            {
                if (remainingBaseQty <= 0m)
                    break;

                var takeBaseQty = Round4(Math.Min(remainingBaseQty, batch.Available));
                if (takeBaseQty <= 0m)
                    continue;

                var sliceOrderedQty = Round4(takeBaseQty / item.ConversionFactor);

                if (isFirstSlice)
                {
                    item.BatchId = batch.Id;
                    item.BaseQuantity = takeBaseQty;
                    item.OrderedQuantity = sliceOrderedQty;
                    await _context.SaveChangesAsync(cancellationToken);

                    var reservationId = await ReserveBatchStockAsync(
                        tenantId,
                        order.Id,
                        item.Id,
                        batch.Id,
                        takeBaseQty,
                        cancellationToken);

                    reservationIds.Add(reservationId);
                    isFirstSlice = false;
                }
                else
                {
                    var splitItem = new OrderItem
                    {
                        TenantId = tenantId,
                        OrderId = order.Id,
                        ProductId = item.ProductId,
                        WarehouseId = item.WarehouseId,
                        BatchId = batch.Id,
                        OrderedUnitId = item.OrderedUnitId,
                        OrderedQuantity = sliceOrderedQty,
                        OrderedUnitPrice = item.OrderedUnitPrice,
                        ConversionFactor = item.ConversionFactor,
                        BaseQuantity = takeBaseQty,
                        UnitCostAtSale = item.UnitCostAtSale
                    };

                    order.Items.Add(splitItem);
                    await _context.OrderItems.AddAsync(splitItem, cancellationToken);
                    await _context.SaveChangesAsync(cancellationToken);

                    var reservationId = await ReserveBatchStockAsync(
                        tenantId,
                        order.Id,
                        splitItem.Id,
                        batch.Id,
                        takeBaseQty,
                        cancellationToken);

                    reservationIds.Add(reservationId);
                }

                remainingBaseQty = Round4(remainingBaseQty - takeBaseQty);
            }
        }

        // Keep header TotalAmount in exact 4-decimal sync after any split-batch rounding
        order.TotalAmount = CalculateOrderTotal(order.Items);

        if (creditExposure > 0m)
        {
            await ApplyAccountBalanceDeltaAsync(
                tenantId,
                order.AccountId,
                balanceDelta: 0m,
                reservedCreditDelta: creditExposure,
                enforceCreditLimit: enforceCreditLimit,
                cancellationToken);
        }

        var reservations = reservationIds.Count == 0
            ? Array.Empty<StockReservation>()
            : (await _context.StockReservations
                .AsNoTracking()
                .Where(r => r.TenantId == tenantId && reservationIds.Contains(r.Id))
                .OrderBy(r => r.CreatedAt)
                .ToListAsync(cancellationToken)).ToArray();

        return Result.Success<IReadOnlyList<StockReservation>>(reservations);
    }

    private async Task<IReadOnlyList<StockReservation>> LoadOrderReservationsAsync(
        Guid tenantId,
        Guid orderId,
        CancellationToken cancellationToken)
    {
        return await _context.StockReservations
            .AsNoTracking()
            .Where(r => r.TenantId == tenantId && r.OrderId == orderId)
            .OrderBy(r => r.CreatedAt)
            .ToListAsync(cancellationToken);
    }

    private async Task<Guid?> ResolveApproverUserIdAsync(
        Guid tenantId,
        Guid? requestedUserId,
        CancellationToken cancellationToken)
    {
        if (requestedUserId.HasValue && requestedUserId.Value != Guid.Empty)
        {
            var exists = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId && u.Id == requestedUserId.Value && u.IsActive, cancellationToken);

            return exists ? requestedUserId.Value : null;
        }

        return await _context.Users
            .AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.IsActive)
            .OrderBy(u => u.Role == "Owner" ? 0 : u.Role == "Admin" ? 1 : 2)
            .Select(u => (Guid?)u.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static Result<(decimal UpfrontPaid, decimal CreditExposure)> ResolvePaymentTermsAndExposure(
        PaymentTerms paymentTerms,
        decimal totalAmount,
        decimal requestedUpfront)
    {
        var roundedTotal = Round4(totalAmount);
        var roundedUpfront = Round4(requestedUpfront);

        if (roundedUpfront < 0m)
            return Result.Failure<(decimal, decimal)>("UpfrontPaidAmount cannot be negative.");

        return paymentTerms switch
        {
            PaymentTerms.Cash => Result.Success((roundedTotal, 0m)),
            PaymentTerms.Credit => Result.Success((0m, roundedTotal)),
            PaymentTerms.Partial => roundedUpfront <= 0m || roundedUpfront >= roundedTotal
                ? Result.Failure<(decimal, decimal)>("PARTIAL payment terms require 0 < UpfrontPaidAmount < TotalAmount.")
                : Result.Success((roundedUpfront, Round4(roundedTotal - roundedUpfront))),
            _ => Result.Failure<(decimal, decimal)>("Invalid PaymentTerms. Allowed values: Cash, Credit, Partial.")
        };
    }

    private static decimal ComputeCreditExposure(PaymentTerms paymentTerms, decimal totalAmount, decimal upfrontPaid) =>
        paymentTerms switch
        {
            PaymentTerms.Cash => 0m,
            PaymentTerms.Credit => Round4(totalAmount),
            PaymentTerms.Partial => Round4(Math.Max(totalAmount - upfrontPaid, 0m)),
            _ => 0m
        };

    private static (OrderStatus Status, bool RequiresApproval, string? Reason) EvaluateApprovalRouting(
        decimal? aiConfidenceScore,
        decimal creditExposure,
        Account account)
    {
        if (aiConfidenceScore.HasValue && aiConfidenceScore.Value < AiApprovalConfidenceThreshold)
            return (OrderStatus.PendingApproval, true, "LOW_CONFIDENCE_SCORE");

        if (creditExposure > 0m && Round4(account.CurrentBalance + account.ReservedCredit + creditExposure) > account.CreditLimit)
            return (OrderStatus.PendingApproval, true, "CREDIT_LIMIT_EXCEEDED");

        return (OrderStatus.Validated, false, null);
    }

    private async Task<Guid> ReserveBatchStockAsync(
        Guid tenantId,
        Guid orderId,
        Guid orderItemId,
        Guid batchId,
        decimal baseQty,
        CancellationToken cancellationToken)
    {
        var connection = await EnsureOpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_reserve_batch_stock(
                @p_tenant_id,
                @p_order_id,
                @p_order_item_id,
                @p_batch_id,
                @p_base_qty
            )
            """;

        AttachTransaction(command);
        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_order_id", orderId);
        AddParameter(command, "@p_order_item_id", orderItemId);
        AddParameter(command, "@p_batch_id", batchId);
        AddParameter(command, "@p_base_qty", Round4(baseQty));

        var result = await command.ExecuteScalarAsync(cancellationToken);
        return (Guid)result!;
    }

    private async Task ReleaseStockReservationAsync(
        Guid tenantId,
        Guid reservationId,
        CancellationToken cancellationToken)
    {
        var connection = await EnsureOpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_release_stock_reservation(
                @p_tenant_id,
                @p_reservation_id,
                NULL
            )
            """;

        AttachTransaction(command);
        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_reservation_id", reservationId);

        await command.ExecuteScalarAsync(cancellationToken);
    }

    private async Task<decimal> ApplyAccountBalanceDeltaAsync(
        Guid tenantId,
        Guid accountId,
        decimal balanceDelta,
        decimal reservedCreditDelta,
        bool enforceCreditLimit,
        CancellationToken cancellationToken)
    {
        var connection = await EnsureOpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_apply_account_balance_delta(
                @p_tenant_id,
                @p_account_id,
                @p_balance_delta,
                @p_reserved_credit_delta,
                @p_enforce_credit_limit
            )
            """;

        AttachTransaction(command);
        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_account_id", accountId);
        AddParameter(command, "@p_balance_delta", Round4(balanceDelta));
        AddParameter(command, "@p_reserved_credit_delta", Round4(reservedCreditDelta));
        AddParameter(command, "@p_enforce_credit_limit", enforceCreditLimit);

        var result = await command.ExecuteScalarAsync(cancellationToken);
        return Round4(Convert.ToDecimal(result, CultureInfo.InvariantCulture));
    }

    private async Task<DbConnection> EnsureOpenConnectionAsync(CancellationToken cancellationToken)
    {
        var connection = _context.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
            await connection.OpenAsync(cancellationToken);

        return connection;
    }

    private void AttachTransaction(DbCommand command)
    {
        if (_context.Database.CurrentTransaction is { } currentTx)
            command.Transaction = currentTx.GetDbTransaction();
    }

    private static void AddParameter(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }

    private static bool IsValidJson(string json)
    {
        try
        {
            using var _ = JsonDocument.Parse(json);
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static decimal Round4(decimal value) =>
        Math.Round(value, 4, MidpointRounding.AwayFromZero);

    private static decimal Round6(decimal value) =>
        Math.Round(value, 6, MidpointRounding.AwayFromZero);

    private static string MapPostgresError(PostgresException pg) =>
        pg.SqlState switch
        {
            "23505" => "Duplicate order code or idempotency key for this tenant.",
            "23503" => "Referenced tenant, account, product, warehouse, unit, batch, or user does not exist.",
            "23514" => "Order data violates a database check constraint.",
            _ => pg.MessageText
        };

    private static string MapDbConstraintError(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg
            ? MapPostgresError(pg)
            : ex.Message;
}
