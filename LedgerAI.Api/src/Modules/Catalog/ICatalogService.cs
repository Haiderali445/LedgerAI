using LedgerAI.Api.Core.Common;

namespace LedgerAI.Api.Modules.Catalog;

public interface ICatalogService
{
    Task<Result<IReadOnlyList<Product>>> GetProductsAsync(CancellationToken cancellationToken = default);
    Task<Result<Product>> GetProductByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<Product>> CreateProductAsync(Product product, CancellationToken cancellationToken = default);
    Task<Result<Product>> UpdateProductAsync(Guid id, Product product, CancellationToken cancellationToken = default);
    Task<Result<Product>> SoftDeleteProductAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<Category>>> GetCategoriesAsync(CancellationToken cancellationToken = default);
    Task<Result<Category>> GetCategoryByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<Category>> CreateCategoryAsync(Category category, CancellationToken cancellationToken = default);
    Task<Result<Category>> UpdateCategoryAsync(Guid id, Category category, CancellationToken cancellationToken = default);
    Task<Result<Category>> DeactivateCategoryAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<UnitOfMeasure>>> GetUnitsOfMeasureAsync(CancellationToken cancellationToken = default);
    Task<Result<UnitOfMeasure>> GetUnitOfMeasureByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<UnitOfMeasure>> CreateUnitOfMeasureAsync(UnitOfMeasure unit, CancellationToken cancellationToken = default);
    Task<Result<UnitOfMeasure>> UpdateUnitOfMeasureAsync(Guid id, UnitOfMeasure unit, CancellationToken cancellationToken = default);
    Task<Result<UnitOfMeasure>> DeactivateUnitOfMeasureAsync(Guid id, CancellationToken cancellationToken = default);
}
