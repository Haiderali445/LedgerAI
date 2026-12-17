namespace LedgerAI.Api.Core.Interfaces;

public interface ITenantProvider
{
    Guid? GetCurrentTenantId();
    string? GetCurrentTenantCode();
    Guid? GetCurrentUserId();
    string? GetCurrentUserRole();
    string? GetCurrentUserCode();
    void SetTenant(Guid tenantId, string? tenantCode = null);
    void SetActor(Guid? userId, string? role = null, string? userCode = null);
}
