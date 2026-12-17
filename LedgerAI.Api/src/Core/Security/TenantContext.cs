using LedgerAI.Api.Core.Interfaces;

namespace LedgerAI.Api.Core.Security;

public class TenantContext : ITenantProvider
{
    private Guid? _tenantId;
    private string? _tenantCode;
    private Guid? _userId;
    private string? _userRole;
    private string? _userCode;

    public Guid? GetCurrentTenantId() => _tenantId;
    public string? GetCurrentTenantCode() => _tenantCode;
    public Guid? GetCurrentUserId() => _userId;
    public string? GetCurrentUserRole() => _userRole;
    public string? GetCurrentUserCode() => _userCode;

    public void SetTenant(Guid tenantId, string? tenantCode = null)
    {
        _tenantId = tenantId;
        _tenantCode = tenantCode;
    }

    public void SetActor(Guid? userId, string? role = null, string? userCode = null)
    {
        _userId = userId;
        _userRole = role;
        _userCode = userCode;
    }
}
