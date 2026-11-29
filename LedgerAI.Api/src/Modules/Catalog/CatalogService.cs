using System.Text.Json;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LedgerAI.Api.Modules.Catalog;

public class CatalogService : ICatalogService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<CatalogService> _logger;

    public CatalogService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<CatalogService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyList<Product>>> GetProductsAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Product>>("Tenant context is not set.");

        try
        {
            var products = await _context.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .Include(p => p.BaseUnit)
                .Where(p => p.TenantId == tenantId.Value && !p.IsDeleted && p.IsActive)
                .OrderBy(p => p.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Product>>(products);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving products for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Product>>(ex.Message);
        }
    }

    public async Task<Result<Product>> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Product>("Tenant context is not set.");

        try
        {
            var product = await _context.Products
                .AsNoTracking()
                .Include(p => p.Category)
                .Include(p => p.BaseUnit)
                .Include(p => p.SecondaryUnit)
                .FirstOrDefaultAsync(p => p.TenantId == tenantId.Value && p.Id == id && !p.IsDeleted, cancellationToken);

            return product is null
                ? Result.Failure<Product>("Product not found.")
                : Result.Success(product);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving product {ProductId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Product>(ex.Message);
        }
    }

    public async Task<Result<Product>> CreateProductAsync(Product product, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Product>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(product.ProductCode) || string.IsNullOrWhiteSpace(product.Name))
            return Result.Failure<Product>("ProductCode and Name are required.");

        if (!IsValidJson(product.AttributesJson))
            return Result.Failure<Product>("AttributesJson must be valid JSON.");

        var normalizedCode = product.ProductCode.Trim();

        try
        {
            var duplicate = await _context.Products
                .AsNoTracking()
                .AnyAsync(p => p.TenantId == tenantId.Value && p.ProductCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Product>($"Product code '{normalizedCode}' already exists for this tenant.");

            var refError = await ValidateProductReferencesAsync(tenantId.Value, product.CategoryId, product.BaseUnitId, product.SecondaryUnitId, cancellationToken);
            if (refError is not null)
                return Result.Failure<Product>(refError);

            product.TenantId = tenantId.Value;
            product.ProductCode = normalizedCode;
            product.Name = product.Name.Trim();
            product.IsDeleted = false;
            product.UpdatedAt = DateTimeOffset.UtcNow;

            await _context.Products.AddAsync(product, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(product);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating product {ProductCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Product>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating product {ProductCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Product>(ex.Message);
        }
    }

    public async Task<Result<Product>> UpdateProductAsync(Guid id, Product product, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Product>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(product.ProductCode) || string.IsNullOrWhiteSpace(product.Name))
            return Result.Failure<Product>("ProductCode and Name are required.");

        if (!IsValidJson(product.AttributesJson))
            return Result.Failure<Product>("AttributesJson must be valid JSON.");

        var normalizedCode = product.ProductCode.Trim();

        try
        {
            var existing = await _context.Products
                .FirstOrDefaultAsync(p => p.TenantId == tenantId.Value && p.Id == id && !p.IsDeleted, cancellationToken);

            if (existing is null)
                return Result.Failure<Product>("Product not found.");

            var duplicate = await _context.Products
                .AsNoTracking()
                .AnyAsync(p => p.TenantId == tenantId.Value && p.Id != id && p.ProductCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Product>($"Product code '{normalizedCode}' already exists for this tenant.");

            var refError = await ValidateProductReferencesAsync(tenantId.Value, product.CategoryId, product.BaseUnitId, product.SecondaryUnitId, cancellationToken);
            if (refError is not null)
                return Result.Failure<Product>(refError);

            existing.ProductCode = normalizedCode;
            existing.Name = product.Name.Trim();
            existing.CategoryId = product.CategoryId;
            existing.BaseUnitId = product.BaseUnitId;
            existing.SecondaryUnitId = product.SecondaryUnitId;
            existing.PackSize = product.PackSize;
            existing.Barcode = product.Barcode;
            existing.DefaultPurchasePrice = product.DefaultPurchasePrice;
            existing.DefaultSalesPrice = product.DefaultSalesPrice;
            existing.MinimumStock = product.MinimumStock;
            existing.IsService = product.IsService;
            existing.IsActive = product.IsActive;
            existing.AttributesJson = product.AttributesJson;
            existing.UpdatedAt = DateTimeOffset.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating product {ProductId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Product>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating product {ProductId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Product>(ex.Message);
        }
    }

    public async Task<Result<Product>> SoftDeleteProductAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Product>("Tenant context is not set.");

        try
        {
            var existing = await _context.Products
                .FirstOrDefaultAsync(p => p.TenantId == tenantId.Value && p.Id == id && !p.IsDeleted, cancellationToken);

            if (existing is null)
                return Result.Failure<Product>("Product not found.");

            existing.IsDeleted = true;
            existing.IsActive = false;
            existing.UpdatedAt = DateTimeOffset.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error soft-deleting product {ProductId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Product>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<Category>>> GetCategoriesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Category>>("Tenant context is not set.");

        try
        {
            var categories = await _context.Categories
                .AsNoTracking()
                .Where(c => c.TenantId == tenantId.Value && c.IsActive)
                .OrderBy(c => c.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Category>>(categories);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving categories for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Category>>(ex.Message);
        }
    }

    public async Task<Result<Category>> GetCategoryByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Category>("Tenant context is not set.");

        try
        {
            var category = await _context.Categories
                .AsNoTracking()
                .FirstOrDefaultAsync(c => c.TenantId == tenantId.Value && c.Id == id, cancellationToken);

            return category is null
                ? Result.Failure<Category>("Category not found.")
                : Result.Success(category);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving category {CategoryId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Category>(ex.Message);
        }
    }

    public async Task<Result<Category>> CreateCategoryAsync(Category category, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Category>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(category.Name))
            return Result.Failure<Category>("Category Name is required.");

        var normalizedName = category.Name.Trim();

        try
        {
            var duplicate = await _context.Categories
                .AsNoTracking()
                .AnyAsync(c => c.TenantId == tenantId.Value && c.Name.ToLower() == normalizedName.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Category>($"Category '{normalizedName}' already exists for this tenant.");

            category.TenantId = tenantId.Value;
            category.Name = normalizedName;

            await _context.Categories.AddAsync(category, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(category);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating category {Name} for tenant {TenantId}", normalizedName, tenantId);
            return Result.Failure<Category>(ex.Message);
        }
    }

    public async Task<Result<Category>> UpdateCategoryAsync(Guid id, Category category, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Category>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(category.Name))
            return Result.Failure<Category>("Category Name is required.");

        var normalizedName = category.Name.Trim();

        try
        {
            var existing = await _context.Categories
                .FirstOrDefaultAsync(c => c.TenantId == tenantId.Value && c.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<Category>("Category not found.");

            var duplicate = await _context.Categories
                .AsNoTracking()
                .AnyAsync(c => c.TenantId == tenantId.Value && c.Id != id && c.Name.ToLower() == normalizedName.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Category>($"Category '{normalizedName}' already exists for this tenant.");

            existing.Name = normalizedName;
            existing.Description = category.Description;
            existing.IsActive = category.IsActive;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating category {CategoryId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Category>(ex.Message);
        }
    }

    public async Task<Result<Category>> DeactivateCategoryAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Category>("Tenant context is not set.");

        try
        {
            var existing = await _context.Categories
                .FirstOrDefaultAsync(c => c.TenantId == tenantId.Value && c.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<Category>("Category not found.");

            existing.IsActive = false;
            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deactivating category {CategoryId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Category>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<UnitOfMeasure>>> GetUnitsOfMeasureAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<UnitOfMeasure>>("Tenant context is not set.");

        try
        {
            var units = await _context.UnitsOfMeasure
                .AsNoTracking()
                .Where(u => u.TenantId == tenantId.Value && u.IsActive)
                .OrderBy(u => u.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<UnitOfMeasure>>(units);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving units of measure for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<UnitOfMeasure>>(ex.Message);
        }
    }

    public async Task<Result<UnitOfMeasure>> GetUnitOfMeasureByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UnitOfMeasure>("Tenant context is not set.");

        try
        {
            var unit = await _context.UnitsOfMeasure
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            return unit is null
                ? Result.Failure<UnitOfMeasure>("Unit of measure not found.")
                : Result.Success(unit);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving unit of measure {UnitId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<UnitOfMeasure>(ex.Message);
        }
    }

    public async Task<Result<UnitOfMeasure>> CreateUnitOfMeasureAsync(UnitOfMeasure unit, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UnitOfMeasure>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(unit.UnitCode) || string.IsNullOrWhiteSpace(unit.Name))
            return Result.Failure<UnitOfMeasure>("UnitCode and Name are required.");

        if (!IsValidJsonArray(unit.AliasesJson))
            return Result.Failure<UnitOfMeasure>("AliasesJson must be a valid JSON array.");

        var normalizedCode = unit.UnitCode.Trim();

        try
        {
            var duplicate = await _context.UnitsOfMeasure
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.UnitCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<UnitOfMeasure>($"Unit code '{normalizedCode}' already exists for this tenant.");

            unit.TenantId = tenantId.Value;
            unit.UnitCode = normalizedCode;
            unit.Name = unit.Name.Trim();

            await _context.UnitsOfMeasure.AddAsync(unit, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(unit);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating unit of measure {UnitCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<UnitOfMeasure>(ex.Message);
        }
    }

    public async Task<Result<UnitOfMeasure>> UpdateUnitOfMeasureAsync(Guid id, UnitOfMeasure unit, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UnitOfMeasure>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(unit.UnitCode) || string.IsNullOrWhiteSpace(unit.Name))
            return Result.Failure<UnitOfMeasure>("UnitCode and Name are required.");

        if (!IsValidJsonArray(unit.AliasesJson))
            return Result.Failure<UnitOfMeasure>("AliasesJson must be a valid JSON array.");

        var normalizedCode = unit.UnitCode.Trim();

        try
        {
            var existing = await _context.UnitsOfMeasure
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<UnitOfMeasure>("Unit of measure not found.");

            var duplicate = await _context.UnitsOfMeasure
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.Id != id && u.UnitCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<UnitOfMeasure>($"Unit code '{normalizedCode}' already exists for this tenant.");

            existing.UnitCode = normalizedCode;
            existing.Name = unit.Name.Trim();
            existing.AllowFractional = unit.AllowFractional;
            existing.AliasesJson = unit.AliasesJson;
            existing.IsActive = unit.IsActive;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating unit of measure {UnitId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<UnitOfMeasure>(ex.Message);
        }
    }

    public async Task<Result<UnitOfMeasure>> DeactivateUnitOfMeasureAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UnitOfMeasure>("Tenant context is not set.");

        try
        {
            var existing = await _context.UnitsOfMeasure
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            if (existing is null)
                return Result.Failure<UnitOfMeasure>("Unit of measure not found.");

            existing.IsActive = false;
            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deactivating unit of measure {UnitId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<UnitOfMeasure>(ex.Message);
        }
    }

    private async Task<string?> ValidateProductReferencesAsync(
        Guid tenantId,
        Guid? categoryId,
        Guid baseUnitId,
        Guid? secondaryUnitId,
        CancellationToken cancellationToken)
    {
        if (categoryId.HasValue)
        {
            var categoryExists = await _context.Categories
                .AsNoTracking()
                .AnyAsync(c => c.TenantId == tenantId && c.Id == categoryId.Value, cancellationToken);
            if (!categoryExists)
                return "Referenced category does not exist for this tenant.";
        }

        var baseUnitExists = await _context.UnitsOfMeasure
            .AsNoTracking()
            .AnyAsync(u => u.TenantId == tenantId && u.Id == baseUnitId, cancellationToken);
        if (!baseUnitExists)
            return "Referenced base unit of measure does not exist for this tenant.";

        if (secondaryUnitId.HasValue)
        {
            var secondaryUnitExists = await _context.UnitsOfMeasure
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId && u.Id == secondaryUnitId.Value, cancellationToken);
            if (!secondaryUnitExists)
                return "Referenced secondary unit of measure does not exist for this tenant.";
        }

        return null;
    }

    private static bool IsValidJson(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return false;

        try
        {
            using var _ = JsonDocument.Parse(json);
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static bool IsValidJsonArray(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return false;

        try
        {
            using var doc = JsonDocument.Parse(json);
            return doc.RootElement.ValueKind == JsonValueKind.Array;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static string MapDbConstraintError(DbUpdateException ex)
    {
        if (ex.InnerException is PostgresException pg)
        {
            return pg.SqlState switch
            {
                "23505" => "A record with the same unique code already exists for this tenant.",
                "23503" => "Referenced entity does not exist or cannot be removed due to existing references.",
                "23514" => "Input violates a database check constraint.",
                _ => pg.MessageText
            };
        }

        return ex.Message;
    }
}
