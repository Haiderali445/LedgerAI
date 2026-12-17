using LedgerAI.Api.Core.Common;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class TenantPermission : BaseEntity
{
    public string? Role { get; set; }
    public Guid? UserId { get; set; }
    public string PermissionKey { get; set; } = string.Empty;
    public bool IsGranted { get; set; } = true;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Navigation properties
    public User? User { get; set; }
}
