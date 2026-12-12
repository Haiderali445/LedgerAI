using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;

namespace LedgerAI.Api.Modules.Orders;

public interface IOrderService
{
    Task<Result<IReadOnlyList<Order>>> GetOrdersAsync(
        OrderStatus? status = null,
        Guid? accountId = null,
        DateTimeOffset? fromDate = null,
        DateTimeOffset? toDate = null,
        CancellationToken cancellationToken = default);
    Task<Result<Order>> GetOrderByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<Order>> CreateOrderAsync(Order order, CancellationToken cancellationToken = default);
}
