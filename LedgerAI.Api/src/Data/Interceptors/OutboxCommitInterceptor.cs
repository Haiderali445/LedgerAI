using System.Data.Common;
using LedgerAI.Api.Communication.Workers;
using LedgerAI.Api.Modules.Operations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace LedgerAI.Api.Data.Interceptors;

/// <summary>
/// Signals OutboxDispatcherWorker only after OutboxEvent inserts are durably committed,
/// preventing the worker from racing uncommitted database transactions.
/// </summary>
public sealed class OutboxCommitInterceptor : DbTransactionInterceptor, ISaveChangesInterceptor
{
    private readonly IOutboxWakeupSignal _wakeupSignal;
    private bool _hasPendingOutboxInSave;
    private bool _hasCommittedOutboxInTransaction;

    public OutboxCommitInterceptor(IOutboxWakeupSignal wakeupSignal)
    {
        _wakeupSignal = wakeupSignal;
    }

    public InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        TrackPendingOutboxEvents(eventData.Context);
        return result;
    }

    public ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        TrackPendingOutboxEvents(eventData.Context);
        return ValueTask.FromResult(result);
    }

    public int SavedChanges(SaveChangesCompletedEventData eventData, int result)
    {
        HandleSavedChanges(eventData.Context);
        return result;
    }

    public ValueTask<int> SavedChangesAsync(
        SaveChangesCompletedEventData eventData,
        int result,
        CancellationToken cancellationToken = default)
    {
        HandleSavedChanges(eventData.Context);
        return ValueTask.FromResult(result);
    }

    public void SaveChangesFailed(DbContextErrorEventData eventData)
    {
        _hasPendingOutboxInSave = false;
    }

    public Task SaveChangesFailedAsync(
        DbContextErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        _hasPendingOutboxInSave = false;
        return Task.CompletedTask;
    }

    public override void TransactionCommitted(DbTransaction transaction, TransactionEndEventData eventData)
    {
        FlushTransactionSignal();
        base.TransactionCommitted(transaction, eventData);
    }

    public override Task TransactionCommittedAsync(
        DbTransaction transaction,
        TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        FlushTransactionSignal();
        return base.TransactionCommittedAsync(transaction, eventData, cancellationToken);
    }

    public override void TransactionRolledBack(DbTransaction transaction, TransactionEndEventData eventData)
    {
        _hasPendingOutboxInSave = false;
        _hasCommittedOutboxInTransaction = false;
        base.TransactionRolledBack(transaction, eventData);
    }

    public override Task TransactionRolledBackAsync(
        DbTransaction transaction,
        TransactionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        _hasPendingOutboxInSave = false;
        _hasCommittedOutboxInTransaction = false;
        return base.TransactionRolledBackAsync(transaction, eventData, cancellationToken);
    }

    public override void TransactionFailed(DbTransaction transaction, TransactionErrorEventData eventData)
    {
        _hasPendingOutboxInSave = false;
        _hasCommittedOutboxInTransaction = false;
        base.TransactionFailed(transaction, eventData);
    }

    public override Task TransactionFailedAsync(
        DbTransaction transaction,
        TransactionErrorEventData eventData,
        CancellationToken cancellationToken = default)
    {
        _hasPendingOutboxInSave = false;
        _hasCommittedOutboxInTransaction = false;
        return base.TransactionFailedAsync(transaction, eventData, cancellationToken);
    }

    private void TrackPendingOutboxEvents(DbContext? context)
    {
        if (context is null)
            return;

        _hasPendingOutboxInSave = context.ChangeTracker
            .Entries<OutboxEvent>()
            .Any(e => e.State == EntityState.Added);
    }

    private void HandleSavedChanges(DbContext? context)
    {
        if (!_hasPendingOutboxInSave)
            return;

        _hasPendingOutboxInSave = false;

        if (context?.Database.CurrentTransaction is null)
            _wakeupSignal.Signal();
        else
            _hasCommittedOutboxInTransaction = true;
    }

    private void FlushTransactionSignal()
    {
        if (!_hasCommittedOutboxInTransaction)
            return;

        _hasCommittedOutboxInTransaction = false;
        _wakeupSignal.Signal();
    }
}
