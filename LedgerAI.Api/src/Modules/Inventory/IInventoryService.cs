using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;

namespace LedgerAI.Api.Modules.Inventory;

public interface IInventoryService
{
    Task<Result<IReadOnlyList<StockItem>>> GetStockItemsAsync(Guid? warehouseId = null, CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<StockBatch>>> GetBatchesAsync(Guid productId, Guid warehouseId, CancellationToken cancellationToken = default);
    Task<Result<StockBatch>> GetBatchByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<StockBatch>> CreateBatchAsync(StockBatch batch, CancellationToken cancellationToken = default);
    Task<Result<StockBatch>> UpdateBatchAsync(Guid id, decimal unitCost, DateOnly? manufacturedAt, DateOnly? expiresAt, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<Warehouse>>> GetWarehousesAsync(CancellationToken cancellationToken = default);
    Task<Result<Warehouse>> GetWarehouseByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<Warehouse>> CreateWarehouseAsync(Warehouse warehouse, CancellationToken cancellationToken = default);
    Task<Result<Warehouse>> UpdateWarehouseAsync(Guid id, Warehouse warehouse, CancellationToken cancellationToken = default);
    Task<Result<Warehouse>> DeactivateWarehouseAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<StockMovement>>> GetMovementsAsync(
        Guid? productId = null,
        Guid? warehouseId = null,
        StockMovementType? movementType = null,
        DateTimeOffset? fromDate = null,
        DateTimeOffset? toDate = null,
        CancellationToken cancellationToken = default);
    Task<Result<StockMovement>> RecordMovementAsync(StockMovement movement, CancellationToken cancellationToken = default);
}
