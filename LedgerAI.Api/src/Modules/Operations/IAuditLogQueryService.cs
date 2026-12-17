using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Operations;

namespace LedgerAI.Api.Modules.Operations;

public interface IAuditLogQueryService
{
    Task<Result<IReadOnlyList<AuditLogDto>>> GetLogsAsync(
        string? search,
        DateTimeOffset? from,
        DateTimeOffset? to,
        int? limit,
        CancellationToken cancellationToken = default);
}
