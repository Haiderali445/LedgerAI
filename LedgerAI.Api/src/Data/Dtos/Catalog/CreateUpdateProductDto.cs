namespace LedgerAI.Api.Data.Dtos.Catalog;

public class CreateProductDto
{
    public string ProductCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public Guid? CategoryId { get; set; }
    public Guid BaseUnitId { get; set; }
    public Guid? SecondaryUnitId { get; set; }
    public decimal PackSize { get; set; } = 1m;
    public string? Barcode { get; set; }
    public decimal DefaultPurchasePrice { get; set; }
    public decimal DefaultSalesPrice { get; set; }
    public decimal MinimumStock { get; set; }
    public bool IsService { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public string? AttributesJson { get; set; }
}

public class UpdateProductDto
{
    public string ProductCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public Guid? CategoryId { get; set; }
    public Guid BaseUnitId { get; set; }
    public Guid? SecondaryUnitId { get; set; }
    public decimal PackSize { get; set; } = 1m;
    public string? Barcode { get; set; }
    public decimal DefaultPurchasePrice { get; set; }
    public decimal DefaultSalesPrice { get; set; }
    public decimal MinimumStock { get; set; }
    public bool IsService { get; set; } = false;
    public bool IsActive { get; set; } = true;
    public string? AttributesJson { get; set; }
}
