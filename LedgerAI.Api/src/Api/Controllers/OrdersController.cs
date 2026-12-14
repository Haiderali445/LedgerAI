using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Orders;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Operations;
using LedgerAI.Api.Modules.Orders;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _orderService;
    private readonly IOrderLifecycleService _orderLifecycleService;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<OrdersController> _logger;

    public OrdersController(
        IOrderService orderService,
        IOrderLifecycleService orderLifecycleService,
        ITenantProvider tenantProvider,
        ILogger<OrdersController> logger)
    {
        _orderService = orderService;
        _orderLifecycleService = orderLifecycleService;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersView)]
    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<OrderDto>>>> GetOrders(
        [FromQuery] Core.Enums.OrderStatus? status,
        [FromQuery] Guid? accountId,
        [FromQuery] DateTimeOffset? fromDate,
        [FromQuery] DateTimeOffset? toDate,
        CancellationToken cancellationToken)
    {
        var result = await _orderService.GetOrdersAsync(status, accountId, fromDate, toDate, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<OrderDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<OrderDto>>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersView)]
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<OrderDto>>> GetOrderById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _orderService.GetOrderByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<OrderDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<OrderDto>.Ok(MapToDto(result.Value)));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersView)]
    [HttpGet("{id:guid}/reservations")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<StockReservationDto>>>> GetOrderReservations(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.GetOrderReservationsAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<IReadOnlyList<StockReservationDto>>(result.Error!);

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<StockReservationDto>>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersCreate)]
    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<OrderLifecycleResultDto>>> CreateOrder(
        [FromBody] CreateOrderDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.CreateAndRouteOrderAsync(dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<OrderLifecycleResultDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/orders/{mapped.Order.Id}", ApiResponseDto<OrderLifecycleResultDto>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersCreate)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<OrderLifecycleResultDto>>> UpdatePendingOrder(
        Guid id,
        [FromBody] UpdatePendingOrderDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.UpdatePendingOrderAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<OrderLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<OrderLifecycleResultDto>.Ok(MapToDto(result.Value), "Pending order updated."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersApprove)]
    [HttpPost("{id:guid}/approve")]
    public async Task<ActionResult<ApiResponseDto<OrderLifecycleResultDto>>> ApproveOrder(
        Guid id,
        [FromBody] ApproveOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.ApproveOrderAsync(id, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<OrderLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<OrderLifecycleResultDto>.Ok(MapToDto(result.Value), "Order approved and stock reserved."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersReject)]
    [HttpPost("{id:guid}/reject")]
    public async Task<ActionResult<ApiResponseDto<OrderLifecycleResultDto>>> RejectOrder(
        Guid id,
        [FromBody] RejectOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.RejectOrderAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<OrderLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<OrderLifecycleResultDto>.Ok(MapToDto(result.Value), "Order rejected."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersCancel)]
    [HttpPost("{id:guid}/cancel")]
    public async Task<ActionResult<ApiResponseDto<OrderLifecycleResultDto>>> CancelOrder(
        Guid id,
        [FromBody] CancelOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.CancelOrderAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<OrderLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<OrderLifecycleResultDto>.Ok(MapToDto(result.Value), "Order cancelled and reservations released."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.OrdersDelete)]
    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<object>>> DeleteOrder(Guid id, CancellationToken cancellationToken)
    {
        var result = await _orderLifecycleService.DeleteOrderAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<object>(result.Error!);

        return Ok(ApiResponseDto<object>.Ok(new { id, deleted = true }, "Order deleted."));
    }

    private Guid? GetCurrentUserId()
    {
        var actorId = _tenantProvider.GetCurrentUserId();
        if (actorId.HasValue && actorId.Value != Guid.Empty)
            return actorId.Value;

        var claim = User.FindFirst("user_id")?.Value ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var userId) && userId != Guid.Empty ? userId : null;
    }

    private ActionResult<ApiResponseDto<T>> MapFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));

        if (error.Contains("Duplicate", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Only PENDING_APPROVAL", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Only PENDING_APPROVAL or VALIDATED", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Cannot delete", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Insufficient", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Credit limit", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
    }

    private static OrderDto MapToDto(Order order) => new()
    {
        Id = order.Id,
        OrderCode = order.OrderCode,
        AccountId = order.AccountId,
        OrderStatus = order.OrderStatus,
        PaymentTerms = order.PaymentTerms,
        TotalAmount = order.TotalAmount,
        UpfrontPaidAmount = order.UpfrontPaidAmount,
        AiConfidenceScore = order.AiConfidenceScore,
        RequiresApproval = order.RequiresApproval,
        ApprovalReason = order.ApprovalReason,
        CreatedAt = order.CreatedAt,
        Items = order.Items.Select(item => new OrderItemDto
        {
            Id = item.Id,
            ProductId = item.ProductId,
            WarehouseId = item.WarehouseId,
            BatchId = item.BatchId,
            OrderedUnitId = item.OrderedUnitId,
            OrderedQuantity = item.OrderedQuantity,
            OrderedUnitPrice = item.OrderedUnitPrice,
            TotalPrice = item.TotalPrice
        }).ToList()
    };

    private static StockReservationDto MapToDto(StockReservation reservation) => new()
    {
        Id = reservation.Id,
        OrderId = reservation.OrderId,
        OrderItemId = reservation.OrderItemId,
        WarehouseId = reservation.WarehouseId,
        ProductId = reservation.ProductId,
        BatchId = reservation.BatchId,
        ReservedQuantity = reservation.ReservedQuantity,
        ReleasedQuantity = reservation.ReleasedQuantity,
        CommittedQuantity = reservation.CommittedQuantity,
        OpenReservedQuantity = Math.Round(
            reservation.ReservedQuantity - reservation.ReleasedQuantity - reservation.CommittedQuantity,
            4,
            MidpointRounding.AwayFromZero),
        Status = reservation.Status,
        CreatedAt = reservation.CreatedAt
    };

    private static OrderLifecycleResultDto MapToDto(OrderLifecycleResult result) => new()
    {
        Order = MapToDto(result.Order),
        CreditExposure = result.CreditExposure,
        Reservations = result.Reservations.Select(MapToDto).ToList()
    };
}
