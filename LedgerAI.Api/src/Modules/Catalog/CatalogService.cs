using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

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

        try
        {
            product.TenantId = tenantId.Value;
            product.UpdatedAt = DateTimeOffset.UtcNow;

            await _context.Products.AddAsync(product, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(product);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating product {ProductCode} for tenant {TenantId}", product.ProductCode, tenantId);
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
}
