using LedgerAI.Api.Core.Enums;

namespace LedgerAI.Api.Data.Dtos.Orders;

public class UpdatePendingOrderDto
{
    public PaymentTerms PaymentTerms { get; set; } = PaymentTerms.Credit;
    public decimal UpfrontPaidAmount { get; set; }
    public decimal? AiConfidenceScore { get; set; }
    public string? RawIntentSummary { get; set; }
    public string? ExecutionMetadataJson { get; set; }
    public List<CreateOrderItemDto> Items { get; set; } = new();
}

public class ApproveOrderDto
{
    public Guid? ApprovedBy { get; set; }
    public string? Notes { get; set; }
}

public class RejectOrderDto
{
    public string? Reason { get; set; }
}

public class CancelOrderDto
{
    public string? Reason { get; set; }
}

public class StockReservationDto
{
    public Guid Id { get; set; }
    public Guid OrderId { get; set; }
    public Guid OrderItemId { get; set; }
    public Guid WarehouseId { get; set; }
    public Guid ProductId { get; set; }
    public Guid BatchId { get; set; }
    public decimal ReservedQuantity { get; set; }
    public decimal ReleasedQuantity { get; set; }
    public decimal CommittedQuantity { get; set; }
    public decimal OpenReservedQuantity { get; set; }
    public string Status { get; set; } = string.Empty;
    public DateTimeOffset CreatedAt { get; set; }
}

public class OrderLifecycleResultDto
{
    public OrderDto Order { get; set; } = new();
    public decimal CreditExposure { get; set; }
    public IReadOnlyList<StockReservationDto> Reservations { get; set; } = Array.Empty<StockReservationDto>();
}
