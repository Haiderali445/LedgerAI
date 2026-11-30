namespace LedgerAI.Api.Data.Dtos.Users;

public class UserDto
{
    public Guid Id { get; set; }
    public Guid TenantId { get; set; }
    public string UserCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string Role { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public bool HasPassword { get; set; }
    public DateTimeOffset CreatedAt { get; set; }
}
