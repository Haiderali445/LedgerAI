using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Users;
using LedgerAI.Api.Modules.TenantAdmin;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class UsersController : ControllerBase
{
    private readonly IUserService _userService;
    private readonly ILogger<UsersController> _logger;

    public UsersController(IUserService userService, ILogger<UsersController> logger)
    {
        _userService = userService;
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
        var result = await _userService.UpdateUserAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserDto>(result.Error!);

        return Ok(ApiResponseDto<UserDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<UserDto>>> DeactivateUser(Guid id, CancellationToken cancellationToken)
    {
        var result = await _userService.DeactivateUserAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<UserDto>(result.Error!);

        return Ok(ApiResponseDto<UserDto>.Ok(MapToDto(result.Value), "User deactivated."));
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
