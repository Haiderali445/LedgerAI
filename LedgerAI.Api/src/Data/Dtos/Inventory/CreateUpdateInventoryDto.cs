using LedgerAI.Api.Core.Enums;

namespace LedgerAI.Api.Data.Dtos.Inventory;

public class CreateWarehouseDto
{
    public string WarehouseCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Address { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateWarehouseDto
{
    public string WarehouseCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? Address { get; set; }
    public bool IsActive { get; set; } = true;
}

public class CreateStockBatchDto
{
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public string BatchCode { get; set; } = string.Empty;
    public decimal UnitCost { get; set; }
    public decimal QuantityOnHand { get; set; }
    public DateOnly? ManufacturedAt { get; set; }
    public DateOnly? ExpiresAt { get; set; }
}

public class UpdateStockBatchDto
{
    public decimal UnitCost { get; set; }
    public DateOnly? ManufacturedAt { get; set; }
    public DateOnly? ExpiresAt { get; set; }
}

public class RecordStockMovementDto
{
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public Guid BatchId { get; set; }
    public StockMovementType MovementType { get; set; } = StockMovementType.Purchase;
    public decimal QuantityDelta { get; set; }
    public decimal UnitCost { get; set; }
    public string ReferenceType { get; set; } = string.Empty;
    public Guid ReferenceId { get; set; }
    public string? Notes { get; set; }
}
