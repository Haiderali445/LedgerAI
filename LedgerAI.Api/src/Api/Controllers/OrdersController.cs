using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Orders;
using LedgerAI.Api.Modules.Orders;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class OrdersController : ControllerBase
{
    private readonly IOrderService _orderService;
    private readonly ILogger<OrdersController> _logger;

    public OrdersController(IOrderService orderService, ILogger<OrdersController> logger)
    {
        _orderService = orderService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<OrderDto>>>> GetOrders(CancellationToken cancellationToken)
    {
        var result = await _orderService.GetOrdersAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<OrderDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<OrderDto>>.Ok(mapped));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<OrderDto>>> GetOrderById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _orderService.GetOrderByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<OrderDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<OrderDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<OrderDto>>> CreateOrder(
        [FromBody] CreateOrderDto dto,
        CancellationToken cancellationToken)
    {
        var order = new Order
        {
            AccountId = dto.AccountId,
            PaymentTerms = dto.PaymentTerms,
            UpfrontPaidAmount = dto.UpfrontPaidAmount,
            RawIntentSummary = dto.RawIntentSummary,
            TotalAmount = dto.Items.Sum(i => i.OrderedQuantity * i.OrderedUnitPrice),
            Items = dto.Items.Select(i => new OrderItem
            {
                ProductId = i.ProductId,
                WarehouseId = i.WarehouseId,
                BatchId = i.BatchId,
                OrderedUnitId = i.OrderedUnitId,
                OrderedQuantity = i.OrderedQuantity,
                OrderedUnitPrice = i.OrderedUnitPrice,
                ConversionFactor = 1m,
                BaseQuantity = i.OrderedQuantity
            }).ToList()
        };

        var result = await _orderService.CreateOrderAsync(order, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<OrderDto>.Fail(result.Error!));

        var mapped = MapToDto(result.Value);
        return Created($"/api/orders/{mapped.Id}", ApiResponseDto<OrderDto>.Ok(mapped));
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
        CreatedAt = order.CreatedAt
    };
}
