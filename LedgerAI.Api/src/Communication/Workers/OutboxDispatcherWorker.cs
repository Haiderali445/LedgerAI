using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Communication.Workers;

public class OutboxDispatcherWorker : BackgroundService
{
    private const int BatchSize = 20;
    private const int MaxAttempts = 5;
    private const int MaxErrorLength = 1000;
    private static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan LockTimeout = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan RetryBackoff = TimeSpan.FromMinutes(1);
    private static readonly Guid WorkerTenantId = Guid.Parse("11111111-1111-4111-8111-111111111111");

    private readonly IServiceScopeFactory _serviceScopeFactory;
    private readonly IOutboxWakeupSignal _wakeupSignal;
    private readonly ILogger<OutboxDispatcherWorker> _logger;

    public OutboxDispatcherWorker(
        IServiceScopeFactory serviceScopeFactory,
        IOutboxWakeupSignal wakeupSignal,
        ILogger<OutboxDispatcherWorker> logger)
    {
        _serviceScopeFactory = serviceScopeFactory;
        _wakeupSignal = wakeupSignal;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        _logger.LogInformation("OutboxDispatcherWorker started (fallback interval: {PollSeconds}s)", PollInterval.TotalSeconds);

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                int fetchedCount;
                do
                {
                    fetchedCount = await ProcessPendingEventsAsync(stoppingToken);
                }
                while (fetchedCount == BatchSize && !stoppingToken.IsCancellationRequested);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception exception)
            {
                _logger.LogError(exception, "OutboxDispatcherWorker polling cycle failed");
            }

            try
            {
                await _wakeupSignal.WaitAsync(PollInterval, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }

        _logger.LogInformation("OutboxDispatcherWorker stopped");
    }

    private async Task<int> ProcessPendingEventsAsync(CancellationToken stoppingToken)
    {
        using var scope = _serviceScopeFactory.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<LedgerDbContext>();
        var tenantContext = scope.ServiceProvider.GetRequiredService<TenantContext>();

        tenantContext.SetTenant(WorkerTenantId);

        var now = DateTimeOffset.UtcNow;
        var lockExpiry = now.Subtract(LockTimeout);

        var pendingEvents = await dbContext.OutboxEvents
            .Where(e => e.ProcessedAt == null
                        && e.AttemptCount < MaxAttempts
                        && e.AvailableAt <= now
                        && (e.LockedAt == null || e.LockedAt < lockExpiry))
            .OrderBy(e => e.AvailableAt)
            .Take(BatchSize)
            .ToListAsync(stoppingToken);

        if (pendingEvents.Count == 0)
        {
            return 0;
        }

        var processedCount = 0;

        foreach (var outboxEvent in pendingEvents)
        {
            stoppingToken.ThrowIfCancellationRequested();

            if (await DispatchSingleEventAsync(dbContext, tenantContext, outboxEvent, stoppingToken))
            {
                processedCount++;
            }
        }

        _logger.LogDebug("Processed {Count} of {Total} outbox events", processedCount, pendingEvents.Count);
        return pendingEvents.Count;
    }

    private async Task<bool> DispatchSingleEventAsync(
        LedgerDbContext dbContext,
        TenantContext tenantContext,
        OutboxEvent outboxEvent,
        CancellationToken stoppingToken)
    {
        tenantContext.SetTenant(outboxEvent.TenantId);

        await using var transaction = await dbContext.Database.BeginTransactionAsync(stoppingToken);

        try
        {
            await ApplyTenantSessionConfigAsync(dbContext, outboxEvent.TenantId, stoppingToken);

            outboxEvent.LockedAt = DateTimeOffset.UtcNow;
            outboxEvent.AttemptCount++;
            await dbContext.SaveChangesAsync(stoppingToken);

            _logger.LogInformation(
                "Dispatching outbox event {EventId} of type {EventType} for tenant {TenantId} (attempt {Attempt}/{MaxAttempts})",
                outboxEvent.Id,
                outboxEvent.EventType,
                outboxEvent.TenantId,
                outboxEvent.AttemptCount,
                MaxAttempts);

            // Wire downstream handlers (WhatsAppClient, SignalR hub, etc.) here as communication flows are completed.
            outboxEvent.ProcessedAt = DateTimeOffset.UtcNow;
            outboxEvent.LockedAt = null;
            outboxEvent.LastError = null;

            await dbContext.SaveChangesAsync(stoppingToken);
            await transaction.CommitAsync(stoppingToken);
            return true;
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            await RollbackSafelyAsync(transaction);
            throw;
        }
        catch (Exception ex)
        {
            await RollbackSafelyAsync(transaction);
            await RecordFailureAsync(dbContext, tenantContext, outboxEvent, ex, stoppingToken);
            return false;
        }
    }

    private async Task RecordFailureAsync(
        LedgerDbContext dbContext,
        TenantContext tenantContext,
        OutboxEvent outboxEvent,
        Exception exception,
        CancellationToken stoppingToken)
    {
        _logger.LogError(
            exception,
            "Failed to dispatch outbox event {EventId} on attempt {Attempt}/{MaxAttempts}",
            outboxEvent.Id,
            outboxEvent.AttemptCount,
            MaxAttempts);

        tenantContext.SetTenant(outboxEvent.TenantId);

        await using var retryTransaction = await dbContext.Database.BeginTransactionAsync(stoppingToken);
        try
        {
            await ApplyTenantSessionConfigAsync(dbContext, outboxEvent.TenantId, stoppingToken);

            outboxEvent.LockedAt = null;
            outboxEvent.LastError = TruncateError(exception.Message);

            if (outboxEvent.AttemptCount < MaxAttempts)
            {
                outboxEvent.AvailableAt = DateTimeOffset.UtcNow.Add(RetryBackoff);
            }

            await dbContext.SaveChangesAsync(stoppingToken);
            await retryTransaction.CommitAsync(stoppingToken);
        }
        catch
        {
            await RollbackSafelyAsync(retryTransaction);
            throw;
        }
    }

    private static Task ApplyTenantSessionConfigAsync(
        LedgerDbContext dbContext,
        Guid tenantId,
        CancellationToken stoppingToken)
    {
        return dbContext.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT set_config('app.current_tenant', {tenantId.ToString()}, true)",
            stoppingToken);
    }

    private static string TruncateError(string? message)
    {
        if (string.IsNullOrWhiteSpace(message))
        {
            return "Unknown outbox dispatch error.";
        }

        return message.Length > MaxErrorLength
            ? message[..MaxErrorLength]
            : message;
    }

    private static async Task RollbackSafelyAsync(Microsoft.EntityFrameworkCore.Storage.IDbContextTransaction transaction)
    {
        try
        {
            await transaction.RollbackAsync(CancellationToken.None);
        }
        catch
        {
            // Ignore rollback errors if the connection or transaction is already faulted/closed.
        }
    }
}