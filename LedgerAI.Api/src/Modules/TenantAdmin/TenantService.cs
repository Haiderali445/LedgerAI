using System.Security.Cryptography;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class TenantService : ITenantService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<TenantService> _logger;

    public TenantService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<TenantService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public async Task<Result<Tenant>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        try
        {
            var tenant = await _context.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.Id == id && t.IsActive, cancellationToken);

            return tenant is null
                ? Result.Failure<Tenant>("Tenant not found or inactive.")
                : Result.Success(tenant);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving tenant {TenantId}", id);
            return Result.Failure<Tenant>(ex.Message);
        }
    }

    public async Task<Result<Tenant>> GetByCodeAsync(string tenantCode, CancellationToken cancellationToken = default)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(tenantCode))
                return Result.Failure<Tenant>("Tenant code is required.");

            var tenant = await _context.Tenants
                .AsNoTracking()
                .FirstOrDefaultAsync(t => t.TenantCode == tenantCode && t.IsActive, cancellationToken);

            return tenant is null
                ? Result.Failure<Tenant>("Tenant not found or inactive.")
                : Result.Success(tenant);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving tenant by code {TenantCode}", tenantCode);
            return Result.Failure<Tenant>(ex.Message);
        }
    }

    public async Task<Result<Tenant>> CreateTenantAsync(Tenant tenant, CancellationToken cancellationToken = default)
    {
        try
        {
            if (string.IsNullOrWhiteSpace(tenant.TenantCode) || string.IsNullOrWhiteSpace(tenant.BusinessName))
                return Result.Failure<Tenant>("TenantCode and BusinessName are required.");

            var exists = await _context.Tenants
                .AsNoTracking()
                .AnyAsync(t => t.TenantCode == tenant.TenantCode, cancellationToken);

            if (exists)
                return Result.Failure<Tenant>($"Tenant with code '{tenant.TenantCode}' already exists.");

            await _context.Tenants.AddAsync(tenant, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(tenant);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating tenant {TenantCode}", tenant.TenantCode);
            return Result.Failure<Tenant>(ex.Message);
        }
    }

    public async Task<Result<Tenant>> GetCurrentCompanyAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Tenant>("Tenant context is not set.");

        return await GetByIdAsync(tenantId.Value, cancellationToken);
    }

    public async Task<Result<Tenant>> UpdateCurrentCompanyAsync(
        UpdateCompanyProfileDto dto,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Tenant>("Tenant context is not set.");

        if (string.IsNullOrWhiteSpace(dto.BusinessName))
            return Result.Failure<Tenant>("BusinessName is required.");

        var normalizedCurrency = string.IsNullOrWhiteSpace(dto.CurrencyCode)
            ? "PKR"
            : dto.CurrencyCode.Trim().ToUpperInvariant();

        if (normalizedCurrency.Length != 3)
            return Result.Failure<Tenant>("CurrencyCode must be a 3-letter ISO currency code.");

        var normalizedSlug = string.IsNullOrWhiteSpace(dto.DomainSlug) ? null : dto.DomainSlug.Trim().ToLowerInvariant();
        var normalizedWhatsAppId = string.IsNullOrWhiteSpace(dto.WhatsAppPhoneNumberId) ? null : dto.WhatsAppPhoneNumberId.Trim();

        try
        {
            var tenant = await _context.Tenants
                .FirstOrDefaultAsync(t => t.Id == tenantId.Value && t.IsActive, cancellationToken);

            if (tenant is null)
                return Result.Failure<Tenant>("Active company not found.");

            var oldValues = new
            {
                tenant.BusinessName,
                tenant.DomainSlug,
                tenant.WhatsAppPhoneNumberId,
                tenant.NtnNo,
                tenant.StrnNo,
                tenant.CurrencyCode
            };

            tenant.BusinessName = dto.BusinessName.Trim();
            tenant.DomainSlug = normalizedSlug;
            tenant.WhatsAppPhoneNumberId = normalizedWhatsAppId;
            tenant.NtnNo = string.IsNullOrWhiteSpace(dto.NtnNo) ? null : dto.NtnNo.Trim();
            tenant.StrnNo = string.IsNullOrWhiteSpace(dto.StrnNo) ? null : dto.StrnNo.Trim();
            tenant.CurrencyCode = normalizedCurrency;

            await _auditLogWriter.WriteAsync(
                tenant.Id,
                "COMPANY_PROFILE_UPDATED",
                "Tenant",
                tenant.Id,
                oldValues: oldValues,
                newValues: new
                {
                    tenant.BusinessName,
                    tenant.DomainSlug,
                    tenant.WhatsAppPhoneNumberId,
                    tenant.NtnNo,
                    tenant.StrnNo,
                    tenant.CurrencyCode
                },
                userId: actorUserId,
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(tenant);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating company {TenantId}", tenantId);
            if (ex.InnerException is PostgresException pg && pg.SqlState == "23505")
                return Result.Failure<Tenant>("DomainSlug or WhatsAppPhoneNumberId already exists.");

            return Result.Failure<Tenant>(ex.Message);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating company {TenantId}", tenantId);
            return Result.Failure<Tenant>(ex.Message);
        }
    }

    public async Task<Result<(Tenant Tenant, User Owner)>> RegisterCompanyAsync(
        RegisterCompanyRequestDto dto,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(dto.TenantCode) || string.IsNullOrWhiteSpace(dto.BusinessName))
            return Result.Failure<(Tenant, User)>("TenantCode and BusinessName are required.");

        if (string.IsNullOrWhiteSpace(dto.OwnerFullName) || string.IsNullOrWhiteSpace(dto.OwnerEmail) || string.IsNullOrWhiteSpace(dto.OwnerPassword))
            return Result.Failure<(Tenant, User)>("OwnerFullName, OwnerEmail, and OwnerPassword are required.");

        if (dto.OwnerPassword.Length < 8)
            return Result.Failure<(Tenant, User)>("OwnerPassword must be at least 8 characters long.");

        var normalizedCode = dto.TenantCode.Trim().ToUpperInvariant();
        var normalizedCurrency = string.IsNullOrWhiteSpace(dto.CurrencyCode) ? "PKR" : dto.CurrencyCode.Trim().ToUpperInvariant();
        if (normalizedCurrency.Length != 3)
            return Result.Failure<(Tenant, User)>("CurrencyCode must be a 3-letter ISO currency code.");

        var normalizedSlug = string.IsNullOrWhiteSpace(dto.DomainSlug) ? null : dto.DomainSlug.Trim().ToLowerInvariant();
        var normalizedWhatsAppId = string.IsNullOrWhiteSpace(dto.WhatsAppPhoneNumberId) ? null : dto.WhatsAppPhoneNumberId.Trim();
        var normalizedOwnerCode = string.IsNullOrWhiteSpace(dto.OwnerUserCode) ? "OWNER-001" : dto.OwnerUserCode.Trim().ToUpperInvariant();
        var normalizedOwnerEmail = dto.OwnerEmail.Trim().ToLowerInvariant();

        try
        {
            var duplicateTenant = await _context.Tenants
                .AsNoTracking()
                .AnyAsync(
                    t => t.TenantCode.ToUpper() == normalizedCode
                         || (normalizedSlug != null && t.DomainSlug != null && t.DomainSlug.ToLower() == normalizedSlug)
                         || (normalizedWhatsAppId != null && t.WhatsAppPhoneNumberId == normalizedWhatsAppId),
                    cancellationToken);

            if (duplicateTenant)
                return Result.Failure<(Tenant, User)>("A company with the same TenantCode, DomainSlug, or WhatsAppPhoneNumberId already exists.");

            var tenantId = Guid.NewGuid();
            var isRelational = _context.Database.IsRelational();
            await using var transaction = isRelational
                ? await _context.Database.BeginTransactionAsync(cancellationToken)
                : null;

            _tenantProvider.SetTenant(tenantId, normalizedCode);
            if (isRelational)
            {
                await _context.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT set_config('app.current_tenant', {tenantId.ToString()}, true)",
                    cancellationToken);
            }

            var tenant = new Tenant
            {
                Id = tenantId,
                TenantCode = normalizedCode,
                BusinessName = dto.BusinessName.Trim(),
                DomainSlug = normalizedSlug,
                WhatsAppPhoneNumberId = normalizedWhatsAppId,
                NtnNo = string.IsNullOrWhiteSpace(dto.NtnNo) ? null : dto.NtnNo.Trim(),
                StrnNo = string.IsNullOrWhiteSpace(dto.StrnNo) ? null : dto.StrnNo.Trim(),
                CurrencyCode = normalizedCurrency,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow
            };

            var owner = new User
            {
                Id = Guid.NewGuid(),
                TenantId = tenant.Id,
                UserCode = normalizedOwnerCode,
                FullName = dto.OwnerFullName.Trim(),
                Email = normalizedOwnerEmail,
                PasswordHash = HashPassword(dto.OwnerPassword),
                Role = AppRoles.Owner,
                IsActive = true,
                CreatedAt = DateTimeOffset.UtcNow
            };

            await _context.Tenants.AddAsync(tenant, cancellationToken);
            await _context.Users.AddAsync(owner, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            await _auditLogWriter.WriteAsync(
                tenant.Id,
                "COMPANY_REGISTERED",
                "Tenant",
                tenant.Id,
                newValues: new { tenant.TenantCode, tenant.BusinessName, OwnerEmail = owner.Email },
                userId: owner.Id,
                actorSnapshot: $"{owner.UserCode} ({owner.Role})",
                cancellationToken: cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);

            if (transaction is not null)
                await transaction.CommitAsync(cancellationToken);

            return Result.Success((tenant, owner));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation registering company {TenantCode}", normalizedCode);
            if (ex.InnerException is PostgresException pg && pg.SqlState == "23505")
                return Result.Failure<(Tenant, User)>("A company or owner user with duplicate unique fields already exists.");

            return Result.Failure<(Tenant, User)>(ex.Message);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error registering company {TenantCode}", normalizedCode);
            return Result.Failure<(Tenant, User)>(ex.Message);
        }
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
}
