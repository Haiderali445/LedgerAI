using System.Security.Cryptography;
using System.Text;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Data.Dtos.Users;
using LedgerAI.Api.Modules.TenantAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class CompanyController : ControllerBase
{
    private readonly ITenantService _tenantService;
    private readonly IPermissionService _permissionService;
    private readonly ITenantProvider _tenantProvider;
    private readonly LedgerDbContext _context;
    private readonly IUserService _userService;
    private readonly IConfiguration _configuration;
    private readonly IWebHostEnvironment _environment;
    private const string DevelopmentProvisioningKey = "ledgerai-local-provisioning-key";

    public CompanyController(
        ITenantService tenantService,
        IPermissionService permissionService,
        ITenantProvider tenantProvider,
        LedgerDbContext context,
        IUserService userService,
        IConfiguration configuration,
        IWebHostEnvironment environment)
    {
        _tenantService = tenantService;
        _permissionService = permissionService;
        _tenantProvider = tenantProvider;
        _context = context;
        _userService = userService;
        _configuration = configuration;
        _environment = environment;
    }

    [HttpPost("register")]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> RegisterCompany(
        [FromBody] RegisterCompanyRequestDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<CompanyProfileDto>.Fail("Only the authenticated Master Tenant owner can provision companies."));

        var expectedKey = _configuration["TenantProvisioning:Secret"];
        if (string.IsNullOrWhiteSpace(expectedKey) && _environment.IsDevelopment())
            expectedKey = DevelopmentProvisioningKey;

        var providedKey = Request.Headers["X-Provisioning-Key"].ToString();
        if (string.IsNullOrWhiteSpace(expectedKey) || !ProvisioningKeysMatch(expectedKey, providedKey))
        {
            return StatusCode(
                StatusCodes.Status403Forbidden,
                ApiResponseDto<CompanyProfileDto>.Fail("A valid provisioning key is required."));
        }

        var result = await _tenantService.RegisterCompanyAsync(dto, cancellationToken);
        if (result.IsFailure)
        {
            if (result.Error!.Contains("already exists", StringComparison.OrdinalIgnoreCase))
                return Conflict(ApiResponseDto<CompanyProfileDto>.Fail(result.Error));

            return BadRequest(ApiResponseDto<CompanyProfileDto>.Fail(result.Error));
        }

        var company = MapToDto(result.Value.Tenant);
        return Created("/api/company/platform/companies",
            ApiResponseDto<CompanyProfileDto>.Ok(company, "Company provisioned."));
    }

    private static bool ProvisioningKeysMatch(string expectedKey, string providedKey)
    {
        var expectedBytes = Encoding.UTF8.GetBytes(expectedKey);
        var providedBytes = Encoding.UTF8.GetBytes(providedKey);
        return expectedBytes.Length == providedBytes.Length &&
            CryptographicOperations.FixedTimeEquals(expectedBytes, providedBytes);
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> GetCompany(CancellationToken cancellationToken)
    {
        var result = await _tenantService.GetCurrentCompanyAsync(cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<CompanyProfileDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value)));
    }

    [HttpGet("platform/companies")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<CompanyProfileDto>>>> GetPlatformCompanies(
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<IReadOnlyList<CompanyProfileDto>>.Fail("Only the authenticated Master Tenant owner can manage companies."));

        var result = await _tenantService.GetPlatformCompaniesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<CompanyProfileDto>>.Fail(result.Error!));

        return Ok(ApiResponseDto<IReadOnlyList<CompanyProfileDto>>.Ok(result.Value.Select(MapToDto).ToList()));
    }

    [HttpPut("platform/companies/{id:guid}/entitlements")]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> UpdateCompanyEntitlements(
        Guid id,
        [FromBody] UpdateCompanyEntitlementsDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<CompanyProfileDto>.Fail("Only the authenticated Master Tenant owner can manage company entitlements."));

        var result = await _tenantService.UpdateCompanyEntitlementsAsync(
            id,
            dto.AllowedFeatures,
            GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapPlatformFailure(result.Error!);

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value), "Company entitlements updated."));
    }

    [HttpPut("platform/companies/{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> UpdatePlatformCompany(
        Guid id,
        [FromBody] UpdateCompanyProfileDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<CompanyProfileDto>.Fail("Only the authenticated Master Tenant owner can update company profiles."));

        var result = await _tenantService.UpdatePlatformCompanyAsync(
            id,
            dto,
            GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapPlatformFailure(result.Error!);

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value), "Company profile updated."));
    }

    [HttpGet("platform/companies/{id:guid}/users")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<UserDto>>>> GetPlatformCompanyUsers(
        Guid id,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<IReadOnlyList<UserDto>>.Fail("Only the authenticated Master Tenant owner can manage company accounts."));

        var result = await _userService.GetPlatformCompanyUsersAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapUserFailure<IReadOnlyList<UserDto>>(result.Error!);

        return Ok(ApiResponseDto<IReadOnlyList<UserDto>>.Ok(result.Value.Select(MapUserToDto).ToList()));
    }

    [HttpGet("platform/companies/{id:guid}/users/{userId:guid}")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> GetPlatformCompanyUser(
        Guid id,
        Guid userId,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<UserDto>.Fail("Only the authenticated Master Tenant owner can manage company accounts."));

        var result = await _userService.GetPlatformCompanyUserAsync(id, userId, cancellationToken);
        if (result.IsFailure)
            return MapUserFailure<UserDto>(result.Error!);

        return Ok(ApiResponseDto<UserDto>.Ok(MapUserToDto(result.Value)));
    }

    [HttpPost("platform/companies/{id:guid}/users")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> CreatePlatformCompanyUser(
        Guid id,
        [FromBody] CreateUserDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<UserDto>.Fail("Only the authenticated Master Tenant owner can manage company accounts."));

        var result = await _userService.CreatePlatformCompanyUserAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapUserFailure<UserDto>(result.Error!);

        var user = MapUserToDto(result.Value);
        return CreatedAtAction(
            nameof(GetPlatformCompanyUser),
            new { id, userId = user.Id },
            ApiResponseDto<UserDto>.Ok(user, "Company user provisioned."));
    }

    [HttpPost("platform/companies/{id:guid}/users/{userId:guid}/reset-password")]
    public async Task<ActionResult<ApiResponseDto<object>>> ResetPlatformCompanyUserPassword(
        Guid id,
        Guid userId,
        [FromBody] SetUserPasswordDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<object>.Fail("Only the authenticated Master Tenant owner can manage company accounts."));

        var result = await _userService.ResetPlatformCompanyUserPasswordAsync(
            id,
            userId,
            dto.NewPassword,
            GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapUserFailure<object>(result.Error!);

        return Ok(ApiResponseDto<object>.Ok(new { passwordUpdated = true }, "Company user password reset."));
    }

    [HttpPut("platform/companies/{id:guid}/status")]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> UpdateCompanyStatus(
        Guid id,
        [FromBody] UpdateCompanyStatusDto dto,
        CancellationToken cancellationToken)
    {
        if (!await IsMasterTenantOwnerAsync(cancellationToken))
            return StatusCode(StatusCodes.Status403Forbidden,
                ApiResponseDto<CompanyProfileDto>.Fail("Only the authenticated Master Tenant owner can manage company status."));

        var result = await _tenantService.UpdateCompanyStatusAsync(
            id,
            dto.IsActive,
            GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapPlatformFailure(result.Error!);

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value), "Company status updated."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CompanyManage)]
    [HttpPut]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> UpdateCompany(
        [FromBody] UpdateCompanyProfileDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _tenantService.UpdateCurrentCompanyAsync(dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
        {
            if (result.Error!.Contains("already exists", StringComparison.OrdinalIgnoreCase))
                return Conflict(ApiResponseDto<CompanyProfileDto>.Fail(result.Error));

            return BadRequest(ApiResponseDto<CompanyProfileDto>.Fail(result.Error));
        }

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value), "Company profile updated."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CompanyManage)]
    [HttpGet("permissions")]
    public async Task<ActionResult<ApiResponseDto<PermissionMatrixDto>>> GetPermissionsMatrix(CancellationToken cancellationToken)
    {
        var result = await _permissionService.GetCompanyPermissionMatrixAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<PermissionMatrixDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<PermissionMatrixDto>.Ok(result.Value));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.CompanyManage)]
    [HttpPut("permissions/roles/{role}")]
    public async Task<ActionResult<ApiResponseDto<RolePermissionsDto>>> UpdateRolePermissions(
        string role,
        [FromBody] UpdatePermissionsDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.UpdateRolePermissionsAsync(
            role,
            dto.Permissions,
            GetCurrentUserId(),
            cancellationToken);

        if (result.IsFailure)
            return BadRequest(ApiResponseDto<RolePermissionsDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<RolePermissionsDto>.Ok(result.Value, "Role permissions updated."));
    }

    private Guid? GetCurrentUserId()
    {
        var actorId = _tenantProvider.GetCurrentUserId();
        if (actorId.HasValue && actorId.Value != Guid.Empty)
            return actorId.Value;

        var claim = User.FindFirst("user_id")?.Value ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var userId) && userId != Guid.Empty ? userId : null;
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

    private ActionResult<ApiResponseDto<CompanyProfileDto>> MapPlatformFailure(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<CompanyProfileDto>.Fail(error));
        if (error.Contains("Only the Master Tenant", StringComparison.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, ApiResponseDto<CompanyProfileDto>.Fail(error));
        return BadRequest(ApiResponseDto<CompanyProfileDto>.Fail(error));
    }

    private ActionResult<ApiResponseDto<T>> MapUserFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));
        if (error.Contains("Only the Platform Master Owner", StringComparison.OrdinalIgnoreCase))
            return StatusCode(StatusCodes.Status403Forbidden, ApiResponseDto<T>.Fail(error));
        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));
        return BadRequest(ApiResponseDto<T>.Fail(error));
    }

    private static UserDto MapUserToDto(User user) => new()
    {
        Id = user.Id,
        TenantId = user.TenantId,
        UserCode = user.UserCode,
        FullName = user.FullName,
        Email = user.Email,
        Role = user.Role,
        IsActive = user.IsActive,
        HasPassword = !string.IsNullOrEmpty(user.PasswordHash),
        CreatedAt = user.CreatedAt
    };

    private static CompanyProfileDto MapToDto(Tenant tenant) => new()
    {
        Id = tenant.Id,
        TenantCode = tenant.TenantCode,
        BusinessName = tenant.BusinessName,
        DomainSlug = tenant.DomainSlug,
        WhatsAppPhoneNumberId = tenant.WhatsAppPhoneNumberId,
        NtnNo = tenant.NtnNo,
        StrnNo = tenant.StrnNo,
        CurrencyCode = tenant.CurrencyCode,
        IsActive = tenant.IsActive,
        CreatedAt = tenant.CreatedAt,
        AllowedFeatures = CompanyEntitlements.MergeWithCanonicalKeys(tenant.AllowedFeaturesJson)
    };
}
