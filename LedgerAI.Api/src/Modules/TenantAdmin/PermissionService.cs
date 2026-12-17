using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class PermissionService : IPermissionService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<PermissionService> _logger;

    public PermissionService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<PermissionService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public async Task<IReadOnlyList<string>> GetEffectivePermissionsAsync(
        Guid tenantId,
        Guid userId,
        string role,
        CancellationToken cancellationToken = default)
    {
        var effective = new HashSet<string>(AppPermissions.GetDefaultPermissionsForRole(role), StringComparer.OrdinalIgnoreCase);

        var roleOverrides = await _context.TenantPermissions
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.UserId == null && p.Role == role)
            .ToListAsync(cancellationToken);

        foreach (var entry in roleOverrides)
        {
            if (entry.IsGranted)
                effective.Add(entry.PermissionKey);
            else
                effective.Remove(entry.PermissionKey);
        }

        var userOverrides = await _context.TenantPermissions
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId && p.UserId == userId)
            .ToListAsync(cancellationToken);

        foreach (var entry in userOverrides)
        {
            if (entry.IsGranted)
                effective.Add(entry.PermissionKey);
            else
                effective.Remove(entry.PermissionKey);
        }

        return effective.OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList();
    }

    public async Task<bool> HasPermissionAsync(
        Guid tenantId,
        Guid userId,
        string role,
        string permissionKey,
        CancellationToken cancellationToken = default)
    {
        var effective = await GetEffectivePermissionsAsync(tenantId, userId, role, cancellationToken);
        return effective.Contains(permissionKey, StringComparer.OrdinalIgnoreCase);
    }

    public async Task<Result<PermissionMatrixDto>> GetCompanyPermissionMatrixAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<PermissionMatrixDto>("Tenant context is not set.");

        var roleEntries = await _context.TenantPermissions
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId.Value && p.UserId == null && p.Role != null)
            .ToListAsync(cancellationToken);

        var roles = new List<RolePermissionsDto>();
        foreach (var role in AppRoles.All)
        {
            var custom = roleEntries.Where(r => string.Equals(r.Role, role, StringComparison.OrdinalIgnoreCase)).ToList();
            var effective = new HashSet<string>(AppPermissions.GetDefaultPermissionsForRole(role), StringComparer.OrdinalIgnoreCase);

            foreach (var entry in custom)
            {
                if (entry.IsGranted)
                    effective.Add(entry.PermissionKey);
                else
                    effective.Remove(entry.PermissionKey);
            }

            roles.Add(new RolePermissionsDto
            {
                Role = role,
                EffectivePermissions = effective.OrderBy(p => p, StringComparer.OrdinalIgnoreCase).ToList(),
                CustomGrants = custom.Select(c => new PermissionGrantDto
                {
                    PermissionKey = c.PermissionKey,
                    IsGranted = c.IsGranted
                }).ToList()
            });
        }

        return Result.Success(new PermissionMatrixDto
        {
            AvailablePermissions = AppPermissions.All,
            Roles = roles
        });
    }

    public async Task<Result<RolePermissionsDto>> UpdateRolePermissionsAsync(
        string role,
        IReadOnlyList<PermissionGrantDto> grants,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<RolePermissionsDto>("Tenant context is not set.");

        var canonicalRole = AppRoles.All.FirstOrDefault(r => string.Equals(r, role?.Trim(), StringComparison.OrdinalIgnoreCase));
        if (canonicalRole is null)
            return Result.Failure<RolePermissionsDto>($"Invalid role '{role}'.");

        var validationError = ValidateGrantKeys(grants);
        if (validationError is not null)
            return Result.Failure<RolePermissionsDto>(validationError);

        try
        {
            var existing = await _context.TenantPermissions
                .Where(p => p.TenantId == tenantId.Value && p.UserId == null && p.Role == canonicalRole)
                .ToListAsync(cancellationToken);

            _context.TenantPermissions.RemoveRange(existing);

            var newRows = grants
                .GroupBy(g => g.PermissionKey.Trim(), StringComparer.OrdinalIgnoreCase)
                .Select(g => new TenantPermission
                {
                    TenantId = tenantId.Value,
                    Role = canonicalRole,
                    UserId = null,
                    PermissionKey = g.Last().PermissionKey.Trim().ToLowerInvariant(),
                    IsGranted = g.Last().IsGranted,
                    UpdatedAt = DateTimeOffset.UtcNow
                })
                .ToList();

            await _context.TenantPermissions.AddRangeAsync(newRows, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "ROLE_PERMISSIONS_UPDATED",
                "TenantPermission",
                null,
                newValues: new { Role = canonicalRole, Grants = newRows.Select(r => new { r.PermissionKey, r.IsGranted }) },
                userId: actorUserId,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);

            var matrix = await GetCompanyPermissionMatrixAsync(cancellationToken);
            var updatedRole = matrix.Value.Roles.First(r => r.Role == canonicalRole);
            return Result.Success(updatedRole);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating role permissions for {Role} in tenant {TenantId}", canonicalRole, tenantId);
            return Result.Failure<RolePermissionsDto>(ex.Message);
        }
    }

    public async Task<Result<UserPermissionsDto>> GetUserPermissionsAsync(
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UserPermissionsDto>("Tenant context is not set.");

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == userId, cancellationToken);

        if (user is null)
            return Result.Failure<UserPermissionsDto>("User not found.");

        var overrides = await _context.TenantPermissions
            .AsNoTracking()
            .Where(p => p.TenantId == tenantId.Value && p.UserId == user.Id)
            .Select(p => new PermissionGrantDto
            {
                PermissionKey = p.PermissionKey,
                IsGranted = p.IsGranted
            })
            .ToListAsync(cancellationToken);

        var effective = await GetEffectivePermissionsAsync(tenantId.Value, user.Id, user.Role, cancellationToken);

        return Result.Success(new UserPermissionsDto
        {
            UserId = user.Id,
            UserCode = user.UserCode,
            Role = user.Role,
            EffectivePermissions = effective,
            Overrides = overrides
        });
    }

    public async Task<Result<UserPermissionsDto>> UpdateUserPermissionsAsync(
        Guid userId,
        IReadOnlyList<PermissionGrantDto> grants,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<UserPermissionsDto>("Tenant context is not set.");

        var validationError = ValidateGrantKeys(grants);
        if (validationError is not null)
            return Result.Failure<UserPermissionsDto>(validationError);

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == userId, cancellationToken);

        if (user is null)
            return Result.Failure<UserPermissionsDto>("User not found.");

        try
        {
            var existing = await _context.TenantPermissions
                .Where(p => p.TenantId == tenantId.Value && p.UserId == user.Id)
                .ToListAsync(cancellationToken);

            _context.TenantPermissions.RemoveRange(existing);

            var newRows = grants
                .GroupBy(g => g.PermissionKey.Trim(), StringComparer.OrdinalIgnoreCase)
                .Select(g => new TenantPermission
                {
                    TenantId = tenantId.Value,
                    Role = null,
                    UserId = user.Id,
                    PermissionKey = g.Last().PermissionKey.Trim().ToLowerInvariant(),
                    IsGranted = g.Last().IsGranted,
                    UpdatedAt = DateTimeOffset.UtcNow
                })
                .ToList();

            await _context.TenantPermissions.AddRangeAsync(newRows, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "USER_PERMISSIONS_UPDATED",
                "User",
                user.Id,
                newValues: new { user.UserCode, Overrides = newRows.Select(r => new { r.PermissionKey, r.IsGranted }) },
                userId: actorUserId,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            return await GetUserPermissionsAsync(user.Id, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating permissions for user {UserId} in tenant {TenantId}", userId, tenantId);
            return Result.Failure<UserPermissionsDto>(ex.Message);
        }
    }

    private static string? ValidateGrantKeys(IReadOnlyList<PermissionGrantDto> grants)
    {
        foreach (var grant in grants)
        {
            if (string.IsNullOrWhiteSpace(grant.PermissionKey))
                return "PermissionKey cannot be empty.";

            if (!AppPermissions.All.Contains(grant.PermissionKey.Trim(), StringComparer.OrdinalIgnoreCase))
                return $"Unknown permission key '{grant.PermissionKey}'.";
        }

        return null;
    }
}
