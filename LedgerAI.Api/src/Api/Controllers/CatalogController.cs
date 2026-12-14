using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Catalog;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.Catalog;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CatalogManage)]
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

    [AllowAnonymous]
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

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CatalogView)]
    [HttpGet("products/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<ProductDto>>> GetProductById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetProductByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<ProductDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<ProductDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost("products")]
    public async Task<ActionResult<ApiResponseDto<ProductDto>>> CreateProduct(
        [FromBody] CreateProductDto dto,
        CancellationToken cancellationToken)
    {
        var product = new Product
        {
            ProductCode = dto.ProductCode,
            Name = dto.Name,
            CategoryId = dto.CategoryId,
            BaseUnitId = dto.BaseUnitId,
            SecondaryUnitId = dto.SecondaryUnitId,
            PackSize = dto.PackSize,
            Barcode = dto.Barcode,
            DefaultPurchasePrice = dto.DefaultPurchasePrice,
            DefaultSalesPrice = dto.DefaultSalesPrice,
            MinimumStock = dto.MinimumStock,
            IsService = dto.IsService,
            IsActive = dto.IsActive,
            AttributesJson = string.IsNullOrWhiteSpace(dto.AttributesJson) ? "{\"aliases\": []}" : dto.AttributesJson
        };

        var result = await _catalogService.CreateProductAsync(product, cancellationToken);
        if (result.IsFailure)
            return MapFailure<ProductDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/catalog/products/{mapped.Id}", ApiResponseDto<ProductDto>.Ok(mapped));
    }

    [HttpPut("products/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<ProductDto>>> UpdateProduct(
        Guid id,
        [FromBody] UpdateProductDto dto,
        CancellationToken cancellationToken)
    {
        var product = new Product
        {
            ProductCode = dto.ProductCode,
            Name = dto.Name,
            CategoryId = dto.CategoryId,
            BaseUnitId = dto.BaseUnitId,
            SecondaryUnitId = dto.SecondaryUnitId,
            PackSize = dto.PackSize,
            Barcode = dto.Barcode,
            DefaultPurchasePrice = dto.DefaultPurchasePrice,
            DefaultSalesPrice = dto.DefaultSalesPrice,
            MinimumStock = dto.MinimumStock,
            IsService = dto.IsService,
            IsActive = dto.IsActive,
            AttributesJson = string.IsNullOrWhiteSpace(dto.AttributesJson) ? "{\"aliases\": []}" : dto.AttributesJson
        };

        var result = await _catalogService.UpdateProductAsync(id, product, cancellationToken);
        if (result.IsFailure)
            return MapFailure<ProductDto>(result.Error!);

        return Ok(ApiResponseDto<ProductDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("products/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<ProductDto>>> SoftDeleteProduct(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.SoftDeleteProductAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<ProductDto>(result.Error!);

        return Ok(ApiResponseDto<ProductDto>.Ok(MapToDto(result.Value), "Product soft-deleted."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CatalogView)]
    [HttpGet("categories")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<CategoryDto>>>> GetCategories(CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetCategoriesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<CategoryDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<CategoryDto>>.Ok(mapped));
    }

    [HttpGet("categories/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<CategoryDto>>> GetCategoryById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetCategoryByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<CategoryDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<CategoryDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost("categories")]
    public async Task<ActionResult<ApiResponseDto<CategoryDto>>> CreateCategory(
        [FromBody] CreateCategoryDto dto,
        CancellationToken cancellationToken)
    {
        var category = new Category
        {
            Name = dto.Name,
            Description = dto.Description,
            IsActive = dto.IsActive
        };

        var result = await _catalogService.CreateCategoryAsync(category, cancellationToken);
        if (result.IsFailure)
            return MapFailure<CategoryDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/catalog/categories/{mapped.Id}", ApiResponseDto<CategoryDto>.Ok(mapped));
    }

    [HttpPut("categories/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<CategoryDto>>> UpdateCategory(
        Guid id,
        [FromBody] UpdateCategoryDto dto,
        CancellationToken cancellationToken)
    {
        var category = new Category
        {
            Name = dto.Name,
            Description = dto.Description,
            IsActive = dto.IsActive
        };

        var result = await _catalogService.UpdateCategoryAsync(id, category, cancellationToken);
        if (result.IsFailure)
            return MapFailure<CategoryDto>(result.Error!);

        return Ok(ApiResponseDto<CategoryDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("categories/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<CategoryDto>>> DeactivateCategory(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.DeactivateCategoryAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<CategoryDto>(result.Error!);

        return Ok(ApiResponseDto<CategoryDto>.Ok(MapToDto(result.Value), "Category deactivated."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CatalogView)]
    [HttpGet("uom")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>>> GetUnitsOfMeasure(CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetUnitsOfMeasureAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<UnitOfMeasureDto>>.Ok(mapped));
    }

    [HttpGet("uom/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UnitOfMeasureDto>>> GetUnitOfMeasureById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.GetUnitOfMeasureByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<UnitOfMeasureDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<UnitOfMeasureDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost("uom")]
    public async Task<ActionResult<ApiResponseDto<UnitOfMeasureDto>>> CreateUnitOfMeasure(
        [FromBody] CreateUnitOfMeasureDto dto,
        CancellationToken cancellationToken)
    {
        var unit = new UnitOfMeasure
        {
            UnitCode = dto.UnitCode,
            Name = dto.Name,
            AllowFractional = dto.AllowFractional,
            AliasesJson = string.IsNullOrWhiteSpace(dto.AliasesJson) ? "[]" : dto.AliasesJson,
            IsActive = dto.IsActive
        };

        var result = await _catalogService.CreateUnitOfMeasureAsync(unit, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UnitOfMeasureDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/catalog/uom/{mapped.Id}", ApiResponseDto<UnitOfMeasureDto>.Ok(mapped));
    }

    [HttpPut("uom/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UnitOfMeasureDto>>> UpdateUnitOfMeasure(
        Guid id,
        [FromBody] UpdateUnitOfMeasureDto dto,
        CancellationToken cancellationToken)
    {
        var unit = new UnitOfMeasure
        {
            UnitCode = dto.UnitCode,
            Name = dto.Name,
            AllowFractional = dto.AllowFractional,
            AliasesJson = string.IsNullOrWhiteSpace(dto.AliasesJson) ? "[]" : dto.AliasesJson,
            IsActive = dto.IsActive
        };

        var result = await _catalogService.UpdateUnitOfMeasureAsync(id, unit, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UnitOfMeasureDto>(result.Error!);

        return Ok(ApiResponseDto<UnitOfMeasureDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("uom/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UnitOfMeasureDto>>> DeactivateUnitOfMeasure(Guid id, CancellationToken cancellationToken)
    {
        var result = await _catalogService.DeactivateUnitOfMeasureAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UnitOfMeasureDto>(result.Error!);

        return Ok(ApiResponseDto<UnitOfMeasureDto>.Ok(MapToDto(result.Value), "Unit of measure deactivated."));
    }

    private ActionResult<ApiResponseDto<T>> MapFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));

        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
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
        SecondaryUnitId = product.SecondaryUnitId,
        PackSize = product.PackSize,
        Barcode = product.Barcode,
        DefaultSalesPrice = product.DefaultSalesPrice,
        DefaultPurchasePrice = product.DefaultPurchasePrice,
        MinimumStock = product.MinimumStock,
        IsService = product.IsService,
        IsActive = product.IsActive,
        AttributesJson = product.AttributesJson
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
        AllowFractional = unit.AllowFractional,
        AliasesJson = unit.AliasesJson,
        IsActive = unit.IsActive
    };
}
