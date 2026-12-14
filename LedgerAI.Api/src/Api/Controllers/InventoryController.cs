using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Inventory;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Operations;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class InventoryController : ControllerBase
{
    private readonly IInventoryService _inventoryService;
    private readonly IStockOperationsService _stockOperationsService;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<InventoryController> _logger;

    public InventoryController(
        IInventoryService inventoryService,
        IStockOperationsService stockOperationsService,
        ITenantProvider tenantProvider,
        ILogger<InventoryController> logger)
    {
        _inventoryService = inventoryService;
        _stockOperationsService = stockOperationsService;
        _tenantProvider = tenantProvider;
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

    [HttpGet("warehouses/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<WarehouseDto>>> GetWarehouseById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetWarehouseByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<WarehouseDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<WarehouseDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost("warehouses")]
    public async Task<ActionResult<ApiResponseDto<WarehouseDto>>> CreateWarehouse(
        [FromBody] CreateWarehouseDto dto,
        CancellationToken cancellationToken)
    {
        var warehouse = new Warehouse
        {
            WarehouseCode = dto.WarehouseCode,
            Name = dto.Name,
            Address = dto.Address,
            IsActive = dto.IsActive
        };

        var result = await _inventoryService.CreateWarehouseAsync(warehouse, cancellationToken);
        if (result.IsFailure)
            return MapFailure<WarehouseDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/inventory/warehouses/{mapped.Id}", ApiResponseDto<WarehouseDto>.Ok(mapped));
    }

    [HttpPut("warehouses/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<WarehouseDto>>> UpdateWarehouse(
        Guid id,
        [FromBody] UpdateWarehouseDto dto,
        CancellationToken cancellationToken)
    {
        var warehouse = new Warehouse
        {
            WarehouseCode = dto.WarehouseCode,
            Name = dto.Name,
            Address = dto.Address,
            IsActive = dto.IsActive
        };

        var result = await _inventoryService.UpdateWarehouseAsync(id, warehouse, cancellationToken);
        if (result.IsFailure)
            return MapFailure<WarehouseDto>(result.Error!);

        return Ok(ApiResponseDto<WarehouseDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("warehouses/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<WarehouseDto>>> DeactivateWarehouse(Guid id, CancellationToken cancellationToken)
    {
        var result = await _inventoryService.DeactivateWarehouseAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<WarehouseDto>(result.Error!);

        return Ok(ApiResponseDto<WarehouseDto>.Ok(MapToDto(result.Value), "Warehouse deactivated."));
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

    [HttpGet("batches/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<StockBatchDto>>> GetBatchById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetBatchByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<StockBatchDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<StockBatchDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost("batches")]
    public async Task<ActionResult<ApiResponseDto<StockBatchDto>>> CreateBatch(
        [FromBody] CreateStockBatchDto dto,
        CancellationToken cancellationToken)
    {
        var batch = new StockBatch
        {
            WarehouseId = dto.WarehouseId,
            ProductId = dto.ProductId,
            BatchCode = dto.BatchCode,
            UnitCost = dto.UnitCost,
            QuantityOnHand = dto.QuantityOnHand,
            ManufacturedAt = dto.ManufacturedAt,
            ExpiresAt = dto.ExpiresAt
        };

        var result = await _inventoryService.CreateBatchAsync(batch, cancellationToken);
        if (result.IsFailure)
            return MapFailure<StockBatchDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/inventory/batches/{mapped.Id}", ApiResponseDto<StockBatchDto>.Ok(mapped));
    }

    [HttpPut("batches/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<StockBatchDto>>> UpdateBatch(
        Guid id,
        [FromBody] UpdateStockBatchDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _inventoryService.UpdateBatchAsync(
            id,
            dto.UnitCost,
            dto.ManufacturedAt,
            dto.ExpiresAt,
            cancellationToken);

        if (result.IsFailure)
            return MapFailure<StockBatchDto>(result.Error!);

        return Ok(ApiResponseDto<StockBatchDto>.Ok(MapToDto(result.Value)));
    }

    [HttpGet("movements")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<StockMovementDto>>>> GetMovements(
        [FromQuery] Guid? productId,
        [FromQuery] Guid? warehouseId,
        [FromQuery] StockMovementType? movementType,
        [FromQuery] DateTimeOffset? fromDate,
        [FromQuery] DateTimeOffset? toDate,
        CancellationToken cancellationToken)
    {
        var result = await _inventoryService.GetMovementsAsync(productId, warehouseId, movementType, fromDate, toDate, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<StockMovementDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<StockMovementDto>>.Ok(mapped));
    }

    [HttpPost("movements")]
    public async Task<ActionResult<ApiResponseDto<StockMovementDto>>> RecordMovement(
        [FromBody] RecordStockMovementDto dto,
        CancellationToken cancellationToken)
    {
        var movement = new StockMovement
        {
            WarehouseId = dto.WarehouseId,
            ProductId = dto.ProductId,
            BatchId = dto.BatchId,
            MovementType = dto.MovementType,
            QuantityDelta = dto.QuantityDelta,
            UnitCost = dto.UnitCost,
            ReferenceType = dto.ReferenceType,
            ReferenceId = dto.ReferenceId,
            Notes = dto.Notes
        };

        var result = await _inventoryService.RecordMovementAsync(movement, cancellationToken);
        if (result.IsFailure)
            return MapFailure<StockMovementDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/inventory/movements/{mapped.Id}", ApiResponseDto<StockMovementDto>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InventoryAdjust)]
    [HttpPost("adjustments")]
    public async Task<ActionResult<ApiResponseDto<StockMovementDto>>> AdjustStock(
        [FromBody] StockAdjustmentDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _stockOperationsService.AdjustStockAsync(dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<StockMovementDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/inventory/movements/{mapped.Id}", ApiResponseDto<StockMovementDto>.Ok(mapped, "Stock adjustment recorded."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InventoryAdjust)]
    [HttpPost("transfers")]
    public async Task<ActionResult<ApiResponseDto<StockTransferResultDto>>> TransferStock(
        [FromBody] StockTransferDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _stockOperationsService.TransferStockAsync(dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<StockTransferResultDto>(result.Error!);

        return Created("/api/inventory/movements", ApiResponseDto<StockTransferResultDto>.Ok(MapToDto(result.Value), "Stock transfer completed."));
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

        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Insufficient", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("QuantityReserved", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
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
        ManufacturedAt = batch.ManufacturedAt,
        ExpiresAt = batch.ExpiresAt
    };

    private static StockMovementDto MapToDto(StockMovement movement) => new()
    {
        Id = movement.Id,
        WarehouseId = movement.WarehouseId,
        ProductId = movement.ProductId,
        BatchId = movement.BatchId,
        MovementType = FormatMovementType(movement.MovementType),
        QuantityDelta = movement.QuantityDelta,
        UnitCost = movement.UnitCost,
        ReferenceType = movement.ReferenceType,
        ReferenceId = movement.ReferenceId,
        CreatedAt = movement.CreatedAt
    };

    private static StockTransferResultDto MapToDto(StockTransferResult result) => new()
    {
        TransferReferenceId = result.TransferReferenceId,
        SourceBatchId = result.SourceBatchId,
        DestinationBatchId = result.DestinationBatchId,
        QuantityTransferred = result.QuantityTransferred,
        OutMovement = MapToDto(result.OutMovement),
        InMovement = MapToDto(result.InMovement)
    };

    private static string FormatMovementType(StockMovementType movementType) => movementType switch
    {
        StockMovementType.SalesReturn => "SALES_RETURN",
        StockMovementType.PurchaseReturn => "PURCHASE_RETURN",
        StockMovementType.TransferIn => "TRANSFER_IN",
        StockMovementType.TransferOut => "TRANSFER_OUT",
        StockMovementType.DamageExpiry => "DAMAGE_EXPIRY",
        StockMovementType.Purchase => "PURCHASE",
        StockMovementType.Sale => "SALE",
        StockMovementType.Adjustment => "ADJUSTMENT",
        _ => movementType.ToString().ToUpperInvariant()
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
