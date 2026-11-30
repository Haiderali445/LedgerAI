using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Inventory;
using LedgerAI.Api.Modules.Inventory;

namespace LedgerAI.Api.Modules.Operations;

public interface IStockOperationsService
{
    Task<Result<StockMovement>> AdjustStockAsync(
        StockAdjustmentDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default);

    Task<Result<StockTransferResult>> TransferStockAsync(
        StockTransferDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default);
}

public class StockTransferResult
{
    public Guid TransferReferenceId { get; set; }
    public Guid SourceBatchId { get; set; }
    public Guid DestinationBatchId { get; set; }
    public decimal QuantityTransferred { get; set; }
    public StockMovement OutMovement { get; set; } = null!;
    public StockMovement InMovement { get; set; } = null!;
}
