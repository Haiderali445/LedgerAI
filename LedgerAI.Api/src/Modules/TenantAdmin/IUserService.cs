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

    Task<Result<User>> UpdateUserAsync(
        Guid id,
        UpdateUserDto dto,
        Guid? actorId,
        CancellationToken cancellationToken = default);

    Task<Result<User>> SetUserPasswordAsync(
        Guid id,
        string newPassword,
        Guid? actorId,
        CancellationToken cancellationToken = default);

    Task<Result<User>> DeactivateUserAsync(Guid id, CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<User>>> GetPlatformCompanyUsersAsync(
        Guid companyId,
        CancellationToken cancellationToken = default);

    Task<Result<User>> GetPlatformCompanyUserAsync(
        Guid companyId,
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<Result<User>> CreatePlatformCompanyUserAsync(
        Guid companyId,
        CreateUserDto dto,
        CancellationToken cancellationToken = default);

    Task<Result<User>> ResetPlatformCompanyUserPasswordAsync(
        Guid companyId,
        Guid userId,
        string newPassword,
        Guid? actorId,
        CancellationToken cancellationToken = default);
}
