using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Inventory;

public class InventoryService : IInventoryService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<InventoryService> _logger;

    public InventoryService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<InventoryService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyList<StockItem>>> GetStockItemsAsync(Guid? warehouseId = null, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<StockItem>>("Tenant context is not set.");

        try
        {
            var query = _context.StockItems
                .AsNoTracking()
                .Include(s => s.Warehouse)
                .Include(s => s.Product)
                .Where(s => s.TenantId == tenantId.Value);

            if (warehouseId.HasValue)
                query = query.Where(s => s.WarehouseId == warehouseId.Value);

            var items = await query
                .OrderBy(s => s.Product!.Name)
                .ThenBy(s => s.Warehouse!.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<StockItem>>(items);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving stock items for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<StockItem>>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<StockBatch>>> GetBatchesAsync(Guid productId, Guid warehouseId, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<StockBatch>>("Tenant context is not set.");

        try
        {
            var batches = await _context.StockBatches
                .AsNoTracking()
                .Include(b => b.Warehouse)
                .Include(b => b.Product)
                .Where(b => b.TenantId == tenantId.Value
                            && b.ProductId == productId
                            && b.WarehouseId == warehouseId
                            && b.QuantityOnHand > 0)
                .OrderBy(b => b.ExpiresAt == null)
                .ThenBy(b => b.ExpiresAt)
                .ThenBy(b => b.CreatedAt)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<StockBatch>>(batches);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving stock batches for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<StockBatch>>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<Warehouse>>> GetWarehousesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Warehouse>>("Tenant context is not set.");

        try
        {
            var warehouses = await _context.Warehouses
                .AsNoTracking()
                .Where(w => w.TenantId == tenantId.Value && w.IsActive)
                .OrderBy(w => w.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Warehouse>>(warehouses);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving warehouses for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Warehouse>>(ex.Message);
        }
    }
}
