using System.Text.Json;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Operations;

/// <summary>
/// Appends immutable AuditLog records inside the caller's active DbContext/transaction,
/// respecting trg_audit_logs_immutable and fk_audit_logs_tenant_user.
/// </summary>
public class AuditLogWriter : IAuditLogWriter
{
    private static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web);

    private readonly LedgerDbContext _context;

    public AuditLogWriter(LedgerDbContext context)
    {
        _context = context;
    }

    public async Task WriteAsync(
        Guid tenantId,
        string actionTaken,
        string entityName,
        Guid? entityId,
        object? oldValues = null,
        object? newValues = null,
        Guid? userId = null,
        string? actorSnapshot = null,
        Guid? correlationId = null,
        CancellationToken cancellationToken = default)
    {
        Guid? resolvedUserId = null;
        var resolvedSnapshot = string.IsNullOrWhiteSpace(actorSnapshot) ? "SYSTEM" : actorSnapshot.Trim();

        if (userId.HasValue && userId.Value != Guid.Empty)
        {
            var user = await _context.Users
                .AsNoTracking()
                .Where(u => u.TenantId == tenantId && u.Id == userId.Value)
                .Select(u => new { u.Id, u.UserCode, u.Role })
                .FirstOrDefaultAsync(cancellationToken);

            if (user is not null)
            {
                resolvedUserId = user.Id;
                if (string.IsNullOrWhiteSpace(actorSnapshot))
                    resolvedSnapshot = $"{user.UserCode} ({user.Role})";
            }
        }

        var log = new AuditLog
        {
            TenantId = tenantId,
            UserId = resolvedUserId,
            ActorSnapshot = resolvedSnapshot.Length > 200 ? resolvedSnapshot[..200] : resolvedSnapshot,
            ActionTaken = actionTaken.Trim(),
            EntityName = entityName.Trim(),
            EntityId = entityId,
            OldValuesJson = oldValues is null ? null : JsonSerializer.Serialize(oldValues, SerializerOptions),
            NewValuesJson = newValues is null ? null : JsonSerializer.Serialize(newValues, SerializerOptions),
            CorrelationId = correlationId
        };

        await _context.AuditLogs.AddAsync(log, cancellationToken);
    }
}
