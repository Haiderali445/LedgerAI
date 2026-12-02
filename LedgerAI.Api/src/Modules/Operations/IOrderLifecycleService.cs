using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Orders;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Orders;

namespace LedgerAI.Api.Modules.Operations;

public interface IOrderLifecycleService
{
    Task<Result<OrderLifecycleResult>> CreateAndRouteOrderAsync(
        CreateOrderDto dto,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<OrderLifecycleResult>> UpdatePendingOrderAsync(
        Guid orderId,
        UpdatePendingOrderDto dto,
        CancellationToken cancellationToken = default);

    Task<Result<OrderLifecycleResult>> ApproveOrderAsync(
        Guid orderId,
        ApproveOrderDto? dto = null,
        Guid? currentUserId = null,
        CancellationToken cancellationToken = default);

    Task<Result<OrderLifecycleResult>> RejectOrderAsync(
        Guid orderId,
        RejectOrderDto? dto = null,
        CancellationToken cancellationToken = default);

    Task<Result<OrderLifecycleResult>> CancelOrderAsync(
        Guid orderId,
        CancelOrderDto? dto = null,
        CancellationToken cancellationToken = default);

    Task<Result<bool>> DeleteOrderAsync(
        Guid orderId,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<StockReservation>>> GetOrderReservationsAsync(
        Guid orderId,
        CancellationToken cancellationToken = default);
}

public class OrderLifecycleResult
{
    public Order Order { get; set; } = null!;
    public decimal CreditExposure { get; set; }
    public IReadOnlyList<StockReservation> Reservations { get; set; } = Array.Empty<StockReservation>();
}
