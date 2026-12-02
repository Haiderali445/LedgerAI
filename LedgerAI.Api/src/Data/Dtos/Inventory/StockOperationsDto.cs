using LedgerAI.Api.Data.Dtos.Inventory;

namespace LedgerAI.Api.Data.Dtos.Inventory;

public class StockAdjustmentDto
{
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public Guid BatchId { get; set; }
    public decimal QuantityDelta { get; set; }
    public bool IsDamageOrExpiry { get; set; } = false;
    public string? Notes { get; set; }
}

public class StockTransferDto
{
    public Guid SourceWarehouseId { get; set; }
    public Guid DestinationWarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public Guid SourceBatchId { get; set; }
    public decimal Quantity { get; set; }
    public string? Notes { get; set; }
}

public class StockTransferResultDto
{
    public Guid TransferReferenceId { get; set; }
    public Guid SourceBatchId { get; set; }
    public Guid DestinationBatchId { get; set; }
    public decimal QuantityTransferred { get; set; }
    public StockMovementDto OutMovement { get; set; } = new();
    public StockMovementDto InMovement { get; set; } = new();
}
