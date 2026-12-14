using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Dtos.Auth;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.TenantAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly ITenantProvider _tenantProvider;

    public AuthController(IAuthService authService, ITenantProvider tenantProvider)
    {
        _authService = authService;
        _tenantProvider = tenantProvider;
    }

    [AllowAnonymous]
    [HttpPost("login")]
    [EnableRateLimiting("login")]
    public async Task<ActionResult<ApiResponseDto<LoginResponseDto>>> Login(
        [FromBody] LoginRequestDto dto,
        CancellationToken cancellationToken)
    {
        Guid? headerTenantId = Guid.TryParse(Request.Headers["X-Tenant-Id"].FirstOrDefault(), out var parsed) && parsed != Guid.Empty
            ? parsed
            : null;

        var result = await _authService.LoginAsync(dto, headerTenantId, cancellationToken);
        if (result.IsFailure)
            return Unauthorized(ApiResponseDto<LoginResponseDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<LoginResponseDto>.Ok(result.Value));
    }

    [Authorize]
    [HttpPost("change-password")]
    public async Task<ActionResult<ApiResponseDto<object>>> ChangePassword(
        [FromBody] ChangePasswordRequestDto dto,
        CancellationToken cancellationToken)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        var userId = ResolveAuthenticatedUserId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty || !userId.HasValue)
            return Unauthorized(ApiResponseDto<object>.Fail("Invalid authentication context."));

        var result = await _authService.ChangePasswordAsync(
            tenantId.Value,
            userId.Value,
            dto.CurrentPassword,
            dto.NewPassword,
            cancellationToken);

        if (result.IsFailure)
        {
            if (result.Error!.Contains("not found", StringComparison.OrdinalIgnoreCase))
                return NotFound(ApiResponseDto<object>.Fail(result.Error));
            return BadRequest(ApiResponseDto<object>.Fail(result.Error));
        }

        return Ok(ApiResponseDto<object>.Ok(new { passwordChanged = true }, "Password changed."));
    }

    [Authorize]
    [HttpGet("me")]
    public async Task<ActionResult<ApiResponseDto<AuthUserDto>>> Me(CancellationToken cancellationToken)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        var userId = ResolveAuthenticatedUserId();

        if (!tenantId.HasValue || !userId.HasValue)
            return Unauthorized(ApiResponseDto<AuthUserDto>.Fail("Invalid authentication context."));

        var result = await _authService.GetMeAsync(tenantId.Value, userId.Value, cancellationToken);
        if (result.IsFailure)
            return Unauthorized(ApiResponseDto<AuthUserDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<AuthUserDto>.Ok(result.Value));
    }

    [Authorize]
    [HttpPost("refresh")]
    public async Task<ActionResult<ApiResponseDto<LoginResponseDto>>> Refresh(CancellationToken cancellationToken)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
        {
            var tenantClaim = User.FindFirst("tenant_id")?.Value ?? User.FindFirst("TenantId")?.Value;
            if (Guid.TryParse(tenantClaim, out var parsedTenantId) && parsedTenantId != Guid.Empty)
            {
                tenantId = parsedTenantId;
                _tenantProvider.SetTenant(parsedTenantId);
            }
        }
        var userId = ResolveAuthenticatedUserId();

        if (!tenantId.HasValue || !userId.HasValue)
            return Unauthorized(ApiResponseDto<LoginResponseDto>.Fail("Invalid authentication context."));

        var result = await _authService.RefreshAsync(tenantId.Value, userId.Value, cancellationToken);
        if (result.IsFailure)
            return Unauthorized(ApiResponseDto<LoginResponseDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<LoginResponseDto>.Ok(result.Value));
    }

    [Authorize]
    [HttpPost("logout")]
    public ActionResult<ApiResponseDto<object>> Logout()
    {
        return Ok(ApiResponseDto<object>.Ok(new { loggedOut = true }, "Signed out."));
    }

    private Guid? ResolveAuthenticatedUserId()
    {
        var tenantUserId = _tenantProvider.GetCurrentUserId();
        if (tenantUserId.HasValue && tenantUserId.Value != Guid.Empty)
            return tenantUserId.Value;

        var claim = User.FindFirst("user_id")?.Value ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var parsed) && parsed != Guid.Empty ? parsed : null;
    }
}
