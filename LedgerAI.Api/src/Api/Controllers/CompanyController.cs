using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Modules.TenantAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class CompanyController : ControllerBase
{
    private readonly ITenantService _tenantService;
    private readonly IPermissionService _permissionService;
    private readonly IAuthService _authService;
    private readonly ITenantProvider _tenantProvider;

    public CompanyController(
        ITenantService tenantService,
        IPermissionService permissionService,
        IAuthService authService,
        ITenantProvider tenantProvider)
    {
        _tenantService = tenantService;
        _permissionService = permissionService;
        _authService = authService;
        _tenantProvider = tenantProvider;
    }

    [AllowAnonymous]
    [HttpPost("register")]
    public async Task<ActionResult<ApiResponseDto<RegisterCompanyResponseDto>>> RegisterCompany(
        [FromBody] RegisterCompanyRequestDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _tenantService.RegisterCompanyAsync(dto, cancellationToken);
        if (result.IsFailure)
        {
            if (result.Error!.Contains("already exists", StringComparison.OrdinalIgnoreCase))
                return Conflict(ApiResponseDto<RegisterCompanyResponseDto>.Fail(result.Error));

            return BadRequest(ApiResponseDto<RegisterCompanyResponseDto>.Fail(result.Error));
        }

        var (tenant, owner) = result.Value;
        var tokenResult = await _authService.RefreshAsync(tenant.Id, owner.Id, cancellationToken);
        if (tokenResult.IsFailure)
            return BadRequest(ApiResponseDto<RegisterCompanyResponseDto>.Fail(tokenResult.Error!));

        var response = new RegisterCompanyResponseDto
        {
            Company = MapToDto(tenant),
            Owner = tokenResult.Value.User,
            AccessToken = tokenResult.Value.AccessToken,
            TokenType = tokenResult.Value.TokenType,
            ExpiresInSeconds = tokenResult.Value.ExpiresInSeconds,
            ExpiresAtUtc = tokenResult.Value.ExpiresAtUtc
        };

        return Created("/api/company", ApiResponseDto<RegisterCompanyResponseDto>.Ok(response, "Company registered."));
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<CompanyProfileDto>>> GetCompany(CancellationToken cancellationToken)
    {
        var result = await _tenantService.GetCurrentCompanyAsync(cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<CompanyProfileDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<CompanyProfileDto>.Ok(MapToDto(result.Value)));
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
        CreatedAt = tenant.CreatedAt
    };
}
