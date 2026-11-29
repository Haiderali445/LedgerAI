using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Users;

namespace LedgerAI.Api.Modules.TenantAdmin;

public interface IUserService
{
    Task<Result<IReadOnlyList<User>>> GetUsersAsync(
        string? role = null,
        bool? isActive = null,
        CancellationToken cancellationToken = default);

    Task<Result<User>> GetUserByIdAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<User>> CreateUserAsync(CreateUserDto dto, CancellationToken cancellationToken = default);

    Task<Result<User>> UpdateUserAsync(Guid id, UpdateUserDto dto, CancellationToken cancellationToken = default);

    Task<Result<User>> DeactivateUserAsync(Guid id, CancellationToken cancellationToken = default);
}
