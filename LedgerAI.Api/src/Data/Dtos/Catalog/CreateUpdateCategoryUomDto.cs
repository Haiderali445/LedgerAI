namespace LedgerAI.Api.Data.Dtos.Catalog;

public class CreateCategoryDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateCategoryDto
{
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;
}

public class CreateUnitOfMeasureDto
{
    public string UnitCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool AllowFractional { get; set; } = false;
    public string? AliasesJson { get; set; }
    public bool IsActive { get; set; } = true;
}

public class UpdateUnitOfMeasureDto
{
    public string UnitCode { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool AllowFractional { get; set; } = false;
    public string? AliasesJson { get; set; }
    public bool IsActive { get; set; } = true;
}
