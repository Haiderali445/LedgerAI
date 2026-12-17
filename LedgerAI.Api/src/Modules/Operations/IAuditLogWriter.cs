namespace LedgerAI.Api.Modules.Operations;

public interface IAuditLogWriter
{
    Task WriteAsync(
        Guid tenantId,
        string actionTaken,
        string entityName,
        Guid? entityId,
        object? oldValues = null,
        object? newValues = null,
        Guid? userId = null,
        string? actorSnapshot = null,
        Guid? correlationId = null,
        CancellationToken cancellationToken = default);
}
