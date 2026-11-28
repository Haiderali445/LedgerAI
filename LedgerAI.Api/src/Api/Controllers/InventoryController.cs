using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Inventory;
using LedgerAI.Api.Modules.Inventory;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class InventoryController : ControllerBase
{
    private readonly IInventoryService _inventoryService;
    private readonly ILogger<InventoryController> _logger;

    public InventoryController(IInventoryService inventoryService, ILogger<InventoryController> logger)
    {
        _inventoryService = inventoryService;
        _logger = logger;
    }

    [HttpGet("warehouses")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<WarehouseDto>>>> GetWarehouses(CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetWarehousesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<WarehouseDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<WarehouseDto>>.Ok(mapped));
    }

    [HttpGet("stock")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<object>>>> GetStockItems(
        [FromQuery] Guid? warehouseId,
        CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetStockItemsAsync(warehouseId, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<object>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).Cast<object>().ToList();
        return Ok(ApiResponseDto<IReadOnlyList<object>>.Ok(mapped));
    }

    [HttpGet("batches")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<StockBatchDto>>>> GetBatches(
        [FromQuery] Guid productId,
        [FromQuery] Guid warehouseId,
        CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetBatchesAsync(productId, warehouseId, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<StockBatchDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<StockBatchDto>>.Ok(mapped));
    }

    private static WarehouseDto MapToDto(Warehouse warehouse) => new()
    {
        Id = warehouse.Id,
        WarehouseCode = warehouse.WarehouseCode,
        Name = warehouse.Name,
        Address = warehouse.Address,
        IsActive = warehouse.IsActive
    };

    private static StockBatchDto MapToDto(StockBatch batch) => new()
    {
        Id = batch.Id,
        WarehouseId = batch.WarehouseId,
        ProductId = batch.ProductId,
        BatchCode = batch.BatchCode,
        UnitCost = batch.UnitCost,
        QuantityOnHand = batch.QuantityOnHand,
        QuantityReserved = batch.QuantityReserved,
        ExpiresAt = batch.ExpiresAt
    };

    private static StockItemDto MapToDto(StockItem item) => new(
        item.Id,
        item.WarehouseId,
        item.Warehouse?.Name,
        item.ProductId,
        item.Product?.ProductCode,
        item.Product?.Name,
        item.QuantityOnHand,
        item.QuantityReserved);

    private sealed record StockItemDto(
        Guid Id,
        Guid WarehouseId,
        string? WarehouseName,
        Guid ProductId,
        string? ProductCode,
        string? ProductName,
        decimal QuantityOnHand,
        decimal QuantityReserved);
}
