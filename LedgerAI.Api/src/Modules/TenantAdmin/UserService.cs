using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Users;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class UserService : IUserService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<UserService> _logger;
    private readonly IAuditLogWriter _auditLogWriter;

    public UserService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<UserService> logger,
        IAuditLogWriter auditLogWriter)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
        _auditLogWriter = auditLogWriter;
    }

    public async Task<Result<IReadOnlyList<User>>> GetUsersAsync(
        string? role = null,
        bool? isActive = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<User>>("Tenant context is not set.");

        try
        {
            var query = _context.Users
                .AsNoTracking()
                .Where(u => u.TenantId == tenantId.Value);

            if (!string.IsNullOrWhiteSpace(role))
            {
                var canonicalRole = ResolveCanonicalRole(role);
                if (canonicalRole is null)
                    return Result.Failure<IReadOnlyList<User>>(
                        $"Invalid role '{role}'. Allowed roles: {string.Join(", ", AppRoles.All)}.");

                query = query.Where(u => u.Role == canonicalRole);
            }

            if (isActive.HasValue)
                query = query.Where(u => u.IsActive == isActive.Value);

            var users = await query
                .OrderBy(u => u.FullName)
                .ThenBy(u => u.UserCode)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<User>>(users);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving users for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<User>>(ex.Message);
        }
    }

    public async Task<Result<User>> GetUserByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");

        try
        {
            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            return user is null
                ? Result.Failure<User>("User not found.")
                : Result.Success(user);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving user {UserId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<User>(ex.Message);
        }
    }

    public async Task<Result<User>> CreateUserAsync(CreateUserDto dto, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");

        var validationError = ValidateUserInput(dto.UserCode, dto.FullName, dto.Email, dto.Role, out var canonicalRole);
        if (validationError is not null)
            return Result.Failure<User>(validationError);
        if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            var passwordError = PasswordSecurity.ValidateNewPassword(dto.Password);
            if (passwordError is not null)
                return Result.Failure<User>(passwordError);
        }

        var normalizedCode = dto.UserCode.Trim();
        var normalizedEmail = dto.Email.Trim();

        try
        {
            var tenantExists = await _context.Tenants
                .AsNoTracking()
                .AnyAsync(t => t.Id == tenantId.Value && t.IsActive, cancellationToken);

            if (!tenantExists)
                return Result.Failure<User>("Active tenant not found.");

            var duplicateCode = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.UserCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicateCode)
                return Result.Failure<User>($"User code '{normalizedCode}' already exists for this tenant.");

            var duplicateEmail = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.Email.ToLower() == normalizedEmail.ToLower(), cancellationToken);

            if (duplicateEmail)
                return Result.Failure<User>($"Email '{normalizedEmail}' already exists for this tenant.");

            var user = new User
            {
                TenantId = tenantId.Value,
                UserCode = normalizedCode,
                FullName = dto.FullName.Trim(),
                Email = normalizedEmail,
                PasswordHash = string.IsNullOrWhiteSpace(dto.Password) ? null : PasswordSecurity.Hash(dto.Password),
                Role = canonicalRole,
                IsActive = dto.IsActive,
                CreatedAt = DateTimeOffset.UtcNow
            };

            await _context.Users.AddAsync(user, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(user);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating user {UserCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<User>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating user {UserCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<User>(ex.Message);
        }
    }

    public async Task<Result<User>> UpdateUserAsync(
        Guid id,
        UpdateUserDto dto,
        Guid? actorId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");

        var validationError = ValidateUserInput(dto.UserCode, dto.FullName, dto.Email, dto.Role, out var canonicalRole);
        if (validationError is not null)
            return Result.Failure<User>(validationError);
        if (!string.IsNullOrWhiteSpace(dto.Password))
        {
            if (!actorId.HasValue || actorId.Value == Guid.Empty)
                return Result.Failure<User>("Authenticated actor context is invalid.");
            if (actorId == id)
                return Result.Failure<User>("Use self-service password change to update your own password.");

            var passwordError = PasswordSecurity.ValidateNewPassword(dto.Password);
            if (passwordError is not null)
                return Result.Failure<User>(passwordError);
        }

        var normalizedCode = dto.UserCode.Trim();
        var normalizedEmail = dto.Email.Trim();

        try
        {
            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            if (user is null)
                return Result.Failure<User>("User not found.");

            if (await IsPlatformOwnerAccountAsync(user, cancellationToken) && actorId != id &&
                (!dto.IsActive || !string.Equals(canonicalRole, AppRoles.Owner, StringComparison.OrdinalIgnoreCase)))
            {
                return Result.Failure<User>("Only the platform Owner can deactivate or change the role of this account.");
            }

            var duplicateCode = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.Id != id && u.UserCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicateCode)
                return Result.Failure<User>($"User code '{normalizedCode}' already exists for this tenant.");

            var duplicateEmail = await _context.Users
                .AsNoTracking()
                .AnyAsync(u => u.TenantId == tenantId.Value && u.Id != id && u.Email.ToLower() == normalizedEmail.ToLower(), cancellationToken);

            if (duplicateEmail)
                return Result.Failure<User>($"Email '{normalizedEmail}' already exists for this tenant.");

            user.UserCode = normalizedCode;
            user.FullName = dto.FullName.Trim();
            user.Email = normalizedEmail;
            user.Role = canonicalRole;
            user.IsActive = dto.IsActive;

            if (!string.IsNullOrWhiteSpace(dto.Password))
            {
                var hadPassword = !string.IsNullOrWhiteSpace(user.PasswordHash);
                user.PasswordHash = PasswordSecurity.Hash(dto.Password);
                await WritePasswordAuditAsync(tenantId.Value, user, actorId, hadPassword, cancellationToken);
            }

            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(user);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating user {UserId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<User>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating user {UserId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<User>(ex.Message);
        }
    }

    public async Task<Result<User>> SetUserPasswordAsync(
        Guid id,
        string newPassword,
        Guid? actorId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");
        if (!actorId.HasValue || actorId.Value == Guid.Empty)
            return Result.Failure<User>("Authenticated actor context is invalid.");
        if (actorId.Value == id)
            return Result.Failure<User>("Use self-service password change to update your own password.");

        var validationError = PasswordSecurity.ValidateNewPassword(newPassword);
        if (validationError is not null)
            return Result.Failure<User>(validationError);

        var user = await _context.Users.FirstOrDefaultAsync(
            candidate => candidate.TenantId == tenantId.Value && candidate.Id == id,
            cancellationToken);
        if (user is null)
            return Result.Failure<User>("User not found.");

        var hadPassword = !string.IsNullOrWhiteSpace(user.PasswordHash);
        user.PasswordHash = PasswordSecurity.Hash(newPassword);
        await WritePasswordAuditAsync(tenantId.Value, user, actorId, hadPassword, cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(user);
    }

    public async Task<Result<User>> DeactivateUserAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");

        try
        {
            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            if (user is null)
                return Result.Failure<User>("User not found.");

            if (await IsPlatformOwnerAccountAsync(user, cancellationToken) && _tenantProvider.GetCurrentUserId() != user.Id)
                return Result.Failure<User>("Only the platform Owner can deactivate this account.");

            user.IsActive = false;
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(user);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation deactivating user {UserId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<User>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error deactivating user {UserId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<User>(ex.Message);
        }
    }

    public Task<Result<IReadOnlyList<User>>> GetPlatformCompanyUsersAsync(
        Guid companyId,
        CancellationToken cancellationToken = default) =>
        WithPlatformCompanyTenantAsync(
            companyId,
            () => GetUsersAsync(cancellationToken: cancellationToken),
            cancellationToken);

    public Task<Result<User>> GetPlatformCompanyUserAsync(
        Guid companyId,
        Guid userId,
        CancellationToken cancellationToken = default) =>
        WithPlatformCompanyTenantAsync(
            companyId,
            () => GetUserByIdAsync(userId, cancellationToken),
            cancellationToken);

    public Task<Result<User>> CreatePlatformCompanyUserAsync(
        Guid companyId,
        CreateUserDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Password))
            return Task.FromResult(Result.Failure<User>("A password is required when provisioning a company user."));

        return WithPlatformCompanyTenantAsync(
            companyId,
            () => CreateUserAsync(dto, cancellationToken),
            cancellationToken);
    }

    public Task<Result<User>> ResetPlatformCompanyUserPasswordAsync(
        Guid companyId,
        Guid userId,
        string newPassword,
        Guid? actorId,
        CancellationToken cancellationToken = default) =>
        WithPlatformCompanyTenantAsync(
            companyId,
            () => SetUserPasswordAsync(userId, newPassword, actorId, cancellationToken),
            cancellationToken);

    private async Task<Result<T>> WithPlatformCompanyTenantAsync<T>(
        Guid companyId,
        Func<Task<Result<T>>> operation,
        CancellationToken cancellationToken)
    {
        var platformTenantId = _tenantProvider.GetCurrentTenantId();
        var platformTenantCode = _tenantProvider.GetCurrentTenantCode();
        if (!platformTenantId.HasValue ||
            !string.Equals(_tenantProvider.GetCurrentUserRole(), AppRoles.Owner, StringComparison.OrdinalIgnoreCase) ||
            !await _context.Tenants.AnyAsync(
                tenant => tenant.Id == platformTenantId.Value && tenant.IsPlatformTenant,
                cancellationToken))
        {
            return Result.Failure<T>("Only the Platform Master Owner can manage company accounts.");
        }

        var company = await _context.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(
                tenant => tenant.Id == companyId && !tenant.IsPlatformTenant,
                cancellationToken);
        if (company is null)
            return Result.Failure<T>("Company not found.");

        await _context.Database.CloseConnectionAsync();
        _tenantProvider.SetTenant(company.Id, company.TenantCode);
        try
        {
            return await operation();
        }
        finally
        {
            try
            {
                await _context.Database.CloseConnectionAsync();
            }
            finally
            {
                _tenantProvider.SetTenant(platformTenantId.Value, platformTenantCode);
            }
        }
    }

    private static string? ValidateUserInput(
        string userCode,
        string fullName,
        string email,
        string role,
        out string canonicalRole)
    {
        canonicalRole = string.Empty;

        if (string.IsNullOrWhiteSpace(userCode))
            return "UserCode is required.";

        if (string.IsNullOrWhiteSpace(fullName))
            return "FullName is required.";

        if (string.IsNullOrWhiteSpace(email) || !email.Contains('@'))
            return "A valid Email is required.";

        var resolvedRole = ResolveCanonicalRole(role);
        if (resolvedRole is null)
            return $"Invalid role '{role}'. Allowed roles: {string.Join(", ", AppRoles.All)}.";

        canonicalRole = resolvedRole;
        return null;
    }

    private static string? ResolveCanonicalRole(string? role)
    {
        if (string.IsNullOrWhiteSpace(role))
            return null;

        return AppRoles.All.FirstOrDefault(
            r => string.Equals(r, role.Trim(), StringComparison.OrdinalIgnoreCase));
    }

    private Task<bool> IsPlatformOwnerAccountAsync(User user, CancellationToken cancellationToken) =>
        string.Equals(user.Role, AppRoles.Owner, StringComparison.OrdinalIgnoreCase)
            ? _context.Tenants.AnyAsync(
                tenant => tenant.Id == user.TenantId && tenant.IsPlatformTenant,
                cancellationToken)
            : Task.FromResult(false);

    private Task WritePasswordAuditAsync(
        Guid tenantId,
        User user,
        Guid? actorId,
        bool hadPassword,
        CancellationToken cancellationToken) =>
        _auditLogWriter.WriteAsync(
            tenantId,
            "USER_PASSWORD_RESET",
            nameof(User),
            user.Id,
            oldValues: new { HasPassword = hadPassword },
            newValues: new { HasPassword = true },
            userId: actorId,
            actorSnapshot: string.IsNullOrWhiteSpace(_tenantProvider.GetCurrentUserCode())
                ? null
                : $"{_tenantProvider.GetCurrentUserCode()} ({_tenantProvider.GetCurrentUserRole() ?? "User"})",
            cancellationToken: cancellationToken);

    private static string MapDbConstraintError(DbUpdateException ex)
    {
        if (ex.InnerException is PostgresException pg)
        {
            return pg.SqlState switch
            {
                "23505" => "A user with the same user code or email already exists for this tenant.",
                "23503" => "Operation blocked by a foreign key reference constraint.",
                "23514" => "User data violates a database check constraint.",
                _ => pg.MessageText
            };
        }

        return ex.Message;
    }
}
