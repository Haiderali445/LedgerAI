using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.TenantAdmin;

public class TenantService : ITenantService
{
    private readonly LedgerDbContext _context;
    private readonly ILogger<TenantService> _logger;

    public TenantService(LedgerDbContext context, ILogger<TenantService> logger)
    {
        _context = context;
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
}
