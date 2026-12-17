using System.Data;
using System.Data.Common;
using System.Globalization;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Invoicing;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Modules.Catalog;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Invoicing;
using LedgerAI.Api.Modules.Orders;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace LedgerAI.Api.Modules.Operations;

/// <summary>
/// Orchestrates dual-series invoicing (00 Purchase & 01 Sale), charges,
/// landed-cost WAC updates, stock batch creation/commitment, and ledger/FIFO settlement.
/// </summary>
public class InvoiceLifecycleService : IInvoiceLifecycleService
{
    private static readonly HashSet<string> AllowedChargeTypes = new(StringComparer.Ordinal)
    {
        "FREIGHT_BILTY",
        "LABOR_MAZDOORI",
        "DELIVERY_OUTBOUND",
        "WHT_236G",
        "WHT_236H",
        "WEIGHING_KANTA",
        "KASAR_WAIVER",
        "OTHER"
    };

    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<InvoiceLifecycleService> _logger;

    public InvoiceLifecycleService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<InvoiceLifecycleService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public static decimal CalculatePurchaseReturnWac(
        decimal existingQty,
        decimal existingWac,
        decimal returnedQty,
        decimal returnedTotalValue)
    {
        var remainingQty = Round4(existingQty - returnedQty);
        if (remainingQty <= 0m)
            return 0m;

        var remainingValue = Round4(Round4(existingQty * existingWac) - returnedTotalValue);
        return remainingValue <= 0m
            ? 0m
            : Round4(remainingValue / remainingQty);
    }

    public static string ResolveInvoiceStatus(decimal amountPaid, decimal grandTotal)
    {
        if (amountPaid <= 0m)
            return "ISSUED";

        return amountPaid >= grandTotal ? "PAID" : "PARTIALLY_PAID";
    }

    public async Task<Result<InvoiceLifecycleResult>> IssueInvoiceAsync(
        CreateInvoiceDto dto,
        Guid? issuedBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<InvoiceLifecycleResult>("Tenant context is not set.");

        if (!Enum.IsDefined(dto.InvoiceType))
            return Result.Failure<InvoiceLifecycleResult>("Invalid InvoiceType. Allowed values: Purchase, Sale.");

        if (dto.Items is null || dto.Items.Count == 0)
            return Result.Failure<InvoiceLifecycleResult>("Invoice must contain at least one line item.");

        if (dto.DiscountAmount < 0m)
            return Result.Failure<InvoiceLifecycleResult>("DiscountAmount cannot be negative.");

        if (dto.InitialPaymentAmount < 0m)
            return Result.Failure<InvoiceLifecycleResult>("InitialPaymentAmount cannot be negative.");

        var idempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey)
            ? Guid.NewGuid().ToString()
            : dto.IdempotencyKey.Trim();

        try
        {
            var existingIdempotent = await _context.Invoices
                .AsNoTracking()
                .Include(i => i.Items)
                .Include(i => i.Charges)
                .FirstOrDefaultAsync(
                    i => i.TenantId == tenantId.Value && i.IdempotencyKey == idempotencyKey,
                    cancellationToken);

            if (existingIdempotent is not null)
                return await BuildExistingInvoiceResultAsync(tenantId.Value, existingIdempotent, cancellationToken);

            var account = await _context.Accounts
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    a => a.TenantId == tenantId.Value && a.Id == dto.AccountId && a.IsActive && !a.IsDeleted,
                    cancellationToken);

            if (account is null)
                return Result.Failure<InvoiceLifecycleResult>("Active party account not found.");

            if (dto.WarehouseId.HasValue)
            {
                var whExists = await _context.Warehouses
                    .AsNoTracking()
                    .AnyAsync(w => w.TenantId == tenantId.Value && w.Id == dto.WarehouseId.Value && w.IsActive, cancellationToken);

                if (!whExists)
                    return Result.Failure<InvoiceLifecycleResult>("Active header warehouse not found.");
            }

            if (dto.TransporterAccountId.HasValue)
            {
                var transporterExists = await _context.Accounts
                    .AsNoTracking()
                    .AnyAsync(a => a.TenantId == tenantId.Value && a.Id == dto.TransporterAccountId.Value && a.IsActive && !a.IsDeleted, cancellationToken);

                if (!transporterExists)
                    return Result.Failure<InvoiceLifecycleResult>("Active transporter account not found.");
            }

            var chargesResult = await BuildChargesAsync(tenantId.Value, dto.Charges, cancellationToken);
            if (chargesResult.IsFailure)
                return Result.Failure<InvoiceLifecycleResult>(chargesResult.Error!);

            var charges = chargesResult.Value;
            var resolvedIssuedBy = await ResolveActorUserIdAsync(tenantId.Value, issuedBy, cancellationToken);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            Order? linkedOrder = null;
            if (dto.OrderId.HasValue)
            {
                if (dto.InvoiceType != InvoiceType.Sale)
                    return Result.Failure<InvoiceLifecycleResult>("Only SALE (01) invoices can be linked to a sales order.");

                linkedOrder = await _context.Orders
                    .Include(o => o.Items)
                    .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == dto.OrderId.Value, cancellationToken);

                if (linkedOrder is null)
                    return Result.Failure<InvoiceLifecycleResult>("Referenced order not found.");

                if (linkedOrder.OrderStatus != OrderStatus.Validated)
                    return Result.Failure<InvoiceLifecycleResult>($"Only VALIDATED orders can be invoiced (current status: {linkedOrder.OrderStatus}).");

                if (linkedOrder.AccountId != dto.AccountId)
                    return Result.Failure<InvoiceLifecycleResult>("Invoice AccountId must match the linked order AccountId.");
            }

            var invoiceNumber = string.IsNullOrWhiteSpace(dto.InvoiceNumber)
                ? await GenerateNextInvoiceNumberAsync(tenantId.Value, dto.InvoiceType, cancellationToken)
                : dto.InvoiceNumber.Trim();

            var invoice = new Invoice
            {
                TenantId = tenantId.Value,
                InvoiceType = dto.InvoiceType,
                InvoiceNumber = invoiceNumber,
                OrderId = dto.OrderId,
                AccountId = dto.AccountId,
                WarehouseId = dto.WarehouseId ?? dto.Items[0].WarehouseId,
                TransporterAccountId = dto.TransporterAccountId,
                BiltyNumber = string.IsNullOrWhiteSpace(dto.BiltyNumber) ? null : dto.BiltyNumber.Trim(),
                DueDate = dto.DueDate,
                IdempotencyKey = idempotencyKey,
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
                IssuedBy = resolvedIssuedBy,
                IssuedAt = DateTimeOffset.UtcNow
            };

            if (dto.InvoiceType == InvoiceType.Purchase)
            {
                var purchaseResult = await ProcessPurchaseInvoiceAsync(
                    tenantId.Value,
                    invoice,
                    dto,
                    charges,
                    resolvedIssuedBy,
                    cancellationToken);

                if (purchaseResult.IsFailure)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return purchaseResult;
                }

                await _auditLogWriter.WriteAsync(
                    tenantId.Value,
                    "INVOICE_ISSUED",
                    "Invoice",
                    purchaseResult.Value.Invoice.Id,
                    newValues: new { VoucherSeries = "00", purchaseResult.Value.Invoice.InvoiceNumber, purchaseResult.Value.Invoice.GrandTotal, purchaseResult.Value.Invoice.InvoiceStatus },
                    userId: resolvedIssuedBy,
                    cancellationToken: cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return purchaseResult;
            }
            else
            {
                var saleResult = await ProcessSaleInvoiceAsync(
                    tenantId.Value,
                    invoice,
                    linkedOrder,
                    dto,
                    charges,
                    resolvedIssuedBy,
                    cancellationToken);

                if (saleResult.IsFailure)
                {
                    await transaction.RollbackAsync(cancellationToken);
                    return saleResult;
                }

                await _auditLogWriter.WriteAsync(
                    tenantId.Value,
                    "INVOICE_ISSUED",
                    "Invoice",
                    saleResult.Value.Invoice.Id,
                    newValues: new { VoucherSeries = "01", saleResult.Value.Invoice.InvoiceNumber, saleResult.Value.Invoice.GrandTotal, saleResult.Value.Invoice.InvoiceStatus, saleResult.Value.Invoice.OrderId },
                    userId: resolvedIssuedBy,
                    cancellationToken: cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
                await transaction.CommitAsync(cancellationToken);
                return saleResult;
            }
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error issuing invoice for tenant {TenantId}", tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation issuing invoice for tenant {TenantId}", tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error issuing invoice for tenant {TenantId}", tenantId);
            return Result.Failure<InvoiceLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<InvoiceLifecycleResult>> IssueSaleInvoiceFromOrderAsync(
        Guid orderId,
        IssueInvoiceFromOrderDto? dto = null,
        Guid? issuedBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<InvoiceLifecycleResult>("Tenant context is not set.");

        var order = await _context.Orders
            .AsNoTracking()
            .Include(o => o.Items)
            .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == orderId, cancellationToken);

        if (order is null)
            return Result.Failure<InvoiceLifecycleResult>("Order not found.");

        if (order.OrderStatus != OrderStatus.Validated)
            return Result.Failure<InvoiceLifecycleResult>($"Only VALIDATED orders can be invoiced (current status: {order.OrderStatus}).");

        if (order.Items.Count == 0)
            return Result.Failure<InvoiceLifecycleResult>("Order has no items to invoice.");

        var missingBatch = order.Items.Any(i => !i.BatchId.HasValue);
        if (missingBatch)
            return Result.Failure<InvoiceLifecycleResult>("Validated order items must have assigned batches before invoicing.");

        var createDto = new CreateInvoiceDto
        {
            InvoiceType = InvoiceType.Sale,
            InvoiceNumber = dto?.InvoiceNumber ?? string.Empty,
            OrderId = order.Id,
            AccountId = order.AccountId,
            WarehouseId = order.Items.First().WarehouseId,
            TransporterAccountId = dto?.TransporterAccountId,
            BiltyNumber = dto?.BiltyNumber,
            DiscountAmount = dto?.DiscountAmount ?? 0m,
            InitialPaymentAmount = dto?.PaymentAmount ?? order.UpfrontPaidAmount,
            DueDate = dto?.DueDate,
            IdempotencyKey = dto?.IdempotencyKey,
            Notes = dto?.Notes ?? $"Sale invoice generated from order {order.OrderCode}",
            Items = order.Items.Select(i => new CreateInvoiceItemDto
            {
                ProductId = i.ProductId,
                WarehouseId = i.WarehouseId,
                BatchId = i.BatchId,
                UnitId = i.OrderedUnitId,
                Quantity = i.OrderedQuantity,
                UnitPrice = i.OrderedUnitPrice,
                DiscountAmount = 0m,
                TaxRate = 0m
            }).ToList(),
            Charges = dto?.Charges ?? new List<CreateInvoiceChargeDto>()
        };

        return await IssueInvoiceAsync(createDto, issuedBy, cancellationToken);
    }

    public async Task<Result<InvoiceLifecycleResult>> RecordInvoicePaymentAsync(
        Guid invoiceId,
        RecordInvoicePaymentDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<InvoiceLifecycleResult>("Tenant context is not set.");

        var paymentAmount = Round4(dto.Amount);
        if (paymentAmount <= 0m)
            return Result.Failure<InvoiceLifecycleResult>("Payment Amount must be greater than 0.");

        var idempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey)
            ? null
            : dto.IdempotencyKey.Trim();

        try
        {
            if (idempotencyKey is not null)
            {
                var existingPayment = await _context.LedgerEntries
                    .AsNoTracking()
                    .FirstOrDefaultAsync(e => e.TenantId == tenantId.Value && e.IdempotencyKey == idempotencyKey, cancellationToken);

                if (existingPayment is not null)
                {
                    var currentInv = await _context.Invoices
                        .AsNoTracking()
                        .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

                    if (currentInv is null)
                        return Result.Failure<InvoiceLifecycleResult>("Invoice not found.");

                    var currentBal = await _context.Accounts
                        .AsNoTracking()
                        .Where(a => a.TenantId == tenantId.Value && a.Id == currentInv.AccountId)
                        .Select(a => a.CurrentBalance)
                        .FirstOrDefaultAsync(cancellationToken);

                    return Result.Success(new InvoiceLifecycleResult
                    {
                        Invoice = currentInv,
                        AccountCurrentBalance = Round4(currentBal),
                        PaymentLedgerEntry = existingPayment
                    });
                }
            }

            var invoice = await _context.Invoices
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

            if (invoice is null)
                return Result.Failure<InvoiceLifecycleResult>("Invoice not found.");

            if (invoice.InvoiceStatus == "VOID")
                return Result.Failure<InvoiceLifecycleResult>("Cannot record payment against a VOID invoice.");

            var remainingDue = Round4(Math.Max(invoice.GrandTotal - invoice.AmountPaid, 0m));
            if (remainingDue <= 0m || invoice.InvoiceStatus == "PAID")
                return Result.Failure<InvoiceLifecycleResult>("Invoice is already fully PAID.");

            if (paymentAmount > remainingDue)
                return Result.Failure<InvoiceLifecycleResult>($"Payment amount ({paymentAmount}) exceeds invoice balance due ({remainingDue}).");

            var resolvedActor = await ResolveActorUserIdAsync(tenantId.Value, actorId, cancellationToken);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var isSale = invoice.InvoiceType == InvoiceType.Sale;
            var entryType = isSale ? "CREDIT" : "DEBIT";
            var balanceDelta = isSale ? -paymentAmount : paymentAmount;

            var newBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId.Value,
                invoice.AccountId,
                balanceDelta,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            var paymentEntry = new LedgerEntry
            {
                TenantId = tenantId.Value,
                AccountId = invoice.AccountId,
                OrderId = invoice.OrderId,
                InvoiceId = null,
                EntryType = entryType,
                Amount = paymentAmount,
                RunningBalance = newBalance,
                Notes = string.IsNullOrWhiteSpace(dto.Notes)
                    ? $"Payment on {invoice.VoucherSeries} Invoice {invoice.InvoiceNumber}"
                    : dto.Notes.Trim(),
                IdempotencyKey = idempotencyKey,
                CreatedBy = resolvedActor
            };

            await _context.LedgerEntries.AddAsync(paymentEntry, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            if (isSale)
            {
                var invoiceDebitEntry = await _context.LedgerEntries
                    .AsNoTracking()
                    .FirstOrDefaultAsync(
                        e => e.TenantId == tenantId.Value
                             && e.InvoiceId == invoice.Id
                             && e.EntryType == "DEBIT"
                             && e.ReversesEntryId == null,
                        cancellationToken);

                if (invoiceDebitEntry is not null)
                {
                    await _context.LedgerAllocations.AddAsync(new LedgerAllocation
                    {
                        TenantId = tenantId.Value,
                        AccountId = invoice.AccountId,
                        DebitEntryId = invoiceDebitEntry.Id,
                        CreditEntryId = paymentEntry.Id,
                        Amount = paymentAmount,
                        CreatedBy = resolvedActor
                    }, cancellationToken);
                }
            }

            var previousPaid = invoice.AmountPaid;
            var previousStatus = invoice.InvoiceStatus;
            invoice.AmountPaid = Round4(invoice.AmountPaid + paymentAmount);
            invoice.InvoiceStatus = ResolveInvoiceStatus(invoice.AmountPaid, invoice.GrandTotal);

            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "INVOICE_PAYMENT_RECORDED",
                "Invoice",
                invoice.Id,
                oldValues: new { AmountPaid = previousPaid, InvoiceStatus = previousStatus },
                newValues: new { AmountPaid = invoice.AmountPaid, InvoiceStatus = invoice.InvoiceStatus, PaymentAmount = paymentAmount },
                userId: resolvedActor,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            var invoiceLedgerEntry = await _context.LedgerEntries
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.TenantId == tenantId.Value && e.InvoiceId == invoice.Id, cancellationToken);

            return Result.Success(new InvoiceLifecycleResult
            {
                Invoice = invoice,
                AccountCurrentBalance = newBalance,
                InvoiceLedgerEntry = invoiceLedgerEntry,
                PaymentLedgerEntry = paymentEntry
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error recording payment for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation recording payment for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error recording payment for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<InvoiceReturnResult>> RecordInvoiceReturnAsync(
        Guid invoiceId,
        RecordInvoiceReturnDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<InvoiceReturnResult>("Tenant context is not set.");

        if (dto.Items is null || dto.Items.Count == 0)
            return Result.Failure<InvoiceReturnResult>("At least one return line item is required.");

        var idempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey)
            ? null
            : dto.IdempotencyKey.Trim();

        try
        {
            var invoice = await _context.Invoices
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

            if (invoice is null)
                return Result.Failure<InvoiceReturnResult>("Invoice not found.");

            if (invoice.InvoiceStatus == "VOID")
                return Result.Failure<InvoiceReturnResult>("Cannot record return against a VOID invoice.");

            if (idempotencyKey is not null)
            {
                var existingReturn = await _context.LedgerEntries
                    .AsNoTracking()
                    .FirstOrDefaultAsync(e => e.TenantId == tenantId.Value && e.IdempotencyKey == idempotencyKey, cancellationToken);

                if (existingReturn is not null)
                {
                    var bal = await _context.Accounts
                        .AsNoTracking()
                        .Where(a => a.TenantId == tenantId.Value && a.Id == invoice.AccountId)
                        .Select(a => a.CurrentBalance)
                        .FirstOrDefaultAsync(cancellationToken);

                    return Result.Success(new InvoiceReturnResult
                    {
                        Invoice = invoice,
                        ReturnTotal = existingReturn.Amount,
                        AccountCurrentBalance = Round4(bal),
                        ReturnLedgerEntry = existingReturn
                    });
                }
            }

            var itemMap = invoice.Items.ToDictionary(i => i.Id);
            var resolvedActor = await ResolveActorUserIdAsync(tenantId.Value, actorId, cancellationToken);

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            decimal returnTotal = 0m;
            var movements = new List<StockMovement>();
            var isSale = invoice.InvoiceType == InvoiceType.Sale;

            Dictionary<Guid, decimal>? preReturnStockByProduct = null;
            Dictionary<Guid, Product>? trackedProducts = null;
            var purchaseReturnByProduct = new Dictionary<Guid, (decimal ReturnedBaseQty, decimal ReturnedValue)>();

            if (!isSale)
            {
                var returnProductIds = dto.Items
                    .Where(ri => itemMap.ContainsKey(ri.InvoiceItemId))
                    .Select(ri => itemMap[ri.InvoiceItemId].ProductId)
                    .Distinct()
                    .ToList();

                preReturnStockByProduct = await _context.StockBatches
                    .AsNoTracking()
                    .Where(b => b.TenantId == tenantId.Value && returnProductIds.Contains(b.ProductId))
                    .GroupBy(b => b.ProductId)
                    .Select(g => new { ProductId = g.Key, TotalQty = g.Sum(b => b.QuantityOnHand) })
                    .ToDictionaryAsync(x => x.ProductId, x => Round4(x.TotalQty), cancellationToken);

                trackedProducts = await _context.Products
                    .Where(p => p.TenantId == tenantId.Value && returnProductIds.Contains(p.Id))
                    .ToDictionaryAsync(p => p.Id, cancellationToken);
            }

            foreach (var reqItem in dto.Items)
            {
                if (!itemMap.TryGetValue(reqItem.InvoiceItemId, out var invItem))
                    return Result.Failure<InvoiceReturnResult>($"InvoiceItem {reqItem.InvoiceItemId} not found on invoice.");

                var returnQty = Round4(reqItem.Quantity);
                if (returnQty <= 0m || returnQty > invItem.Quantity)
                    return Result.Failure<InvoiceReturnResult>($"Return quantity ({returnQty}) must be > 0 and <= invoiced quantity ({invItem.Quantity}).");

                var returnBaseQty = Round4(returnQty * invItem.ConversionFactor);
                var netLineTotal = Round4(Round4(invItem.Quantity * invItem.UnitPrice) - invItem.DiscountAmount + invItem.TaxAmount);
                var lineReturnAmount = Round4((returnQty / invItem.Quantity) * netLineTotal);
                returnTotal = Round4(returnTotal + lineReturnAmount);

                var batch = await _context.StockBatches
                    .FirstOrDefaultAsync(
                        b => b.TenantId == tenantId.Value
                             && b.Id == invItem.BatchId
                             && b.WarehouseId == invItem.WarehouseId
                             && b.ProductId == invItem.ProductId,
                        cancellationToken);

                if (batch is null)
                    return Result.Failure<InvoiceReturnResult>($"Stock batch {invItem.BatchId} not found.");

                if (isSale)
                {
                    batch.QuantityOnHand = Round4(batch.QuantityOnHand + returnBaseQty);
                    movements.Add(new StockMovement
                    {
                        TenantId = tenantId.Value,
                        WarehouseId = invItem.WarehouseId,
                        ProductId = invItem.ProductId,
                        BatchId = invItem.BatchId,
                        MovementType = StockMovementType.SalesReturn,
                        QuantityDelta = returnBaseQty,
                        UnitCost = Round4(invItem.BaseUnitCost),
                        ReferenceType = "INVOICE_RETURN",
                        ReferenceId = invoice.Id,
                        Notes = string.IsNullOrWhiteSpace(dto.Notes) ? $"Sales return on {invoice.InvoiceNumber}" : dto.Notes.Trim(),
                        CreatedBy = resolvedActor
                    });
                }
                else
                {
                    var available = Round4(batch.QuantityOnHand - batch.QuantityReserved);
                    if (available < returnBaseQty)
                        return Result.Failure<InvoiceReturnResult>($"Insufficient unreserved batch stock to return {returnBaseQty} units.");

                    batch.QuantityOnHand = Round4(batch.QuantityOnHand - returnBaseQty);
                    movements.Add(new StockMovement
                    {
                        TenantId = tenantId.Value,
                        WarehouseId = invItem.WarehouseId,
                        ProductId = invItem.ProductId,
                        BatchId = invItem.BatchId,
                        MovementType = StockMovementType.PurchaseReturn,
                        QuantityDelta = -returnBaseQty,
                        UnitCost = Round4(invItem.BaseUnitCost),
                        ReferenceType = "INVOICE_RETURN",
                        ReferenceId = invoice.Id,
                        Notes = string.IsNullOrWhiteSpace(dto.Notes) ? $"Purchase return on {invoice.InvoiceNumber}" : dto.Notes.Trim(),
                        CreatedBy = resolvedActor
                    });

                    var returnedVal = Round4(returnBaseQty * invItem.BaseUnitCost);
                    if (purchaseReturnByProduct.TryGetValue(invItem.ProductId, out var acc))
                        purchaseReturnByProduct[invItem.ProductId] = (Round4(acc.ReturnedBaseQty + returnBaseQty), Round4(acc.ReturnedValue + returnedVal));
                    else
                        purchaseReturnByProduct[invItem.ProductId] = (returnBaseQty, returnedVal);
                }
            }

            if (!isSale && trackedProducts is not null && preReturnStockByProduct is not null)
            {
                foreach (var (productId, returned) in purchaseReturnByProduct)
                {
                    if (!trackedProducts.TryGetValue(productId, out var product))
                        continue;

                    var qOld = preReturnStockByProduct.GetValueOrDefault(productId, 0m);
                    product.WeightedAvgCost = CalculatePurchaseReturnWac(qOld, product.WeightedAvgCost, returned.ReturnedBaseQty, returned.ReturnedValue);
                    product.UpdatedAt = DateTimeOffset.UtcNow;
                }
            }

            if (returnTotal <= 0m)
                return Result.Failure<InvoiceReturnResult>("ReturnTotal must be greater than 0.");

            // Sale Return -> CREDIT (-returnTotal); Purchase Return -> DEBIT (+returnTotal)
            var entryType = isSale ? "CREDIT" : "DEBIT";
            var balanceDelta = isSale ? -returnTotal : returnTotal;

            var newBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId.Value,
                invoice.AccountId,
                balanceDelta,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            var returnEntry = new LedgerEntry
            {
                TenantId = tenantId.Value,
                AccountId = invoice.AccountId,
                OrderId = invoice.OrderId,
                InvoiceId = null,
                EntryType = entryType,
                Amount = returnTotal,
                RunningBalance = newBalance,
                Notes = string.IsNullOrWhiteSpace(dto.Notes)
                    ? $"{(isSale ? "Sales" : "Purchase")} return for Invoice {invoice.InvoiceNumber}"
                    : dto.Notes.Trim(),
                IdempotencyKey = idempotencyKey,
                CreatedBy = resolvedActor
            };

            await _context.StockMovements.AddRangeAsync(movements, cancellationToken);
            await _context.LedgerEntries.AddAsync(returnEntry, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            if (isSale && dto.AutoAllocateToInvoice)
            {
                var remainingDue = Round4(Math.Max(invoice.GrandTotal - invoice.AmountPaid, 0m));
                var allocAmount = Round4(Math.Min(returnTotal, remainingDue));

                if (allocAmount > 0m)
                {
                    var invoiceDebitEntry = await _context.LedgerEntries
                        .AsNoTracking()
                        .FirstOrDefaultAsync(
                            e => e.TenantId == tenantId.Value
                                 && e.InvoiceId == invoice.Id
                                 && e.EntryType == "DEBIT"
                                 && e.ReversesEntryId == null,
                            cancellationToken);

                    if (invoiceDebitEntry is not null)
                    {
                        var pairExists = await _context.LedgerAllocations
                            .AsNoTracking()
                            .AnyAsync(
                                a => a.TenantId == tenantId.Value
                                     && a.DebitEntryId == invoiceDebitEntry.Id
                                     && a.CreditEntryId == returnEntry.Id,
                                cancellationToken);

                        if (!pairExists)
                        {
                            await _context.LedgerAllocations.AddAsync(new LedgerAllocation
                            {
                                TenantId = tenantId.Value,
                                AccountId = invoice.AccountId,
                                DebitEntryId = invoiceDebitEntry.Id,
                                CreditEntryId = returnEntry.Id,
                                Amount = allocAmount,
                                CreatedBy = resolvedActor
                            }, cancellationToken);

                            invoice.AmountPaid = Round4(invoice.AmountPaid + allocAmount);
                            invoice.InvoiceStatus = ResolveInvoiceStatus(invoice.AmountPaid, invoice.GrandTotal);
                        }
                    }
                }
            }

            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "INVOICE_RETURN_RECORDED",
                "Invoice",
                invoice.Id,
                newValues: new { ReturnTotal = returnTotal, dto.AutoAllocateToInvoice, invoice.AmountPaid, invoice.InvoiceStatus },
                userId: resolvedActor,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new InvoiceReturnResult
            {
                Invoice = invoice,
                ReturnTotal = returnTotal,
                AccountCurrentBalance = newBalance,
                ReturnLedgerEntry = returnEntry
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error recording return for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceReturnResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation recording return for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceReturnResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error recording return for invoice {InvoiceId} and tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceReturnResult>(ex.Message);
        }
    }

    public async Task<Result<InvoiceLifecycleResult>> VoidInvoiceAsync(
        Guid invoiceId,
        VoidInvoiceDto? dto = null,
        Guid? actorId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<InvoiceLifecycleResult>("Tenant context is not set.");

        try
        {
            var invoice = await _context.Invoices
                .Include(i => i.Items)
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

            if (invoice is null)
                return Result.Failure<InvoiceLifecycleResult>("Invoice not found.");

            if (invoice.InvoiceStatus == "VOID")
                return Result.Failure<InvoiceLifecycleResult>("Invoice is already VOID.");

            if (invoice.AmountPaid > 0m)
                return Result.Failure<InvoiceLifecycleResult>("Cannot void an invoice that has settled payments (AmountPaid > 0).");

            var originalEntry = await _context.LedgerEntries
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    e => e.TenantId == tenantId.Value && e.InvoiceId == invoice.Id && e.ReversesEntryId == null,
                    cancellationToken);

            if (originalEntry is not null)
            {
                var hasAllocations = await _context.LedgerAllocations
                    .AsNoTracking()
                    .AnyAsync(
                        a => a.TenantId == tenantId.Value
                             && (a.DebitEntryId == originalEntry.Id || a.CreditEntryId == originalEntry.Id),
                        cancellationToken);

                if (hasAllocations)
                    return Result.Failure<InvoiceLifecycleResult>("Cannot void an invoice whose ledger entry has existing payment allocations.");

                var alreadyReversed = await _context.LedgerEntries
                    .AsNoTracking()
                    .AnyAsync(e => e.TenantId == tenantId.Value && e.ReversesEntryId == originalEntry.Id, cancellationToken);

                if (alreadyReversed)
                    return Result.Failure<InvoiceLifecycleResult>("Invoice ledger entry has already been reversed.");
            }

            var resolvedActor = await ResolveActorUserIdAsync(tenantId.Value, actorId, cancellationToken);
            var isSale = invoice.InvoiceType == InvoiceType.Sale;

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var movements = new List<StockMovement>();
            foreach (var item in invoice.Items)
            {
                var batch = await _context.StockBatches
                    .FirstOrDefaultAsync(
                        b => b.TenantId == tenantId.Value
                             && b.Id == item.BatchId
                             && b.WarehouseId == item.WarehouseId
                             && b.ProductId == item.ProductId,
                        cancellationToken);

                if (batch is null)
                    return Result.Failure<InvoiceLifecycleResult>($"Stock batch {item.BatchId} not found.");

                if (isSale)
                {
                    batch.QuantityOnHand = Round4(batch.QuantityOnHand + item.BaseQuantity);
                    movements.Add(new StockMovement
                    {
                        TenantId = tenantId.Value,
                        WarehouseId = item.WarehouseId,
                        ProductId = item.ProductId,
                        BatchId = item.BatchId,
                        MovementType = StockMovementType.SalesReturn,
                        QuantityDelta = item.BaseQuantity,
                        UnitCost = Round4(item.BaseUnitCost),
                        ReferenceType = "INVOICE_VOID",
                        ReferenceId = invoice.Id,
                        Notes = string.IsNullOrWhiteSpace(dto?.Reason) ? $"Void Sale Invoice {invoice.InvoiceNumber}" : dto!.Reason!.Trim(),
                        CreatedBy = resolvedActor
                    });
                }
                else
                {
                    var available = Round4(batch.QuantityOnHand - batch.QuantityReserved);
                    if (available < item.BaseQuantity)
                        return Result.Failure<InvoiceLifecycleResult>($"Insufficient unreserved stock on batch {item.BatchId} to void Purchase Invoice.");

                    batch.QuantityOnHand = Round4(batch.QuantityOnHand - item.BaseQuantity);
                    movements.Add(new StockMovement
                    {
                        TenantId = tenantId.Value,
                        WarehouseId = item.WarehouseId,
                        ProductId = item.ProductId,
                        BatchId = item.BatchId,
                        MovementType = StockMovementType.PurchaseReturn,
                        QuantityDelta = -item.BaseQuantity,
                        UnitCost = Round4(item.BaseUnitCost),
                        ReferenceType = "INVOICE_VOID",
                        ReferenceId = invoice.Id,
                        Notes = string.IsNullOrWhiteSpace(dto?.Reason) ? $"Void Purchase Invoice {invoice.InvoiceNumber}" : dto!.Reason!.Trim(),
                        CreatedBy = resolvedActor
                    });
                }
            }

            LedgerEntry? reversalEntry = null;
            decimal currentBalance;

            if (originalEntry is not null)
            {
                var counterType = originalEntry.EntryType == "DEBIT" ? "CREDIT" : "DEBIT";
                var balanceDelta = counterType == "DEBIT" ? originalEntry.Amount : -originalEntry.Amount;

                currentBalance = await ApplyAccountBalanceDeltaAsync(
                    tenantId.Value,
                    invoice.AccountId,
                    balanceDelta,
                    reservedCreditDelta: 0m,
                    enforceCreditLimit: false,
                    cancellationToken);

                reversalEntry = new LedgerEntry
                {
                    TenantId = tenantId.Value,
                    AccountId = invoice.AccountId,
                    OrderId = invoice.OrderId,
                    InvoiceId = invoice.Id,
                    EntryType = counterType,
                    Amount = originalEntry.Amount,
                    RunningBalance = currentBalance,
                    Notes = string.IsNullOrWhiteSpace(dto?.Reason) ? $"Void reversal of Invoice {invoice.InvoiceNumber}" : dto!.Reason!.Trim(),
                    IdempotencyKey = string.IsNullOrWhiteSpace(dto?.IdempotencyKey) ? null : dto!.IdempotencyKey!.Trim(),
                    ReversesEntryId = originalEntry.Id,
                    CreatedBy = resolvedActor
                };

                await _context.LedgerEntries.AddAsync(reversalEntry, cancellationToken);
            }
            else
            {
                currentBalance = await _context.Accounts
                    .AsNoTracking()
                    .Where(a => a.TenantId == tenantId.Value && a.Id == invoice.AccountId)
                    .Select(a => a.CurrentBalance)
                    .FirstOrDefaultAsync(cancellationToken);
            }

            var previousStatus = invoice.InvoiceStatus;
            invoice.InvoiceStatus = "VOID";
            await _context.StockMovements.AddRangeAsync(movements, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "INVOICE_VOIDED",
                "Invoice",
                invoice.Id,
                oldValues: new { InvoiceStatus = previousStatus },
                newValues: new { InvoiceStatus = "VOID", ReversalEntryId = reversalEntry?.Id },
                userId: resolvedActor,
                cancellationToken: cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new InvoiceLifecycleResult
            {
                Invoice = invoice,
                AccountCurrentBalance = Round4(currentBalance),
                InvoiceLedgerEntry = reversalEntry
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error voiding invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation voiding invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error voiding invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<InvoiceLifecycleResult>(ex.Message);
        }
    }

    public async Task<Result<Invoice>> UpdateDraftInvoiceAsync(
        Guid invoiceId,
        UpdateDraftInvoiceDto dto,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Invoice>("Tenant context is not set.");

        if (dto.DiscountAmount < 0m)
            return Result.Failure<Invoice>("DiscountAmount cannot be negative.");

        try
        {
            var invoice = await _context.Invoices
                .Include(i => i.Items)
                .Include(i => i.Charges)
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

            if (invoice is null)
                return Result.Failure<Invoice>("Invoice not found.");

            if (invoice.InvoiceStatus != "DRAFT")
                return Result.Failure<Invoice>(
                    $"Only DRAFT invoices can be updated (current status: {invoice.InvoiceStatus}). Use /payments, /return, or /void instead.");

            if (dto.TransporterAccountId.HasValue)
            {
                var transporterExists = await _context.Accounts
                    .AsNoTracking()
                    .AnyAsync(
                        a => a.TenantId == tenantId.Value && a.Id == dto.TransporterAccountId.Value && a.IsActive && !a.IsDeleted,
                        cancellationToken);

                if (!transporterExists)
                    return Result.Failure<Invoice>("Active transporter account not found.");
            }

            var lineDiscounts = Round4(invoice.Items.Sum(i => i.DiscountAmount));
            var totalDiscount = Round4(Round4(dto.DiscountAmount) + lineDiscounts);
            if (totalDiscount > invoice.SubtotalAmount)
                return Result.Failure<Invoice>("Total discount cannot exceed invoice SubtotalAmount.");

            var cAdd = Round4(invoice.Charges.Where(c => c.ChargeDirection == ChargeDirection.AddToBill).Sum(c => c.Amount));
            var cDeduct = Round4(invoice.Charges.Where(c => c.ChargeDirection == ChargeDirection.DeductFromBill).Sum(c => c.Amount));
            var newGrandTotal = Round4((invoice.SubtotalAmount - totalDiscount + invoice.TaxAmount) + cAdd - cDeduct);
            if (newGrandTotal < 0m)
                return Result.Failure<Invoice>("Invoice GrandTotal cannot be negative.");

            invoice.TransporterAccountId = dto.TransporterAccountId;
            invoice.BiltyNumber = string.IsNullOrWhiteSpace(dto.BiltyNumber) ? null : dto.BiltyNumber.Trim();
            invoice.DiscountAmount = totalDiscount;
            invoice.GrandTotal = newGrandTotal;
            invoice.DueDate = dto.DueDate;
            invoice.Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim();

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(invoice);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating draft invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<Invoice>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating draft invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<Invoice>(ex.Message);
        }
    }

    public async Task<Result<bool>> DeleteDraftInvoiceAsync(
        Guid invoiceId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<bool>("Tenant context is not set.");

        try
        {
            var invoice = await _context.Invoices
                .Include(i => i.Items)
                .Include(i => i.Charges)
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == invoiceId, cancellationToken);

            if (invoice is null)
                return Result.Failure<bool>("Invoice not found.");

            if (invoice.InvoiceStatus != "DRAFT")
                return Result.Failure<bool>(
                    $"Cannot delete a {invoice.InvoiceStatus} invoice. Use POST /api/invoices/{{id}}/void or POST /api/invoices/{{id}}/return instead.");

            var hasLedgerEntries = await _context.LedgerEntries
                .AsNoTracking()
                .AnyAsync(e => e.TenantId == tenantId.Value && e.InvoiceId == invoice.Id, cancellationToken);

            if (hasLedgerEntries)
                return Result.Failure<bool>("Cannot delete invoice because it has linked ledger entries. Use /void instead.");

            var hasStockMovements = await _context.StockMovements
                .AsNoTracking()
                .AnyAsync(m => m.TenantId == tenantId.Value && m.ReferenceId == invoice.Id, cancellationToken);

            if (hasStockMovements)
                return Result.Failure<bool>("Cannot delete invoice because it has linked stock movements. Use /void or /return instead.");

            _context.Invoices.Remove(invoice);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(true);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation deleting draft invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<bool>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deleting draft invoice {InvoiceId} for tenant {TenantId}", invoiceId, tenantId);
            return Result.Failure<bool>(ex.Message);
        }
    }

    private async Task<Result<InvoiceLifecycleResult>> ProcessPurchaseInvoiceAsync(
        Guid tenantId,
        Invoice invoice,
        CreateInvoiceDto dto,
        List<InvoiceCharge> charges,
        Guid? issuedBy,
        CancellationToken cancellationToken)
    {
        var lookupResult = await LoadCatalogAndWarehouseLookupsAsync(tenantId, dto.Items, cancellationToken);
        if (lookupResult.IsFailure)
            return Result.Failure<InvoiceLifecycleResult>(lookupResult.Error!);

        var (products, warehouseSet, units) = lookupResult.Value;

        var preparedLines = new List<(CreateInvoiceItemDto Dto, Product Product, decimal ConversionFactor, decimal BaseQty, decimal GrossLine, decimal TaxAmount, decimal NetPreTax)>(dto.Items.Count);

        foreach (var itemDto in dto.Items)
        {
            var lineValidation = ValidateLineAndCompute(itemDto, products, warehouseSet, units);
            if (lineValidation.IsFailure)
                return Result.Failure<InvoiceLifecycleResult>(lineValidation.Error!);

            preparedLines.Add(lineValidation.Value);
        }

        // Prorate CAPITALIZE_LANDED_COST charges across purchase lines
        var capitalizableTotal = Round4(charges
            .Where(c => c.AccountingTreatment == AccountingTreatment.CapitalizeLandedCost)
            .Sum(c => c.Amount));

        var vTotal = Round4(preparedLines.Sum(l => l.NetPreTax));
        var allocatedCharges = new decimal[preparedLines.Count];

        if (capitalizableTotal > 0m && vTotal > 0m)
        {
            var largestIdx = 0;
            decimal sumAllocated = 0m;

            for (var i = 0; i < preparedLines.Count; i++)
            {
                if (preparedLines[i].NetPreTax > preparedLines[largestIdx].NetPreTax)
                    largestIdx = i;

                var share = Round4(capitalizableTotal * (preparedLines[i].NetPreTax / vTotal));
                allocatedCharges[i] = share;
                sumAllocated = Round4(sumAllocated + share);
            }

            var remainder = Round4(capitalizableTotal - sumAllocated);
            if (remainder != 0m)
                allocatedCharges[largestIdx] = Round4(allocatedCharges[largestIdx] + remainder);
        }

        // Group pre-purchase stock across all warehouses per product for WAC calculation
        var productIds = preparedLines.Select(l => l.Product.Id).Distinct().ToList();
        var existingStockByProduct = await _context.StockBatches
            .AsNoTracking()
            .Where(b => b.TenantId == tenantId && productIds.Contains(b.ProductId))
            .GroupBy(b => b.ProductId)
            .Select(g => new { ProductId = g.Key, TotalQty = g.Sum(b => b.QuantityOnHand) })
            .ToDictionaryAsync(x => x.ProductId, x => Round4(x.TotalQty), cancellationToken);

        var trackedProducts = await _context.Products
            .Where(p => p.TenantId == tenantId && productIds.Contains(p.Id))
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var purchaseInByProduct = new Dictionary<Guid, (decimal AddedBaseQty, decimal AddedValue)>();
        var createdMovements = new List<StockMovement>();

        for (var i = 0; i < preparedLines.Count; i++)
        {
            var line = preparedLines[i];
            var landedUnitCost = Round4((line.NetPreTax + allocatedCharges[i]) / line.BaseQty);

            StockBatch batch;
            if (line.Dto.BatchId.HasValue)
            {
                var existingBatch = await _context.StockBatches
                    .FirstOrDefaultAsync(
                        b => b.TenantId == tenantId
                             && b.Id == line.Dto.BatchId.Value
                             && b.WarehouseId == line.Dto.WarehouseId
                             && b.ProductId == line.Product.Id,
                        cancellationToken);

                if (existingBatch is null)
                    return Result.Failure<InvoiceLifecycleResult>($"StockBatch {line.Dto.BatchId.Value} not found for warehouse/product.");

                existingBatch.QuantityOnHand = Round4(existingBatch.QuantityOnHand + line.BaseQty);
                existingBatch.UnitCost = landedUnitCost;
                if (line.Dto.ManufacturedAt.HasValue) existingBatch.ManufacturedAt = line.Dto.ManufacturedAt;
                if (line.Dto.ExpiresAt.HasValue) existingBatch.ExpiresAt = line.Dto.ExpiresAt;
                batch = existingBatch;
            }
            else
            {
                var batchCode = string.IsNullOrWhiteSpace(line.Dto.BatchCode)
                    ? $"BCH-{invoice.InvoiceNumber}-{i + 1}"
                    : line.Dto.BatchCode.Trim();

                var duplicateBatchCode = await _context.StockBatches
                    .AsNoTracking()
                    .AnyAsync(b => b.TenantId == tenantId && b.BatchCode == batchCode, cancellationToken);

                if (duplicateBatchCode)
                    batchCode = $"{batchCode}-{Guid.NewGuid().ToString("N")[..4].ToUpperInvariant()}";

                batch = new StockBatch
                {
                    TenantId = tenantId,
                    WarehouseId = line.Dto.WarehouseId,
                    ProductId = line.Product.Id,
                    BatchCode = batchCode,
                    UnitCost = landedUnitCost,
                    QuantityOnHand = line.BaseQty,
                    QuantityReserved = 0m,
                    ManufacturedAt = line.Dto.ManufacturedAt,
                    ExpiresAt = line.Dto.ExpiresAt
                };

                await _context.StockBatches.AddAsync(batch, cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
            }

            invoice.Items.Add(new InvoiceItem
            {
                TenantId = tenantId,
                InvoiceId = invoice.Id,
                WarehouseId = line.Dto.WarehouseId,
                ProductId = line.Product.Id,
                BatchId = batch.Id,
                UnitId = line.Dto.UnitId,
                Quantity = Round4(line.Dto.Quantity),
                UnitPrice = Round4(line.Dto.UnitPrice),
                DiscountAmount = Round4(line.Dto.DiscountAmount),
                TaxRate = Round4(line.Dto.TaxRate),
                TaxAmount = line.TaxAmount,
                ConversionFactor = line.ConversionFactor,
                BaseQuantity = line.BaseQty,
                BaseUnitCost = landedUnitCost
            });

            createdMovements.Add(new StockMovement
            {
                TenantId = tenantId,
                WarehouseId = line.Dto.WarehouseId,
                ProductId = line.Product.Id,
                BatchId = batch.Id,
                MovementType = StockMovementType.Purchase,
                QuantityDelta = line.BaseQty,
                UnitCost = landedUnitCost,
                ReferenceType = "INVOICE",
                ReferenceId = invoice.Id,
                Notes = $"Purchase invoice {invoice.InvoiceNumber}",
                CreatedBy = issuedBy
            });

            if (purchaseInByProduct.TryGetValue(line.Product.Id, out var acc))
                purchaseInByProduct[line.Product.Id] = (Round4(acc.AddedBaseQty + line.BaseQty), Round4(acc.AddedValue + Round4(line.BaseQty * landedUnitCost)));
            else
                purchaseInByProduct[line.Product.Id] = (line.BaseQty, Round4(line.BaseQty * landedUnitCost));
        }

        // Update product WeightedAvgCost: WAC_new = round(((Q_old * C_old) + sum(base_in * batch_unit_cost)) / max(Q_old + sum(base_in), 1), 4)
        foreach (var (productId, incoming) in purchaseInByProduct)
        {
            var product = trackedProducts[productId];
            var qOld = existingStockByProduct.GetValueOrDefault(productId, 0m);
            var cOld = product.WeightedAvgCost;
            var denominator = Math.Max(Round4(qOld + incoming.AddedBaseQty), 1m);
            product.WeightedAvgCost = Round4((Round4(qOld * cOld) + incoming.AddedValue) / denominator);
            product.UpdatedAt = DateTimeOffset.UtcNow;
        }

        var totalsResult = ApplyHeaderTotalsAndCharges(invoice, dto, charges, preparedLines.Select(l => (l.GrossLine, l.Dto.DiscountAmount, l.TaxAmount)));
        if (totalsResult.IsFailure)
            return Result.Failure<InvoiceLifecycleResult>(totalsResult.Error!);

        var paymentAmount = Round4(dto.InitialPaymentAmount);
        if (paymentAmount > invoice.GrandTotal)
            return Result.Failure<InvoiceLifecycleResult>("InitialPaymentAmount cannot exceed invoice GrandTotal.");

        invoice.AmountPaid = paymentAmount;
        invoice.InvoiceStatus = ResolveInvoiceStatus(invoice.AmountPaid, invoice.GrandTotal);

        await _context.Invoices.AddAsync(invoice, cancellationToken);
        await _context.StockMovements.AddRangeAsync(createdMovements, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        // Supplier ledger: 00 Purchase Invoice Issued -> CREDIT (-grand_total)
        var supplierBalance = await ApplyAccountBalanceDeltaAsync(
            tenantId,
            invoice.AccountId,
            balanceDelta: -invoice.GrandTotal,
            reservedCreditDelta: 0m,
            enforceCreditLimit: false,
            cancellationToken);

        var invoiceLedgerEntry = new LedgerEntry
        {
            TenantId = tenantId,
            AccountId = invoice.AccountId,
            OrderId = null,
            InvoiceId = invoice.Id,
            EntryType = "CREDIT",
            Amount = invoice.GrandTotal,
            RunningBalance = supplierBalance,
            Notes = $"00 Purchase Invoice {invoice.InvoiceNumber}",
            CreatedBy = issuedBy
        };
        await _context.LedgerEntries.AddAsync(invoiceLedgerEntry, cancellationToken);

        LedgerEntry? paymentLedgerEntry = null;
        if (paymentAmount > 0m)
        {
            supplierBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId,
                invoice.AccountId,
                balanceDelta: paymentAmount,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            paymentLedgerEntry = new LedgerEntry
            {
                TenantId = tenantId,
                AccountId = invoice.AccountId,
                OrderId = null,
                InvoiceId = null,
                EntryType = "DEBIT",
                Amount = paymentAmount,
                RunningBalance = supplierBalance,
                Notes = $"Payment on Purchase Invoice {invoice.InvoiceNumber}",
                CreatedBy = issuedBy
            };
            await _context.LedgerEntries.AddAsync(paymentLedgerEntry, cancellationToken);
        }

        await PostChargePayableEntriesAsync(tenantId, invoice, charges, issuedBy, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new InvoiceLifecycleResult
        {
            Invoice = invoice,
            AccountCurrentBalance = supplierBalance,
            InvoiceLedgerEntry = invoiceLedgerEntry,
            PaymentLedgerEntry = paymentLedgerEntry
        });
    }

    private async Task<Result<InvoiceLifecycleResult>> ProcessSaleInvoiceAsync(
        Guid tenantId,
        Invoice invoice,
        Order? linkedOrder,
        CreateInvoiceDto dto,
        List<InvoiceCharge> charges,
        Guid? issuedBy,
        CancellationToken cancellationToken)
    {
        var lookupResult = await LoadCatalogAndWarehouseLookupsAsync(tenantId, dto.Items, cancellationToken);
        if (lookupResult.IsFailure)
            return Result.Failure<InvoiceLifecycleResult>(lookupResult.Error!);

        var (products, warehouseSet, units) = lookupResult.Value;

        var preparedLines = new List<(CreateInvoiceItemDto Dto, Product Product, decimal ConversionFactor, decimal BaseQty, decimal GrossLine, decimal TaxAmount, decimal NetPreTax)>(dto.Items.Count);

        foreach (var itemDto in dto.Items)
        {
            var lineValidation = ValidateLineAndCompute(itemDto, products, warehouseSet, units);
            if (lineValidation.IsFailure)
                return Result.Failure<InvoiceLifecycleResult>(lineValidation.Error!);

            preparedLines.Add(lineValidation.Value);
        }

        var totalsResult = ApplyHeaderTotalsAndCharges(invoice, dto, charges, preparedLines.Select(l => (l.GrossLine, l.Dto.DiscountAmount, l.TaxAmount)));
        if (totalsResult.IsFailure)
            return Result.Failure<InvoiceLifecycleResult>(totalsResult.Error!);

        var activeReservations = linkedOrder is null
            ? new List<StockReservation>()
            : await _context.StockReservations
                .AsNoTracking()
                .Where(r => r.TenantId == tenantId
                            && r.OrderId == linkedOrder.Id
                            && (r.ReservedQuantity - r.ReleasedQuantity - r.CommittedQuantity) > 0m)
                .OrderBy(r => r.CreatedAt)
                .ToListAsync(cancellationToken);

        var orderItemMap = linkedOrder?.Items.ToDictionary(oi => oi.Id) ?? new Dictionary<Guid, OrderItem>();
        var committedReservationIds = new HashSet<Guid>();
        var createdMovements = new List<StockMovement>();

        await _context.Invoices.AddAsync(invoice, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        foreach (var line in preparedLines)
        {
            if (line.Dto.BatchId.HasValue)
            {
                var batch = await _context.StockBatches
                    .AsNoTracking()
                    .FirstOrDefaultAsync(
                        b => b.TenantId == tenantId
                             && b.Id == line.Dto.BatchId.Value
                             && b.WarehouseId == line.Dto.WarehouseId
                             && b.ProductId == line.Product.Id,
                        cancellationToken);

                if (batch is null)
                    return Result.Failure<InvoiceLifecycleResult>($"StockBatch {line.Dto.BatchId.Value} not found for warehouse/product.");

                Guid? matchingReservationId = null;
                Guid? matchingOrderItemId = null;

                if (linkedOrder is not null)
                {
                    var matchingReservation = activeReservations.FirstOrDefault(r =>
                        !committedReservationIds.Contains(r.Id)
                        && r.BatchId == batch.Id
                        && r.WarehouseId == line.Dto.WarehouseId
                        && r.ProductId == line.Product.Id);

                    if (matchingReservation is not null)
                    {
                        matchingReservationId = matchingReservation.Id;
                        matchingOrderItemId = matchingReservation.OrderItemId;
                        committedReservationIds.Add(matchingReservation.Id);

                        var openQty = Round4(matchingReservation.ReservedQuantity - matchingReservation.ReleasedQuantity - matchingReservation.CommittedQuantity);
                        if (line.BaseQty < openQty)
                        {
                            await CommitBatchStockAsync(tenantId, batch.Id, line.BaseQty, matchingReservation.Id, cancellationToken);
                            var excess = Round4(openQty - line.BaseQty);
                            await ReleaseStockReservationAsync(tenantId, matchingReservation.Id, excess, cancellationToken);
                        }
                        else
                        {
                            await CommitBatchStockAsync(tenantId, batch.Id, line.BaseQty, matchingReservation.Id, cancellationToken);
                        }
                    }
                    else
                    {
                        matchingOrderItemId = orderItemMap.Values
                            .FirstOrDefault(oi => oi.ProductId == line.Product.Id && oi.WarehouseId == line.Dto.WarehouseId && oi.BatchId == batch.Id)?.Id;
                        await CommitBatchStockAsync(tenantId, batch.Id, line.BaseQty, null, cancellationToken);
                    }
                }
                else
                {
                    await CommitBatchStockAsync(tenantId, batch.Id, line.BaseQty, null, cancellationToken);
                }

                var invoiceItem = new InvoiceItem
                {
                    TenantId = tenantId,
                    InvoiceId = invoice.Id,
                    OrderItemId = matchingOrderItemId,
                    WarehouseId = line.Dto.WarehouseId,
                    ProductId = line.Product.Id,
                    BatchId = batch.Id,
                    UnitId = line.Dto.UnitId,
                    Quantity = Round4(line.Dto.Quantity),
                    UnitPrice = Round4(line.Dto.UnitPrice),
                    DiscountAmount = Round4(line.Dto.DiscountAmount),
                    TaxRate = Round4(line.Dto.TaxRate),
                    TaxAmount = line.TaxAmount,
                    ConversionFactor = line.ConversionFactor,
                    BaseQuantity = line.BaseQty,
                    BaseUnitCost = Round4(batch.UnitCost)
                };
                invoice.Items.Add(invoiceItem);
                await _context.InvoiceItems.AddAsync(invoiceItem, cancellationToken);

                createdMovements.Add(new StockMovement
                {
                    TenantId = tenantId,
                    WarehouseId = line.Dto.WarehouseId,
                    ProductId = line.Product.Id,
                    BatchId = batch.Id,
                    MovementType = StockMovementType.Sale,
                    QuantityDelta = -line.BaseQty,
                    UnitCost = Round4(batch.UnitCost),
                    ReferenceType = "INVOICE",
                    ReferenceId = invoice.Id,
                    Notes = $"Sale invoice {invoice.InvoiceNumber}",
                    CreatedBy = issuedBy
                });
            }
            else
            {
                // Standalone FEFO picking when BatchId is omitted on 01 Sale
                var fefoBatches = await _context.StockBatches
                    .AsNoTracking()
                    .Where(b => b.TenantId == tenantId
                                && b.WarehouseId == line.Dto.WarehouseId
                                && b.ProductId == line.Product.Id
                                && (b.QuantityOnHand - b.QuantityReserved) > 0m)
                    .OrderBy(b => b.ExpiresAt == null)
                    .ThenBy(b => b.ExpiresAt)
                    .ThenBy(b => b.CreatedAt)
                    .Select(b => new { b.Id, b.UnitCost, Available = b.QuantityOnHand - b.QuantityReserved })
                    .ToListAsync(cancellationToken);

                var totalAvailable = Round4(fefoBatches.Sum(b => b.Available));
                if (totalAvailable < line.BaseQty)
                    return Result.Failure<InvoiceLifecycleResult>(
                        $"Insufficient unreserved FEFO stock for product {line.Product.ProductCode} (required: {line.BaseQty}, available: {totalAvailable}).");

                var remainingBase = line.BaseQty;
                var remainingLineDiscount = Round4(line.Dto.DiscountAmount);

                foreach (var batch in fefoBatches)
                {
                    if (remainingBase <= 0m)
                        break;

                    var takeBase = Round4(Math.Min(remainingBase, batch.Available));
                    if (takeBase <= 0m)
                        continue;

                    var sliceQty = Round4(takeBase / line.ConversionFactor);
                    var sliceGross = Round4(sliceQty * line.Dto.UnitPrice);
                    var sliceDiscount = Round4(Math.Min(remainingLineDiscount, sliceGross));
                    var sliceTax = Round4((sliceGross - sliceDiscount) * (line.Dto.TaxRate / 100m));

                    await CommitBatchStockAsync(tenantId, batch.Id, takeBase, null, cancellationToken);

                    var invoiceItem = new InvoiceItem
                    {
                        TenantId = tenantId,
                        InvoiceId = invoice.Id,
                        OrderItemId = null,
                        WarehouseId = line.Dto.WarehouseId,
                        ProductId = line.Product.Id,
                        BatchId = batch.Id,
                        UnitId = line.Dto.UnitId,
                        Quantity = sliceQty,
                        UnitPrice = Round4(line.Dto.UnitPrice),
                        DiscountAmount = sliceDiscount,
                        TaxRate = Round4(line.Dto.TaxRate),
                        TaxAmount = sliceTax,
                        ConversionFactor = line.ConversionFactor,
                        BaseQuantity = takeBase,
                        BaseUnitCost = Round4(batch.UnitCost)
                    };
                    invoice.Items.Add(invoiceItem);
                    await _context.InvoiceItems.AddAsync(invoiceItem, cancellationToken);

                    createdMovements.Add(new StockMovement
                    {
                        TenantId = tenantId,
                        WarehouseId = line.Dto.WarehouseId,
                        ProductId = line.Product.Id,
                        BatchId = batch.Id,
                        MovementType = StockMovementType.Sale,
                        QuantityDelta = -takeBase,
                        UnitCost = Round4(batch.UnitCost),
                        ReferenceType = "INVOICE",
                        ReferenceId = invoice.Id,
                        Notes = $"Sale invoice {invoice.InvoiceNumber}",
                        CreatedBy = issuedBy
                    });

                    remainingBase = Round4(remainingBase - takeBase);
                    remainingLineDiscount = Round4(remainingLineDiscount - sliceDiscount);
                }
            }
        }

        // Release any unconsumed reservations on the linked order & commit order
        if (linkedOrder is not null)
        {
            foreach (var unconsumed in activeReservations.Where(r => !committedReservationIds.Contains(r.Id)))
            {
                await ReleaseStockReservationAsync(tenantId, unconsumed.Id, null, cancellationToken);
            }

            var orderCreditExposure = ComputeOrderCreditExposure(linkedOrder);
            if (orderCreditExposure > 0m)
            {
                await ApplyAccountBalanceDeltaAsync(
                    tenantId,
                    linkedOrder.AccountId,
                    balanceDelta: 0m,
                    reservedCreditDelta: -orderCreditExposure,
                    enforceCreditLimit: false,
                    cancellationToken);
            }

            linkedOrder.OrderStatus = OrderStatus.Committed;
            linkedOrder.CommittedAt = DateTimeOffset.UtcNow;
        }

        var initialPayment = Round4(dto.InitialPaymentAmount);
        if (initialPayment > invoice.GrandTotal)
            return Result.Failure<InvoiceLifecycleResult>("InitialPaymentAmount cannot exceed invoice GrandTotal.");

        invoice.AmountPaid = initialPayment;
        invoice.InvoiceStatus = ResolveInvoiceStatus(invoice.AmountPaid, invoice.GrandTotal);

        await _context.StockMovements.AddRangeAsync(createdMovements, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        // Customer ledger: 01 Sales Invoice Issued -> DEBIT (+grand_total)
        var customerBalance = await ApplyAccountBalanceDeltaAsync(
            tenantId,
            invoice.AccountId,
            balanceDelta: invoice.GrandTotal,
            reservedCreditDelta: 0m,
            enforceCreditLimit: false,
            cancellationToken);

        var invoiceLedgerEntry = new LedgerEntry
        {
            TenantId = tenantId,
            AccountId = invoice.AccountId,
            OrderId = linkedOrder?.Id,
            InvoiceId = invoice.Id,
            EntryType = "DEBIT",
            Amount = invoice.GrandTotal,
            RunningBalance = customerBalance,
            Notes = $"01 Sale Invoice {invoice.InvoiceNumber}",
            CreatedBy = issuedBy
        };
        await _context.LedgerEntries.AddAsync(invoiceLedgerEntry, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        LedgerEntry? paymentLedgerEntry = null;
        if (initialPayment > 0m)
        {
            customerBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId,
                invoice.AccountId,
                balanceDelta: -initialPayment,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            paymentLedgerEntry = new LedgerEntry
            {
                TenantId = tenantId,
                AccountId = invoice.AccountId,
                OrderId = linkedOrder?.Id,
                InvoiceId = null,
                EntryType = "CREDIT",
                Amount = initialPayment,
                RunningBalance = customerBalance,
                Notes = $"Payment on Sale Invoice {invoice.InvoiceNumber}",
                CreatedBy = issuedBy
            };
            await _context.LedgerEntries.AddAsync(paymentLedgerEntry, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            await _context.LedgerAllocations.AddAsync(new LedgerAllocation
            {
                TenantId = tenantId,
                AccountId = invoice.AccountId,
                DebitEntryId = invoiceLedgerEntry.Id,
                CreditEntryId = paymentLedgerEntry.Id,
                Amount = initialPayment,
                CreatedBy = issuedBy
            }, cancellationToken);
        }

        await PostChargePayableEntriesAsync(tenantId, invoice, charges, issuedBy, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(new InvoiceLifecycleResult
        {
            Invoice = invoice,
            AccountCurrentBalance = customerBalance,
            InvoiceLedgerEntry = invoiceLedgerEntry,
            PaymentLedgerEntry = paymentLedgerEntry
        });
    }

    private async Task PostChargePayableEntriesAsync(
        Guid tenantId,
        Invoice invoice,
        List<InvoiceCharge> charges,
        Guid? issuedBy,
        CancellationToken cancellationToken)
    {
        foreach (var charge in charges.Where(c => c.PayableAccountId.HasValue))
        {
            var payableBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId,
                charge.PayableAccountId!.Value,
                balanceDelta: -charge.Amount,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            await _context.LedgerEntries.AddAsync(new LedgerEntry
            {
                TenantId = tenantId,
                AccountId = charge.PayableAccountId.Value,
                OrderId = invoice.OrderId,
                InvoiceId = null,
                EntryType = "CREDIT",
                Amount = charge.Amount,
                RunningBalance = payableBalance,
                Notes = $"{charge.ChargeType} payable on Invoice {invoice.InvoiceNumber}",
                CreatedBy = issuedBy
            }, cancellationToken);
        }
    }

    private async Task<Result<(Dictionary<Guid, Product> Products, HashSet<Guid> Warehouses, Dictionary<Guid, UnitOfMeasure> Units)>> LoadCatalogAndWarehouseLookupsAsync(
        Guid tenantId,
        IReadOnlyList<CreateInvoiceItemDto> items,
        CancellationToken cancellationToken)
    {
        var productIds = items.Select(i => i.ProductId).Distinct().ToList();
        var warehouseIds = items.Select(i => i.WarehouseId).Distinct().ToList();
        var unitIds = items.Select(i => i.UnitId).Distinct().ToList();

        var products = await _context.Products
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && productIds.Contains(p.Id) && p.IsActive && !p.IsDeleted)
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var warehouseSet = (await _context.Warehouses
            .AsNoTracking()
            .Where(w => w.TenantId == tenantId && warehouseIds.Contains(w.Id) && w.IsActive)
            .Select(w => w.Id)
            .ToListAsync(cancellationToken))
            .ToHashSet();

        var units = await _context.UnitsOfMeasure
            .AsNoTracking()
            .Where(u => u.TenantId == tenantId && unitIds.Contains(u.Id) && u.IsActive)
            .ToDictionaryAsync(u => u.Id, cancellationToken);

        return Result.Success((products, warehouseSet, units));
    }

    private async Task<Result<List<InvoiceCharge>>> BuildChargesAsync(
        Guid tenantId,
        IReadOnlyList<CreateInvoiceChargeDto>? chargeDtos,
        CancellationToken cancellationToken)
    {
        var charges = new List<InvoiceCharge>();
        if (chargeDtos is null || chargeDtos.Count == 0)
            return Result.Success(charges);

        var payableAccountIds = chargeDtos
            .Where(c => c.PayableAccountId.HasValue)
            .Select(c => c.PayableAccountId!.Value)
            .Distinct()
            .ToList();

        var validPayableIds = payableAccountIds.Count == 0
            ? new HashSet<Guid>()
            : (await _context.Accounts
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && payableAccountIds.Contains(a.Id) && a.IsActive && !a.IsDeleted)
                .Select(a => a.Id)
                .ToListAsync(cancellationToken))
            .ToHashSet();

        foreach (var dto in chargeDtos)
        {
            var chargeType = dto.ChargeType?.Trim().ToUpperInvariant() ?? string.Empty;
            if (!AllowedChargeTypes.Contains(chargeType))
                return Result.Failure<List<InvoiceCharge>>($"Invalid ChargeType '{dto.ChargeType}'.");

            if (!Enum.IsDefined(dto.ChargeDirection))
                return Result.Failure<List<InvoiceCharge>>("Invalid ChargeDirection.");

            if (!Enum.IsDefined(dto.AccountingTreatment))
                return Result.Failure<List<InvoiceCharge>>("Invalid AccountingTreatment.");

            var amount = Round4(dto.Amount);
            if (amount <= 0m)
                return Result.Failure<List<InvoiceCharge>>("Charge Amount must be greater than 0.");

            if (dto.PayableAccountId.HasValue && !validPayableIds.Contains(dto.PayableAccountId.Value))
                return Result.Failure<List<InvoiceCharge>>($"Active payable account {dto.PayableAccountId.Value} not found.");

            charges.Add(new InvoiceCharge
            {
                TenantId = tenantId,
                ChargeType = chargeType,
                ChargeDirection = dto.ChargeDirection,
                AccountingTreatment = dto.AccountingTreatment,
                PayableAccountId = dto.PayableAccountId,
                Amount = amount,
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim()
            });
        }

        return Result.Success(charges);
    }

    private static Result<(CreateInvoiceItemDto Dto, Product Product, decimal ConversionFactor, decimal BaseQty, decimal GrossLine, decimal TaxAmount, decimal NetPreTax)> ValidateLineAndCompute(
        CreateInvoiceItemDto dto,
        Dictionary<Guid, Product> products,
        HashSet<Guid> warehouseSet,
        Dictionary<Guid, UnitOfMeasure> units)
    {
        if (dto.Quantity <= 0m)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>("Item Quantity must be greater than 0.");

        if (dto.UnitPrice < 0m)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>("Item UnitPrice cannot be negative.");

        if (dto.DiscountAmount < 0m)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>("Item DiscountAmount cannot be negative.");

        if (dto.TaxRate < 0m || dto.TaxRate > 100m)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>("Item TaxRate must be between 0 and 100.");

        if (!products.TryGetValue(dto.ProductId, out var product))
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>($"Active product {dto.ProductId} not found.");

        if (!warehouseSet.Contains(dto.WarehouseId))
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>($"Active warehouse {dto.WarehouseId} not found.");

        if (!units.TryGetValue(dto.UnitId, out var unit))
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>($"Active unit {dto.UnitId} not found.");

        decimal conversionFactor;
        if (dto.UnitId == product.BaseUnitId)
            conversionFactor = 1m;
        else if (product.SecondaryUnitId.HasValue && dto.UnitId == product.SecondaryUnitId.Value)
            conversionFactor = Round6(product.PackSize);
        else
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>($"Unit {unit.UnitCode} is not configured for product {product.ProductCode}.");

        var qty = Round4(dto.Quantity);
        if (!unit.AllowFractional && qty % 1m != 0m)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>($"Unit '{unit.UnitCode}' does not allow fractional quantities.");

        var unitPrice = Round4(dto.UnitPrice);
        var grossLine = Round4(qty * unitPrice);
        var lineDiscount = Round4(dto.DiscountAmount);

        if (lineDiscount > grossLine)
            return Result.Failure<(CreateInvoiceItemDto, Product, decimal, decimal, decimal, decimal, decimal)>("Item DiscountAmount cannot exceed gross line amount.");

        var netPreTax = Round4(grossLine - lineDiscount);
        var taxAmount = Round4(netPreTax * (Round4(dto.TaxRate) / 100m));
        var baseQty = Round4(qty * conversionFactor);

        return Result.Success((dto, product, conversionFactor, baseQty, grossLine, taxAmount, netPreTax));
    }

    private static Result ApplyHeaderTotalsAndCharges(
        Invoice invoice,
        CreateInvoiceDto dto,
        List<InvoiceCharge> charges,
        IEnumerable<(decimal GrossLine, decimal LineDiscount, decimal TaxAmount)> lines)
    {
        var lineList = lines.ToList();
        var subtotal = Round4(lineList.Sum(l => l.GrossLine));
        var totalLineDiscounts = Round4(lineList.Sum(l => Round4(l.LineDiscount)));
        var headerDiscount = Round4(dto.DiscountAmount);
        var totalDiscount = Round4(headerDiscount + totalLineDiscounts);

        if (totalDiscount > subtotal)
            return Result.Failure("Total discount cannot exceed invoice SubtotalAmount.");

        var totalTax = Round4(lineList.Sum(l => l.TaxAmount));
        var cAdd = Round4(charges.Where(c => c.ChargeDirection == ChargeDirection.AddToBill).Sum(c => c.Amount));
        var cDeduct = Round4(charges.Where(c => c.ChargeDirection == ChargeDirection.DeductFromBill).Sum(c => c.Amount));

        var grandTotal = Round4((subtotal - totalDiscount + totalTax) + cAdd - cDeduct);
        if (grandTotal < 0m)
            return Result.Failure("Invoice GrandTotal cannot be negative.");

        invoice.SubtotalAmount = subtotal;
        invoice.DiscountAmount = totalDiscount;
        invoice.TaxAmount = totalTax;
        invoice.GrandTotal = grandTotal;

        foreach (var charge in charges)
        {
            charge.InvoiceId = invoice.Id;
            invoice.Charges.Add(charge);
        }

        return Result.Success();
    }

    private async Task<string> GenerateNextInvoiceNumberAsync(
        Guid tenantId,
        InvoiceType invoiceType,
        CancellationToken cancellationToken)
    {
        var prefix = invoiceType == InvoiceType.Purchase ? "00" : "01";
        var count = await _context.Invoices
            .AsNoTracking()
            .CountAsync(i => i.TenantId == tenantId && i.InvoiceType == invoiceType, cancellationToken);

        var sequence = count + 1;
        string candidate;
        do
        {
            candidate = $"{prefix}-{DateTimeOffset.UtcNow:yyyyMMdd}-{sequence:D4}";
            var exists = await _context.Invoices
                .AsNoTracking()
                .AnyAsync(i => i.TenantId == tenantId && i.InvoiceType == invoiceType && i.InvoiceNumber == candidate, cancellationToken);
            if (!exists)
                return candidate;

            sequence++;
        } while (true);
    }

    private async Task<Result<InvoiceLifecycleResult>> BuildExistingInvoiceResultAsync(
        Guid tenantId,
        Invoice existingInvoice,
        CancellationToken cancellationToken)
    {
        var balance = await _context.Accounts
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.Id == existingInvoice.AccountId)
            .Select(a => a.CurrentBalance)
            .FirstOrDefaultAsync(cancellationToken);

        var invoiceLedgerEntry = await _context.LedgerEntries
            .AsNoTracking()
            .FirstOrDefaultAsync(
                e => e.TenantId == tenantId && e.InvoiceId == existingInvoice.Id,
                cancellationToken);

        return Result.Success(new InvoiceLifecycleResult
        {
            Invoice = existingInvoice,
            AccountCurrentBalance = Round4(balance),
            InvoiceLedgerEntry = invoiceLedgerEntry
        });
    }

    private async Task<Guid?> ResolveActorUserIdAsync(
        Guid tenantId,
        Guid? requestedUserId,
        CancellationToken cancellationToken)
    {
        if (requestedUserId.HasValue && requestedUserId.Value != Guid.Empty)
        {
            var exists = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId && u.Id == requestedUserId.Value && u.IsActive, cancellationToken);

            if (exists)
                return requestedUserId.Value;
        }

        return await _context.Users
            .AsNoTracking()
            .Where(u => u.TenantId == tenantId && u.IsActive)
            .OrderBy(u => u.Role == "Owner" ? 0 : u.Role == "Admin" ? 1 : 2)
            .Select(u => (Guid?)u.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<decimal> CommitBatchStockAsync(
        Guid tenantId,
        Guid batchId,
        decimal baseQty,
        Guid? reservationId,
        CancellationToken cancellationToken)
    {
        var connection = await EnsureOpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_commit_batch_stock(
                @p_tenant_id,
                @p_batch_id,
                @p_base_qty,
                @p_reservation_id
            )
            """;

        AttachTransaction(command);
        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_batch_id", batchId);
        AddParameter(command, "@p_base_qty", Round4(baseQty));
        AddParameter(command, "@p_reservation_id", reservationId.HasValue ? reservationId.Value : DBNull.Value);

        var result = await command.ExecuteScalarAsync(cancellationToken);
        return Round4(Convert.ToDecimal(result, CultureInfo.InvariantCulture));
    }

    private async Task ReleaseStockReservationAsync(
        Guid tenantId,
        Guid reservationId,
        decimal? releaseQty,
        CancellationToken cancellationToken)
    {
        var connection = await EnsureOpenConnectionAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_release_stock_reservation(
                @p_tenant_id,
                @p_reservation_id,
                @p_release_qty
            )
            """;

        AttachTransaction(command);
        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_reservation_id", reservationId);
        AddParameter(command, "@p_release_qty", releaseQty.HasValue ? Round4(releaseQty.Value) : DBNull.Value);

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

    private static decimal ComputeOrderCreditExposure(Order order) =>
        order.PaymentTerms switch
        {
            PaymentTerms.Cash => 0m,
            PaymentTerms.Credit => Round4(order.TotalAmount),
            PaymentTerms.Partial => Round4(Math.Max(order.TotalAmount - order.UpfrontPaidAmount, 0m)),
            _ => 0m
        };

    private static decimal Round4(decimal value) =>
        Math.Round(value, 4, MidpointRounding.AwayFromZero);

    private static decimal Round6(decimal value) =>
        Math.Round(value, 6, MidpointRounding.AwayFromZero);

    private static string MapPostgresError(PostgresException pg) =>
        pg.SqlState switch
        {
            "23505" => "Duplicate invoice number, idempotency key, or ledger entry for this tenant.",
            "23503" => "Referenced tenant, account, order, product, warehouse, batch, unit, or user does not exist.",
            "23514" => "Invoice data violates a database check constraint.",
            _ => pg.MessageText
        };

    private static string MapDbConstraintError(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg
            ? MapPostgresError(pg)
            : ex.Message;
}
