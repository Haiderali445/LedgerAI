using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Company;

namespace LedgerAI.Api.Modules.TenantAdmin;

public interface ITenantService
{
    Task<Result<Tenant>> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<Result<Tenant>> GetByCodeAsync(string tenantCode, CancellationToken cancellationToken = default);
    Task<Result<Tenant>> CreateTenantAsync(Tenant tenant, CancellationToken cancellationToken = default);
    Task<Result<Tenant>> GetCurrentCompanyAsync(CancellationToken cancellationToken = default);
    Task<Result<IReadOnlyList<Tenant>>> GetPlatformCompaniesAsync(CancellationToken cancellationToken = default);
    Task<Result<Tenant>> UpdateCompanyEntitlementsAsync(
        Guid companyId,
        IReadOnlyDictionary<string, bool> allowedFeatures,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);
    Task<Result<Tenant>> UpdateCompanyStatusAsync(
        Guid companyId,
        bool isActive,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);
    Task<Result<Tenant>> UpdatePlatformCompanyAsync(
        Guid companyId,
        UpdateCompanyProfileDto dto,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);
    Task<Result<Tenant>> UpdateCurrentCompanyAsync(
        UpdateCompanyProfileDto dto,
        Guid? actorUserId = null,
        CancellationToken cancellationToken = default);
    Task<Result<(Tenant Tenant, User Owner)>> RegisterCompanyAsync(
        RegisterCompanyRequestDto dto,
        CancellationToken cancellationToken = default);
}
