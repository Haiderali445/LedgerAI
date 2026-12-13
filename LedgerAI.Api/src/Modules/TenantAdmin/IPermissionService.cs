using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Company;

namespace LedgerAI.Api.Modules.TenantAdmin;

public interface IPermissionService
{
    Task<IReadOnlyList<string>> GetEffectivePermissionsAsync(
        Guid tenantId,
        Guid userId,
        string role,
        CancellationToken cancellationToken = default);

    Task<bool> HasPermissionAsync(
        Guid tenantId,
        Guid userId,
        string role,
        string permissionKey,
        CancellationToken cancellationToken = default);

    Task<Result<PermissionMatrixDto>> GetCompanyPermissionMatrixAsync(CancellationToken cancellationToken = default);

    Task<Result<RolePermissionsDto>> UpdateRolePermissionsAsync(
        string role,
        IReadOnlyList<PermissionGrantDto> grants,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);

    Task<Result<UserPermissionsDto>> GetUserPermissionsAsync(
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<Result<UserPermissionsDto>> UpdateUserPermissionsAsync(
        Guid userId,
        IReadOnlyList<PermissionGrantDto> grants,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);
}
