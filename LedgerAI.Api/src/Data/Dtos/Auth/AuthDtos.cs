namespace LedgerAI.Api.Data.Dtos.Auth;

public class LoginRequestDto
{
    public string Identifier { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public Guid? TenantId { get; set; }
    public string? TenantCode { get; set; }
}

public class ChangePasswordRequestDto
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public class AuthUserDto
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string TenantCode { get; set; } = string.Empty;
    public string BusinessName { get; set; } = string.Empty;
    public string UserCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsPlatformTenant { get; set; }
    public IReadOnlyDictionary<string, bool> AllowedFeatures { get; set; } = new Dictionary<string, bool>();
    public IReadOnlyList<string> Permissions { get; set; } = Array.Empty<string>();
}

public class LoginResponseDto
{
    public string AccessToken { get; set; } = string.Empty;
    public string TokenType { get; set; } = "Bearer";
    public int ExpiresInSeconds { get; set; }
    public DateTimeOffset ExpiresAtUtc { get; set; }
    public AuthUserDto User { get; set; } = new();
}
