using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Auth;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class AuthService : IAuthService
{
    private readonly LedgerDbContext _context;
    private readonly IPermissionService _permissionService;
    private readonly TenantContext _tenantContext;
    private readonly JwtSettings _jwtSettings;
    private readonly ILogger<AuthService> _logger;
    private readonly IAuditLogWriter _auditLogWriter;

    public AuthService(
        LedgerDbContext context,
        IPermissionService permissionService,
        TenantContext tenantContext,
        IOptions<JwtSettings> jwtOptions,
        ILogger<AuthService> logger,
        IAuditLogWriter auditLogWriter)
    {
        _context = context;
        _permissionService = permissionService;
        _tenantContext = tenantContext;
        _jwtSettings = jwtOptions.Value;
        _logger = logger;
        _auditLogWriter = auditLogWriter;
    }

    public async Task<Result<LoginResponseDto>> LoginAsync(
        LoginRequestDto dto,
        Guid? headerTenantId = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.Identifier) || string.IsNullOrWhiteSpace(dto.Password))
            return Result.Failure<LoginResponseDto>("Identifier and Password are required.");

        try
        {
            var tenant = await ResolveTenantAsync(dto, headerTenantId, cancellationToken);
            if (tenant is null)
                return Result.Failure<LoginResponseDto>("Invalid credentials.");

            // Ensure TenantRlsInterceptor sets app.current_tenant for the users query
            _tenantContext.SetTenant(tenant.Id, tenant.TenantCode);

            var normalizedIdentifier = dto.Identifier.Trim().ToLowerInvariant();
            var user = await _context.Users
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    u => u.TenantId == tenant.Id
                         && u.IsActive
                         && (u.Email.ToLower() == normalizedIdentifier || u.UserCode.ToLower() == normalizedIdentifier),
                    cancellationToken);

            if (user is null || !VerifyPassword(dto.Password, user.PasswordHash))
                return Result.Failure<LoginResponseDto>("Invalid credentials.");

            return await BuildLoginResponseAsync(user, tenant, cancellationToken);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error authenticating user {Identifier}", dto.Identifier);
            return Result.Failure<LoginResponseDto>("Authentication failed.");
        }
    }

    public async Task<Result<AuthUserDto>> GetMeAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var tenant = await _context.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == tenantId && t.IsActive, cancellationToken);

        if (tenant is null)
            return Result.Failure<AuthUserDto>("Active tenant not found.");

        _tenantContext.SetTenant(tenant.Id, tenant.TenantCode);

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.TenantId == tenant.Id && u.Id == userId && u.IsActive, cancellationToken);

        if (user is null)
            return Result.Failure<AuthUserDto>("Active user not found.");

        var permissions = await _permissionService.GetEffectivePermissionsAsync(tenant.Id, user.Id, user.Role, cancellationToken);
        return Result.Success(MapAuthUser(user, tenant, permissions));
    }

    public async Task<Result<bool>> ChangePasswordAsync(
        Guid tenantId,
        Guid userId,
        string currentPassword,
        string newPassword,
        CancellationToken cancellationToken = default)
    {
        if (tenantId == Guid.Empty || userId == Guid.Empty)
            return Result.Failure<bool>("Authenticated user context is invalid.");

        if (string.IsNullOrWhiteSpace(currentPassword))
            return Result.Failure<bool>("Current password is required.");

        var validationError = PasswordSecurity.ValidateNewPassword(newPassword);
        if (validationError is not null)
            return Result.Failure<bool>(validationError);

        _tenantContext.SetTenant(tenantId);
        var user = await _context.Users.FirstOrDefaultAsync(
            candidate => candidate.TenantId == tenantId && candidate.Id == userId && candidate.IsActive,
            cancellationToken);
        if (user is null)
            return Result.Failure<bool>("Active user not found.");

        if (!PasswordSecurity.Verify(currentPassword, user.PasswordHash))
            return Result.Failure<bool>("Current password is incorrect.");

        if (PasswordSecurity.Verify(newPassword, user.PasswordHash))
            return Result.Failure<bool>("New password must differ from the current password.");

        user.PasswordHash = PasswordSecurity.Hash(newPassword);
        await _auditLogWriter.WriteAsync(
            tenantId,
            "USER_PASSWORD_CHANGED",
            nameof(User),
            user.Id,
            oldValues: new { HasPassword = true },
            newValues: new { HasPassword = true },
            userId: user.Id,
            cancellationToken: cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(true);
    }

    public async Task<Result<LoginResponseDto>> RefreshAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken cancellationToken = default)
    {
        var tenant = await _context.Tenants
            .AsNoTracking()
            .FirstOrDefaultAsync(t => t.Id == tenantId && t.IsActive, cancellationToken);

        if (tenant is null)
            return Result.Failure<LoginResponseDto>("Active tenant not found.");

        _tenantContext.SetTenant(tenant.Id, tenant.TenantCode);

        var user = await _context.Users
            .AsNoTracking()
            .FirstOrDefaultAsync(u => u.TenantId == tenant.Id && u.Id == userId && u.IsActive, cancellationToken);

        if (user is null)
            return Result.Failure<LoginResponseDto>("Active user not found.");

        return await BuildLoginResponseAsync(user, tenant, cancellationToken);
    }

    public static bool VerifyPassword(string plainText, string? storedHash)
        => PasswordSecurity.Verify(plainText, storedHash);

    public (string Token, DateTimeOffset ExpiresAtUtc) GenerateJwtToken(User user, Tenant tenant)
    {
        if (string.IsNullOrWhiteSpace(_jwtSettings.Secret) || _jwtSettings.Secret.Length < 32)
            throw new InvalidOperationException("JwtSettings:Secret must be configured with at least 32 characters.");

        var expiryMinutes = _jwtSettings.ExpiryMinutes > 0 ? _jwtSettings.ExpiryMinutes : 120;
        var now = DateTimeOffset.UtcNow;
        var expiresAt = now.AddMinutes(expiryMinutes);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim("user_id", user.Id.ToString()),
            new Claim("user_code", user.UserCode),
            new Claim(JwtRegisteredClaimNames.Email, user.Email),
            new Claim("tenant_id", tenant.Id.ToString()),
            new Claim("tenant_code", tenant.TenantCode),
            new Claim("role", user.Role),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_jwtSettings.Secret));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(
            issuer: _jwtSettings.Issuer,
            audience: _jwtSettings.Audience,
            claims: claims,
            notBefore: now.UtcDateTime,
            expires: expiresAt.UtcDateTime,
            signingCredentials: credentials);

        return (new JwtSecurityTokenHandler().WriteToken(token), expiresAt);
    }

    private async Task<Tenant?> ResolveTenantAsync(
        LoginRequestDto dto,
        Guid? headerTenantId,
        CancellationToken cancellationToken)
    {
        if (dto.TenantId.HasValue && dto.TenantId.Value != Guid.Empty)
        {
            return await _context.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == dto.TenantId.Value && t.IsActive, cancellationToken);
        }

        if (!string.IsNullOrWhiteSpace(dto.TenantCode))
        {
            var code = dto.TenantCode.Trim().ToUpperInvariant();
            return await _context.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.TenantCode.ToUpper() == code && t.IsActive, cancellationToken);
        }

        if (headerTenantId.HasValue && headerTenantId.Value != Guid.Empty)
        {
            return await _context.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == headerTenantId.Value && t.IsActive, cancellationToken);
        }

        return null;
    }

    private async Task<Result<LoginResponseDto>> BuildLoginResponseAsync(
        User user,
        Tenant tenant,
        CancellationToken cancellationToken)
    {
        var permissions = await _permissionService.GetEffectivePermissionsAsync(tenant.Id, user.Id, user.Role, cancellationToken);
        var (token, expiresAt) = GenerateJwtToken(user, tenant);
        var expiresInSeconds = Math.Max(0, (int)(expiresAt - DateTimeOffset.UtcNow).TotalSeconds);

        return Result.Success(new LoginResponseDto
        {
            AccessToken = token,
            TokenType = "Bearer",
            ExpiresInSeconds = expiresInSeconds,
            ExpiresAtUtc = expiresAt,
            User = MapAuthUser(user, tenant, permissions)
        });
    }

    private static AuthUserDto MapAuthUser(User user, Tenant tenant, IReadOnlyList<string> permissions) => new()
    {
        Id = user.Id,
        TenantId = tenant.Id,
        TenantCode = tenant.TenantCode,
        BusinessName = tenant.BusinessName,
        UserCode = user.UserCode,
        FullName = user.FullName,
        Email = user.Email,
        Role = user.Role,
        IsPlatformTenant = tenant.IsPlatformTenant,
        AllowedFeatures = CompanyEntitlements.MergeWithCanonicalKeys(tenant.AllowedFeaturesJson),
        Permissions = permissions
    };
}
