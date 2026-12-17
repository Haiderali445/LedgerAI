using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Operations;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Operations;

public class AuditLogQueryService : IAuditLogQueryService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;

    public AuditLogQueryService(LedgerDbContext context, ITenantProvider tenantProvider)
    {
        _context = context;
        _tenantProvider = tenantProvider;
    }

    public async Task<Result<IReadOnlyList<AuditLogDto>>> GetLogsAsync(
        string? search,
        DateTimeOffset? from,
        DateTimeOffset? to,
        int? limit,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<AuditLogDto>>("Tenant context is not set.");
        if (from.HasValue && to.HasValue && from.Value > to.Value)
            return Result.Failure<IReadOnlyList<AuditLogDto>>("The start date must be before the end date.");

        var query = _context.AuditLogs
            .AsNoTracking()
            .Where(log => log.TenantId == tenantId.Value);

        if (from.HasValue)
            query = query.Where(log => log.CreatedAt >= from.Value);
        if (to.HasValue)
            query = query.Where(log => log.CreatedAt <= to.Value);
        if (!string.IsNullOrWhiteSpace(search))
        {
            var value = search.Trim();
            var pattern = $"%{value}%";
            if (Guid.TryParse(value, out var searchedId))
                query = query.Where(log =>
                    EF.Functions.ILike(log.ActionTaken, pattern) ||
                    EF.Functions.ILike(log.EntityName, pattern) ||
                    EF.Functions.ILike(log.ActorSnapshot, pattern) ||
                    log.CorrelationId == searchedId ||
                    log.EntityId == searchedId ||
                    log.Id == searchedId);
            else
                query = query.Where(log =>
                    EF.Functions.ILike(log.ActionTaken, pattern) ||
                    EF.Functions.ILike(log.EntityName, pattern) ||
                    EF.Functions.ILike(log.ActorSnapshot, pattern));
        }

        var result = await query
            .OrderByDescending(log => log.CreatedAt)
            .Take(Math.Clamp(limit ?? 100, 1, 200))
            .Select(log => new AuditLogDto
            {
                Id = log.Id,
                UserId = log.UserId,
                ActorSnapshot = log.ActorSnapshot,
                ActionTaken = log.ActionTaken,
                EntityName = log.EntityName,
                EntityId = log.EntityId,
                OldValuesJson = log.OldValuesJson,
                NewValuesJson = log.NewValuesJson,
                CorrelationId = log.CorrelationId,
                CreatedAt = log.CreatedAt
            })
            .ToListAsync(cancellationToken);

        return Result.Success<IReadOnlyList<AuditLogDto>>(result);
    }
}
