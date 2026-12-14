using System.Security.Cryptography;
using System.Text.Json;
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

    public async Task<Result<IReadOnlyList<Tenant>>> GetPlatformCompaniesAsync(
        CancellationToken cancellationToken = default)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return Result.Failure<IReadOnlyList<Tenant>>("Only the Master Tenant owner can manage provisioned companies.");

        try
        {
            var companies = await _context.Tenants
                .AsNoTracking()
                .Where(tenant => !tenant.IsPlatformTenant)
                .OrderBy(tenant => tenant.TenantCode)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Tenant>>(companies);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error listing provisioned companies for Master Tenant");
            return Result.Failure<IReadOnlyList<Tenant>>("Unable to load provisioned companies.");
        }
    }

    public async Task<Result<Tenant>> UpdateCompanyEntitlementsAsync(
        Guid companyId,
        IReadOnlyDictionary<string, bool> allowedFeatures,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return Result.Failure<Tenant>("Only the Master Tenant owner can manage company entitlements.");

        if (allowedFeatures is null)
            return Result.Failure<Tenant>("Company entitlements are required.");

        var knownKeys = CompanyEntitlements.AllKeys;
        var unknownKey = allowedFeatures.Keys.FirstOrDefault(
            key => !knownKeys.Contains(key, StringComparer.OrdinalIgnoreCase));
        if (unknownKey is not null)
            return Result.Failure<Tenant>($"Unknown company entitlement '{unknownKey}'.");
        if (knownKeys.Any(key => !allowedFeatures.Keys.Any(
                submittedKey => string.Equals(submittedKey, key, StringComparison.OrdinalIgnoreCase))))
            return Result.Failure<Tenant>("A value must be provided for every company entitlement.");

        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue)
            return Result.Failure<Tenant>("Master Tenant context is not set.");

        var tenant = await _context.Tenants.FirstOrDefaultAsync(
            company => company.Id == companyId && !company.IsPlatformTenant,
            cancellationToken);
        if (tenant is null)
            return Result.Failure<Tenant>("Company not found.");

        var oldEntitlements = CompanyEntitlements.Parse(tenant.AllowedFeaturesJson);
        var normalized = knownKeys.ToDictionary(
            key => key,
            key => allowedFeatures.First(pair => string.Equals(pair.Key, key, StringComparison.OrdinalIgnoreCase)).Value,
            StringComparer.OrdinalIgnoreCase);
        tenant.AllowedFeaturesJson = JsonSerializer.Serialize(normalized);

        await _auditLogWriter.WriteAsync(
            tenantId.Value,
            "COMPANY_ENTITLEMENTS_UPDATED",
            nameof(Tenant),
            tenant.Id,
            oldValues: new { AllowedFeatures = oldEntitlements },
            newValues: new { AllowedFeatures = normalized },
            userId: actorUserId,
            cancellationToken: cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(tenant);
    }

    public async Task<Result<Tenant>> UpdatePlatformCompanyAsync(
        Guid companyId,
        UpdateCompanyProfileDto dto,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return Result.Failure<Tenant>("Only the Master Tenant owner can update company profiles.");

        if (string.IsNullOrWhiteSpace(dto.BusinessName))
            return Result.Failure<Tenant>("BusinessName is required.");

        var normalizedCurrency = string.IsNullOrWhiteSpace(dto.CurrencyCode)
            ? "PKR"
            : dto.CurrencyCode.Trim().ToUpperInvariant();
        if (normalizedCurrency.Length != 3)
            return Result.Failure<Tenant>("CurrencyCode must be a 3-letter ISO currency code.");

        var normalizedSlug = string.IsNullOrWhiteSpace(dto.DomainSlug)
            ? null
            : dto.DomainSlug.Trim().ToLowerInvariant();
        var normalizedWhatsAppId = string.IsNullOrWhiteSpace(dto.WhatsAppPhoneNumberId)
            ? null
            : dto.WhatsAppPhoneNumberId.Trim();
        var platformTenantId = _tenantProvider.GetCurrentTenantId();
        if (!platformTenantId.HasValue)
            return Result.Failure<Tenant>("Master Tenant context is not set.");

        try
        {
            var tenant = await _context.Tenants.FirstOrDefaultAsync(
                company => company.Id == companyId && !company.IsPlatformTenant,
                cancellationToken);
            if (tenant is null)
                return Result.Failure<Tenant>("Company not found.");

            var duplicate = await _context.Tenants
                .AsNoTracking()
                .AnyAsync(company =>
                    company.Id != companyId &&
                    ((normalizedSlug != null && company.DomainSlug != null &&
                      company.DomainSlug.ToLower() == normalizedSlug) ||
                     (normalizedWhatsAppId != null &&
                      company.WhatsAppPhoneNumberId == normalizedWhatsAppId)),
                    cancellationToken);
            if (duplicate)
                return Result.Failure<Tenant>("DomainSlug or WhatsAppPhoneNumberId already exists.");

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
                platformTenantId.Value,
                "PLATFORM_COMPANY_PROFILE_UPDATED",
                nameof(Tenant),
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
            _logger.LogWarning(ex, "Database constraint violation updating platform company {CompanyId}", companyId);
            if (ex.InnerException is PostgresException pg && pg.SqlState == "23505")
                return Result.Failure<Tenant>("DomainSlug or WhatsAppPhoneNumberId already exists.");
            return Result.Failure<Tenant>(ex.Message);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating platform company {CompanyId}", companyId);
            return Result.Failure<Tenant>(ex.Message);
        }
    }

    public async Task<Result<Tenant>> UpdateCompanyStatusAsync(
        Guid companyId,
        bool isActive,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return Result.Failure<Tenant>("Only the Master Tenant owner can manage company status.");

        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue)
            return Result.Failure<Tenant>("Master Tenant context is not set.");

        var tenant = await _context.Tenants.FirstOrDefaultAsync(
            company => company.Id == companyId && !company.IsPlatformTenant,
            cancellationToken);
        if (tenant is null)
            return Result.Failure<Tenant>("Company not found.");

        var previousStatus = tenant.IsActive;
        tenant.IsActive = isActive;
        await _auditLogWriter.WriteAsync(
            tenantId.Value,
            "COMPANY_STATUS_UPDATED",
            nameof(Tenant),
            tenant.Id,
            oldValues: new { IsActive = previousStatus },
            newValues: new { IsActive = tenant.IsActive },
            userId: actorUserId,
            cancellationToken: cancellationToken);
        await _context.SaveChangesAsync(cancellationToken);

        return Result.Success(tenant);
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

            if (!string.Equals(normalizedWhatsAppId, tenant.WhatsAppPhoneNumberId, StringComparison.Ordinal) &&
                !string.IsNullOrWhiteSpace(normalizedWhatsAppId) &&
                !CompanyEntitlements.IsEnabled(tenant.AllowedFeaturesJson, CompanyEntitlements.WhatsApp))
            {
                return Result.Failure<Tenant>("This company is not entitled to configure WhatsApp.");
            }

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

        var passwordError = PasswordSecurity.ValidateNewPassword(dto.OwnerPassword);
        if (passwordError is not null)
            return Result.Failure<(Tenant, User)>(passwordError);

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
                AllowedFeaturesJson = JsonSerializer.Serialize(CompanyEntitlements.NewCompanyDefaults),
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

    private async Task<bool> IsMasterTenantOwnerAsync(CancellationToken cancellationToken)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        return tenantId.HasValue &&
            string.Equals(_tenantProvider.GetCurrentUserRole(), AppRoles.Owner, StringComparison.OrdinalIgnoreCase) &&
            await _context.Tenants.AnyAsync(
                tenant => tenant.Id == tenantId.Value && tenant.IsPlatformTenant,
                cancellationToken);
    }
}
