using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Data.Dtos.Users;
using LedgerAI.Api.Modules.TenantAdmin;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.UsersManage)]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    private readonly IUserService _userService;
    private readonly IPermissionService _permissionService;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<UsersController> _logger;

    public UsersController(
        IUserService userService,
        IPermissionService permissionService,
        ITenantProvider tenantProvider,
        ILogger<UsersController> logger)
    {
        _userService = userService;
        _permissionService = permissionService;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<UserDto>>>> GetUsers(
        [FromQuery] string? role,
        [FromQuery] bool? isActive,
        CancellationToken cancellationToken)
    {
        var result = await _userService.GetUsersAsync(role, isActive, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<UserDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<UserDto>>.Ok(mapped));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> GetUserById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _userService.GetUserByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<UserDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<UserDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> CreateUser(
        [FromBody] CreateUserDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _userService.CreateUserAsync(dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/users/{mapped.Id}", ApiResponseDto<UserDto>.Ok(mapped));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> UpdateUser(
        Guid id,
        [FromBody] UpdateUserDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _userService.UpdateUserAsync(
            id,
            dto,
            _tenantProvider.GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserDto>(result.Error!);

        return Ok(ApiResponseDto<UserDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPut("{id:guid}/password")]
    public async Task<ActionResult<ApiResponseDto<object>>> SetUserPassword(
        Guid id,
        [FromBody] SetUserPasswordDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _userService.SetUserPasswordAsync(
            id,
            dto.NewPassword,
            _tenantProvider.GetCurrentUserId(),
            cancellationToken);
        if (result.IsFailure)
            return MapFailure<object>(result.Error!);

        return Ok(ApiResponseDto<object>.Ok(new { passwordUpdated = true }, "User password reset."));
    }

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> DeactivateUser(Guid id, CancellationToken cancellationToken)
    {
        var result = await _userService.DeactivateUserAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserDto>(result.Error!);

        return Ok(ApiResponseDto<UserDto>.Ok(MapToDto(result.Value), "User deactivated."));
    }

    [HttpGet("{id:guid}/permissions")]
    public async Task<ActionResult<ApiResponseDto<UserPermissionsDto>>> GetUserPermissions(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _permissionService.GetUserPermissionsAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserPermissionsDto>(result.Error!);

        return Ok(ApiResponseDto<UserPermissionsDto>.Ok(result.Value));
    }

    [HttpPut("{id:guid}/permissions")]
    public async Task<ActionResult<ApiResponseDto<UserPermissionsDto>>> UpdateUserPermissions(
        Guid id,
        [FromBody] UpdatePermissionsDto dto,
        CancellationToken cancellationToken)
    {
        var actorId = _tenantProvider.GetCurrentUserId();
        var result = await _permissionService.UpdateUserPermissionsAsync(id, dto.Permissions, actorId, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserPermissionsDto>(result.Error!);

        return Ok(ApiResponseDto<UserPermissionsDto>.Ok(result.Value, "User permissions updated."));
    }

    private ActionResult<ApiResponseDto<T>> MapFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));

        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
    }

    private static UserDto MapToDto(User user) => new()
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
}
