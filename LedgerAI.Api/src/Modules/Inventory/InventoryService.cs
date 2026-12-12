using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;
using Npgsql;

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

    public async Task<Result<StockBatch>> GetBatchByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockBatch>("Tenant context is not set.");

        try
        {
            var batch = await _context.StockBatches
                .AsNoTracking()
                .Include(b => b.Warehouse)
                .Include(b => b.Product)
                .FirstOrDefaultAsync(b => b.TenantId == tenantId.Value && b.Id == id, cancellationToken);

            return batch is null
                ? Result.Failure<StockBatch>("Stock batch not found.")
                : Result.Success(batch);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving stock batch {BatchId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<StockBatch>(ex.Message);
        }
    }

    public async Task<Result<StockBatch>> CreateBatchAsync(StockBatch batch, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockBatch>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(batch.BatchCode))
            return Result.Failure<StockBatch>("BatchCode is required.");

        if (batch.QuantityOnHand < 0 || batch.UnitCost < 0)
            return Result.Failure<StockBatch>("QuantityOnHand and UnitCost must be non-negative.");

        var normalizedCode = batch.BatchCode.Trim();

        try
        {
            var duplicate = await _context.StockBatches
                .AsNoTracking()
                .AnyAsync(b => b.TenantId == tenantId.Value && b.BatchCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<StockBatch>($"Batch code '{normalizedCode}' already exists for this tenant.");

            var warehouseExists = await _context.Warehouses
                .AsNoTracking()
                .AnyAsync(w => w.TenantId == tenantId.Value && w.Id == batch.WarehouseId && w.IsActive, cancellationToken);
            if (!warehouseExists)
                return Result.Failure<StockBatch>("Referenced active warehouse does not exist for this tenant.");

            var productExists = await _context.Products
                .AsNoTracking()
                .AnyAsync(p => p.TenantId == tenantId.Value && p.Id == batch.ProductId && !p.IsDeleted, cancellationToken);
            if (!productExists)
                return Result.Failure<StockBatch>("Referenced product does not exist for this tenant.");

            batch.TenantId = tenantId.Value;
            batch.BatchCode = normalizedCode;
            batch.QuantityReserved = 0m;

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            await _context.StockBatches.AddAsync(batch, cancellationToken);

            if (batch.QuantityOnHand > 0)
            {
                await UpsertStockItemDeltaAsync(tenantId.Value, batch.WarehouseId, batch.ProductId, batch.QuantityOnHand, cancellationToken);
            }

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(batch);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating stock batch {BatchCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<StockBatch>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating stock batch {BatchCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<StockBatch>(ex.Message);
        }
    }

    public async Task<Result<StockBatch>> UpdateBatchAsync(
        Guid id,
        decimal unitCost,
        DateOnly? manufacturedAt,
        DateOnly? expiresAt,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockBatch>("Tenant context is not set.");

        if (unitCost < 0)
            return Result.Failure<StockBatch>("UnitCost must be non-negative.");

        try
        {
            var batch = await _context.StockBatches
                .FirstOrDefaultAsync(b => b.TenantId == tenantId.Value && b.Id == id, cancellationToken);

            if (batch is null)
                return Result.Failure<StockBatch>("Stock batch not found.");

            batch.UnitCost = unitCost;
            batch.ManufacturedAt = manufacturedAt;
            batch.ExpiresAt = expiresAt;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(batch);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating stock batch {BatchId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<StockBatch>(ex.Message);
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

    public async Task<Result<Warehouse>> GetWarehouseByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Warehouse>("Tenant context is not set.");

        try
        {
            var warehouse = await _context.Warehouses
                .AsNoTracking()
                .FirstOrDefaultAsync(w => w.TenantId == tenantId.Value && w.Id == id, cancellationToken);

            return warehouse is null
                ? Result.Failure<Warehouse>("Warehouse not found.")
                : Result.Success(warehouse);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving warehouse {WarehouseId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Warehouse>(ex.Message);
        }
    }

    public async Task<Result<Warehouse>> CreateWarehouseAsync(Warehouse warehouse, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Warehouse>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(warehouse.WarehouseCode) || string.IsNullOrWhiteSpace(warehouse.Name))
            return Result.Failure<Warehouse>("WarehouseCode and Name are required.");

        var normalizedCode = warehouse.WarehouseCode.Trim();

        try
        {
            var duplicate = await _context.Warehouses
                .AsNoTracking()
                .AnyAsync(w => w.TenantId == tenantId.Value && w.WarehouseCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Warehouse>($"Warehouse code '{normalizedCode}' already exists for this tenant.");

            warehouse.TenantId = tenantId.Value;
            warehouse.WarehouseCode = normalizedCode;
            warehouse.Name = warehouse.Name.Trim();

            await _context.Warehouses.AddAsync(warehouse, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(warehouse);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating warehouse {WarehouseCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Warehouse>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating warehouse {WarehouseCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Warehouse>(ex.Message);
        }
    }

    public async Task<Result<Warehouse>> UpdateWarehouseAsync(Guid id, Warehouse warehouse, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Warehouse>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(warehouse.WarehouseCode) || string.IsNullOrWhiteSpace(warehouse.Name))
            return Result.Failure<Warehouse>("WarehouseCode and Name are required.");

        var normalizedCode = warehouse.WarehouseCode.Trim();

        try
        {
            var existing = await _context.Warehouses
                .FirstOrDefaultAsync(w => w.TenantId == tenantId.Value && w.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<Warehouse>("Warehouse not found.");

            var duplicate = await _context.Warehouses
                .AsNoTracking()
                .AnyAsync(w => w.TenantId == tenantId.Value && w.Id != id && w.WarehouseCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Warehouse>($"Warehouse code '{normalizedCode}' already exists for this tenant.");

            existing.WarehouseCode = normalizedCode;
            existing.Name = warehouse.Name.Trim();
            existing.Address = warehouse.Address;
            existing.IsActive = warehouse.IsActive;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating warehouse {WarehouseId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Warehouse>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating warehouse {WarehouseId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Warehouse>(ex.Message);
        }
    }

    public async Task<Result<Warehouse>> DeactivateWarehouseAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Warehouse>("Tenant context is not set.");

        try
        {
            var existing = await _context.Warehouses
                .FirstOrDefaultAsync(w => w.TenantId == tenantId.Value && w.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<Warehouse>("Warehouse not found.");

            existing.IsActive = false;
            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deactivating warehouse {WarehouseId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Warehouse>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<StockMovement>>> GetMovementsAsync(
        Guid? productId = null,
        Guid? warehouseId = null,
        StockMovementType? movementType = null,
        DateTimeOffset? fromDate = null,
        DateTimeOffset? toDate = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<StockMovement>>("Tenant context is not set.");

        try
        {
            var query = _context.StockMovements
                .AsNoTracking()
                .Where(m => m.TenantId == tenantId.Value);

            if (productId.HasValue)
                query = query.Where(m => m.ProductId == productId.Value);

            if (warehouseId.HasValue)
                query = query.Where(m => m.WarehouseId == warehouseId.Value);

            if (movementType.HasValue)
                query = query.Where(m => m.MovementType == movementType.Value);

            if (fromDate.HasValue)
                query = query.Where(m => m.CreatedAt >= fromDate.Value);

            if (toDate.HasValue)
                query = query.Where(m => m.CreatedAt <= toDate.Value);

            var movements = await query
                .OrderByDescending(m => m.CreatedAt)
                .Take(500)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<StockMovement>>(movements);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving stock movements for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<StockMovement>>(ex.Message);
        }
    }

    public async Task<Result<StockMovement>> RecordMovementAsync(StockMovement movement, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockMovement>("Tenant context is not set.");

        if (!Enum.IsDefined(movement.MovementType))
            return Result.Failure<StockMovement>("Invalid stock movement type.");

        if (movement.QuantityDelta == 0)
            return Result.Failure<StockMovement>("QuantityDelta cannot be zero.");

        if (string.IsNullOrWhiteSpace(movement.ReferenceType))
            return Result.Failure<StockMovement>("ReferenceType is required.");

        try
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var batch = await _context.StockBatches
                .FirstOrDefaultAsync(
                    b => b.TenantId == tenantId.Value
                         && b.Id == movement.BatchId
                         && b.WarehouseId == movement.WarehouseId
                         && b.ProductId == movement.ProductId,
                    cancellationToken);

            if (batch is null)
                return Result.Failure<StockBatch>("Referenced stock batch not found for this tenant, warehouse, and product.").IsFailure
                    ? Result.Failure<StockMovement>("Referenced stock batch not found for this tenant, warehouse, and product.")
                    : Result.Failure<StockMovement>("Referenced stock batch not found.");

            var newBatchQty = batch.QuantityOnHand + movement.QuantityDelta;
            if (newBatchQty < 0)
                return Result.Failure<StockMovement>("Insufficient stock on hand in the specified batch.");

            if (newBatchQty < batch.QuantityReserved)
                return Result.Failure<StockMovement>("Stock on hand cannot drop below reserved batch quantity.");

            batch.QuantityOnHand = newBatchQty;

            await UpsertStockItemDeltaAsync(
                tenantId.Value,
                movement.WarehouseId,
                movement.ProductId,
                movement.QuantityDelta,
                cancellationToken);

            movement.TenantId = tenantId.Value;
            movement.ReferenceType = movement.ReferenceType.Trim();
            movement.CreatedAt = DateTimeOffset.UtcNow;

            await _context.StockMovements.AddAsync(movement, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(movement);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation recording stock movement for tenant {TenantId}", tenantId);
            return Result.Failure<StockMovement>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error recording stock movement for tenant {TenantId}", tenantId);
            return Result.Failure<StockMovement>(ex.Message);
        }
    }

    private async Task UpsertStockItemDeltaAsync(
        Guid tenantId,
        Guid warehouseId,
        Guid productId,
        decimal quantityDelta,
        CancellationToken cancellationToken)
    {
        var stockItem = await _context.StockItems
            .FirstOrDefaultAsync(
                s => s.TenantId == tenantId && s.WarehouseId == warehouseId && s.ProductId == productId,
                cancellationToken);

        if (stockItem is null)
        {
            stockItem = new StockItem
            {
                TenantId = tenantId,
                WarehouseId = warehouseId,
                ProductId = productId,
                QuantityOnHand = quantityDelta,
                QuantityReserved = 0m,
                UpdatedAt = DateTimeOffset.UtcNow
            };
            await _context.StockItems.AddAsync(stockItem, cancellationToken);
        }
        else
        {
            stockItem.QuantityOnHand += quantityDelta;
            stockItem.UpdatedAt = DateTimeOffset.UtcNow;
        }
    }

    private static string MapDbConstraintError(DbUpdateException ex)
    {
        if (ex.InnerException is PostgresException pg)
        {
            return pg.SqlState switch
            {
                "23505" => "A record with the same unique code already exists for this tenant.",
                "23503" => "Referenced warehouse, product, or batch does not exist.",
                "23514" => "Stock movement or batch violates a database check constraint.",
                _ => pg.MessageText
            };
        }

        return ex.Message;
    }
}
