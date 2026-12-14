using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Auth;

namespace LedgerAI.Api.Modules.TenantAdmin;

public interface IAuthService
{
    Task<Result<LoginResponseDto>> LoginAsync(
        LoginRequestDto dto,
        Guid? headerTenantId = null,
        CancellationToken cancellationToken = default);

    Task<Result<bool>> ChangePasswordAsync(
        Guid tenantId,
        Guid userId,
        string currentPassword,
        string newPassword,
        CancellationToken cancellationToken = default);

    Task<Result<AuthUserDto>> GetMeAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken cancellationToken = default);

    Task<Result<LoginResponseDto>> RefreshAsync(
        Guid tenantId,
        Guid userId,
        CancellationToken cancellationToken = default);
}
