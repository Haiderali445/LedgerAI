using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Orders;

public class OrderService : IOrderService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<OrderService> _logger;

    public OrderService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<OrderService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyList<Order>>> GetOrdersAsync(
        OrderStatus? status = null,
        Guid? accountId = null,
        DateTimeOffset? fromDate = null,
        DateTimeOffset? toDate = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Order>>("Tenant context is not set.");

        try
        {
            var query = _context.Orders
                .AsNoTracking()
                .Include(o => o.Account)
                .Include(o => o.Items)
                .Where(o => o.TenantId == tenantId.Value);

            if (status.HasValue)
                query = query.Where(o => o.OrderStatus == status.Value);

            if (accountId.HasValue)
                query = query.Where(o => o.AccountId == accountId.Value);

            if (fromDate.HasValue)
                query = query.Where(o => o.CreatedAt >= fromDate.Value);

            if (toDate.HasValue)
                query = query.Where(o => o.CreatedAt <= toDate.Value);

            var orders = await query
                .OrderByDescending(o => o.CreatedAt)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Order>>(orders);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving orders for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Order>>(ex.Message);
        }
    }

    public async Task<Result<Order>> GetOrderByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Order>("Tenant context is not set.");

        try
        {
            var order = await _context.Orders
                .AsNoTracking()
                .Include(o => o.Account)
                .Include(o => o.Items)
                    .ThenInclude(i => i.Product)
                .Include(o => o.Items)
                    .ThenInclude(i => i.Warehouse)
                .Include(o => o.Items)
                    .ThenInclude(i => i.OrderedUnit)
                .FirstOrDefaultAsync(o => o.TenantId == tenantId.Value && o.Id == id, cancellationToken);

            return order is null
                ? Result.Failure<Order>("Order not found.")
                : Result.Success(order);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving order {OrderId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Order>(ex.Message);
        }
    }

    public async Task<Result<Order>> CreateOrderAsync(Order order, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Order>("Tenant context is not set.");

        try
        {
            order.TenantId = tenantId.Value;

            if (string.IsNullOrWhiteSpace(order.IdempotencyKey))
                order.IdempotencyKey = Guid.NewGuid().ToString();

            if (string.IsNullOrWhiteSpace(order.OrderCode))
                order.OrderCode = $"ORD-{DateTimeOffset.UtcNow:yyyyMMddHHmmss}-{order.Id.ToString("N")[..6].ToUpperInvariant()}";

            foreach (var item in order.Items)
            {
                item.TenantId = tenantId.Value;
                item.OrderId = order.Id;
            }

            await _context.Orders.AddAsync(order, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(order);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating order for tenant {TenantId}", tenantId);
            return Result.Failure<Order>(ex.Message);
        }
    }
}
