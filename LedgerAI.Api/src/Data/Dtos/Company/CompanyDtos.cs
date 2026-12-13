using LedgerAI.Api.Data.Dtos.Auth;

namespace LedgerAI.Api.Data.Dtos.Company;

public class CompanyProfileDto
{
    public Guid Id { get; set; }
    public string TenantCode { get; set; } = string.Empty;
    public string BusinessName { get; set; } = string.Empty;
    public string? DomainSlug { get; set; }
    public string? WhatsAppPhoneNumberId { get; set; }
    public string? NtnNo { get; set; }
    public string? StrnNo { get; set; }
    public string CurrencyCode { get; set; } = "PKR";
    public bool IsActive { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}

public class UpdateCompanyProfileDto
{
    public string BusinessName { get; set; } = string.Empty;
    public string? DomainSlug { get; set; }
    public string? WhatsAppPhoneNumberId { get; set; }
    public string? NtnNo { get; set; }
    public string? StrnNo { get; set; }
    public string CurrencyCode { get; set; } = "PKR";
}

public class PermissionGrantDto
{
    public string PermissionKey { get; set; } = string.Empty;
    public bool IsGranted { get; set; } = true;
}

public class UpdatePermissionsDto
{
    public List<PermissionGrantDto> Permissions { get; set; } = new();
}

public class RolePermissionsDto
{
    public string Role { get; set; } = string.Empty;
    public IReadOnlyList<string> EffectivePermissions { get; set; } = Array.Empty<string>();
    public IReadOnlyList<PermissionGrantDto> CustomGrants { get; set; } = Array.Empty<PermissionGrantDto>();
}

public class UserPermissionsDto
{
    public Guid UserId { get; set; }
    public string UserCode { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public IReadOnlyList<string> EffectivePermissions { get; set; } = Array.Empty<string>();
    public IReadOnlyList<PermissionGrantDto> Overrides { get; set; } = Array.Empty<PermissionGrantDto>();
}

public class PermissionMatrixDto
{
    public IReadOnlyList<string> AvailablePermissions { get; set; } = Array.Empty<string>();
    public IReadOnlyList<RolePermissionsDto> Roles { get; set; } = Array.Empty<RolePermissionsDto>();
}

public class RegisterCompanyRequestDto
{
    public string TenantCode { get; set; } = string.Empty;
    public string BusinessName { get; set; } = string.Empty;
    public string? DomainSlug { get; set; }
    public string? WhatsAppPhoneNumberId { get; set; }
    public string? NtnNo { get; set; }
    public string? StrnNo { get; set; }
    public string CurrencyCode { get; set; } = "PKR";
    public string OwnerUserCode { get; set; } = "OWNER-001";
    public string OwnerFullName { get; set; } = string.Empty;
    public string OwnerEmail { get; set; } = string.Empty;
    public string OwnerPassword { get; set; } = string.Empty;
}

public class RegisterCompanyResponseDto
{
    public CompanyProfileDto Company { get; set; } = new();
    public AuthUserDto Owner { get; set; } = new();
    public string AccessToken { get; set; } = string.Empty;
    public string TokenType { get; set; } = "Bearer";
    public int ExpiresInSeconds { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
}
