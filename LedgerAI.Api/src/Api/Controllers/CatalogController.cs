using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Data.Dtos.Catalog;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.Catalog;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class CatalogController : ControllerBase
{
    private readonly ICatalogService _catalogService;
    private readonly ILogger<CatalogController> _logger;

    public CatalogController(ICatalogService catalogService, ILogger<CatalogController> logger)
    {
        _catalogService = catalogService;
        _logger = logger;
    }

    [HttpGet("products")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<ProductDto>>>> GetProducts(CancellationToken cancellationToken)
    {
        _logger.LogInformation("Retrieving catalog products");
        var result = await _catalogService.GetProductsAsync(cancellationToken);
        if (result.IsFailure)
        {
            _logger.LogWarning("Catalog product retrieval failed");
            return BadRequest(ApiResponseDto<IReadOnlyList<ProductDto>>.Fail(result.Error!));
        }

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<ProductDto>>.Ok(mapped));
    }

    [HttpGet("products/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<ProductDto>>> GetProductById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetProductByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<ProductDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<ProductDto>.Ok(MapToDto(result.Value)));
    }

    [HttpGet("categories")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<CategoryDto>>>> GetCategories(CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetCategoriesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<CategoryDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<CategoryDto>>.Ok(mapped));
    }

    [HttpGet("uom")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>>> GetUnitsOfMeasure(CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetUnitsOfMeasureAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>.Ok(mapped));
    }

    private static ProductDto MapToDto(Product product) => new()
    {
        Id = product.Id,
        ProductCode = product.ProductCode,
        Name = product.Name,
        CategoryId = product.CategoryId,
        CategoryName = product.Category?.Name,
        BaseUnitId = product.BaseUnitId,
        BaseUnitCode = product.BaseUnit?.UnitCode,
        DefaultSalesPrice = product.DefaultSalesPrice,
        DefaultPurchasePrice = product.DefaultPurchasePrice,
        MinimumStock = product.MinimumStock,
        IsActive = product.IsActive
    };

    private static CategoryDto MapToDto(Category category) => new()
    {
        Id = category.Id,
        Name = category.Name,
        Description = category.Description,
        IsActive = category.IsActive
    };

    private static UnitOfMeasureDto MapToDto(UnitOfMeasure unit) => new()
    {
        Id = unit.Id,
        UnitCode = unit.UnitCode,
        Name = unit.Name,
        AllowFractional = unit.AllowFractional
    };
}
