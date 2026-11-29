using System.Security.Cryptography;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Users;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class UserService : IUserService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<UserService> _logger;

    public UserService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<UserService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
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
                PasswordHash = string.IsNullOrWhiteSpace(dto.Password) ? null : HashPassword(dto.Password),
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

    public async Task<Result<User>> UpdateUserAsync(Guid id, UpdateUserDto dto, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<User>("Tenant context is not set.");

        var validationError = ValidateUserInput(dto.UserCode, dto.FullName, dto.Email, dto.Role, out var canonicalRole);
        if (validationError is not null)
            return Result.Failure<User>(validationError);

        var normalizedCode = dto.UserCode.Trim();
        var normalizedEmail = dto.Email.Trim();

        try
        {
            var user = await _context.Users
                .FirstOrDefaultAsync(u => u.TenantId == tenantId.Value && u.Id == id, cancellationToken);

            if (user is null)
                return Result.Failure<User>("User not found.");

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
                user.PasswordHash = HashPassword(dto.Password);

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

    private static string HashPassword(string plainText)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(
            plainText,
            salt,
            100_000,
            HashAlgorithmName.SHA256,
            32);
        return $"{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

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
