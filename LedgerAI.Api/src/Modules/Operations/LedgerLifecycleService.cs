using System.Data;
using System.Data.Common;
using System.Globalization;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Accounts;
using LedgerAI.Api.Modules.Accounts;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Npgsql;

namespace LedgerAI.Api.Modules.Operations;

/// <summary>
/// Orchestrates append-only Udhaar Khata ledger postings, single counter-entry reversals,
/// atomic balance updates via fn_apply_account_balance_delta, and FIFO payment allocations.
/// </summary>
public class LedgerLifecycleService : ILedgerLifecycleService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<LedgerLifecycleService> _logger;

    public LedgerLifecycleService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<LedgerLifecycleService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public async Task<Result<LedgerPostingResult>> PostEntryAsync(
        Guid accountId,
        PostLedgerEntryDto dto,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<LedgerPostingResult>("Tenant context is not set.");

        var normalizedEntryType = dto.EntryType?.Trim().ToUpperInvariant() ?? string.Empty;
        if (normalizedEntryType is not ("DEBIT" or "CREDIT"))
            return Result.Failure<LedgerPostingResult>("EntryType must be 'DEBIT' or 'CREDIT'.");

        var roundedAmount = Round4(dto.Amount);
        if (roundedAmount <= 0m)
            return Result.Failure<LedgerPostingResult>("Amount must be greater than 0.");

        var normalizedIdempotencyKey = string.IsNullOrWhiteSpace(dto.IdempotencyKey)
            ? null
            : dto.IdempotencyKey.Trim();

        try
        {
            if (normalizedIdempotencyKey is not null)
            {
                var existingIdempotent = await _context.LedgerEntries
                    .AsNoTracking()
                    .FirstOrDefaultAsync(
                        e => e.TenantId == tenantId.Value && e.IdempotencyKey == normalizedIdempotencyKey,
                        cancellationToken);

                if (existingIdempotent is not null)
                {
                    if (existingIdempotent.AccountId != accountId)
                        return Result.Failure<LedgerPostingResult>("IdempotencyKey already exists for a different account.");

                    return await BuildIdempotentPostingResultAsync(tenantId.Value, accountId, existingIdempotent, cancellationToken);
                }
            }

            var accountExists = await _context.Accounts
                .AsNoTracking()
                .AnyAsync(a => a.TenantId == tenantId.Value && a.Id == accountId && a.IsActive && !a.IsDeleted, cancellationToken);

            if (!accountExists)
                return Result.Failure<LedgerPostingResult>("Active account not found.");

            if (dto.OrderId.HasValue)
            {
                var orderExists = await _context.Orders
                    .AsNoTracking()
                    .AnyAsync(o => o.TenantId == tenantId.Value && o.Id == dto.OrderId.Value, cancellationToken);

                if (!orderExists)
                    return Result.Failure<LedgerPostingResult>("Referenced order not found for this tenant.");
            }

            if (dto.InvoiceId.HasValue)
            {
                var invoiceExists = await _context.Invoices
                    .AsNoTracking()
                    .AnyAsync(i => i.TenantId == tenantId.Value && i.Id == dto.InvoiceId.Value, cancellationToken);

                if (!invoiceExists)
                    return Result.Failure<LedgerPostingResult>("Referenced invoice not found for this tenant.");

                var duplicateInvoiceEntry = await _context.LedgerEntries
                    .AsNoTracking()
                    .AnyAsync(
                        e => e.TenantId == tenantId.Value
                             && e.InvoiceId == dto.InvoiceId.Value
                             && e.EntryType == normalizedEntryType,
                        cancellationToken);

                if (duplicateInvoiceEntry)
                    return Result.Failure<LedgerPostingResult>($"A {normalizedEntryType} ledger entry already exists for this invoice.");
            }

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var balanceDelta = normalizedEntryType == "DEBIT" ? roundedAmount : -roundedAmount;
            var newRunningBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId.Value,
                accountId,
                balanceDelta,
                reservedCreditDelta: 0m,
                enforceCreditLimit: dto.EnforceCreditLimit && normalizedEntryType == "DEBIT",
                cancellationToken);

            var entry = new LedgerEntry
            {
                TenantId = tenantId.Value,
                AccountId = accountId,
                OrderId = dto.OrderId,
                InvoiceId = dto.InvoiceId,
                EntryType = normalizedEntryType,
                Amount = roundedAmount,
                RunningBalance = newRunningBalance,
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
                IdempotencyKey = normalizedIdempotencyKey,
                CreatedBy = createdBy
            };

            await _context.LedgerEntries.AddAsync(entry, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            IReadOnlyList<LedgerAllocation> allocations = Array.Empty<LedgerAllocation>();
            decimal unallocatedCredit = normalizedEntryType == "CREDIT" ? roundedAmount : 0m;

            if (normalizedEntryType == "CREDIT" && dto.AutoAllocateFifo)
            {
                var fifo = await ExecuteFifoAllocationInternalAsync(
                    tenantId.Value,
                    accountId,
                    entry,
                    createdBy,
                    cancellationToken);

                allocations = fifo.Allocations;
                unallocatedCredit = fifo.RemainingUnallocated;
                await _context.SaveChangesAsync(cancellationToken);
            }

            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new LedgerPostingResult
            {
                Entry = entry,
                AccountCurrentBalance = newRunningBalance,
                Allocations = allocations,
                UnallocatedCreditAmount = unallocatedCredit
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error posting ledger entry for account {AccountId} and tenant {TenantId}", accountId, tenantId);
            return Result.Failure<LedgerPostingResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation posting ledger entry for account {AccountId} and tenant {TenantId}", accountId, tenantId);
            return Result.Failure<LedgerPostingResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error posting ledger entry for account {AccountId} and tenant {TenantId}", accountId, tenantId);
            return Result.Failure<LedgerPostingResult>(ex.Message);
        }
    }

    public async Task<Result<LedgerPostingResult>> ReverseEntryAsync(
        Guid accountId,
        Guid entryId,
        ReverseLedgerEntryDto? dto = null,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<LedgerPostingResult>("Tenant context is not set.");

        var normalizedIdempotencyKey = string.IsNullOrWhiteSpace(dto?.IdempotencyKey)
            ? null
            : dto!.IdempotencyKey!.Trim();

        try
        {
            if (normalizedIdempotencyKey is not null)
            {
                var existingIdempotent = await _context.LedgerEntries
                    .AsNoTracking()
                    .FirstOrDefaultAsync(
                        e => e.TenantId == tenantId.Value && e.IdempotencyKey == normalizedIdempotencyKey,
                        cancellationToken);

                if (existingIdempotent is not null)
                {
                    if (existingIdempotent.AccountId != accountId)
                        return Result.Failure<LedgerPostingResult>("IdempotencyKey already exists for a different account.");

                    return await BuildIdempotentPostingResultAsync(tenantId.Value, accountId, existingIdempotent, cancellationToken);
                }
            }

            var original = await _context.LedgerEntries
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    e => e.TenantId == tenantId.Value && e.AccountId == accountId && e.Id == entryId,
                    cancellationToken);

            if (original is null)
                return Result.Failure<LedgerPostingResult>("Ledger entry not found.");

            if (original.ReversesEntryId.HasValue)
                return Result.Failure<LedgerPostingResult>("Cannot reverse a reversal entry.");

            var alreadyReversed = await _context.LedgerEntries
                .AsNoTracking()
                .AnyAsync(
                    e => e.TenantId == tenantId.Value && e.ReversesEntryId == original.Id,
                    cancellationToken);

            if (alreadyReversed)
                return Result.Failure<LedgerPostingResult>("Ledger entry has already been reversed.");

            var hasAllocations = await _context.LedgerAllocations
                .AsNoTracking()
                .AnyAsync(
                    a => a.TenantId == tenantId.Value
                         && (a.DebitEntryId == original.Id || a.CreditEntryId == original.Id),
                    cancellationToken);

            if (hasAllocations)
                return Result.Failure<LedgerPostingResult>("Cannot reverse a ledger entry that already has payment allocations.");

            var counterEntryType = original.EntryType == "DEBIT" ? "CREDIT" : "DEBIT";
            var reversalAmount = Round4(original.Amount);
            var balanceDelta = counterEntryType == "DEBIT" ? reversalAmount : -reversalAmount;

            Guid? reversalInvoiceId = original.InvoiceId;
            if (reversalInvoiceId.HasValue)
            {
                var invoiceEntryExists = await _context.LedgerEntries
                    .AsNoTracking()
                    .AnyAsync(
                        e => e.TenantId == tenantId.Value
                             && e.InvoiceId == reversalInvoiceId.Value
                             && e.EntryType == counterEntryType,
                        cancellationToken);

                if (invoiceEntryExists)
                    reversalInvoiceId = null;
            }

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var newRunningBalance = await ApplyAccountBalanceDeltaAsync(
                tenantId.Value,
                accountId,
                balanceDelta,
                reservedCreditDelta: 0m,
                enforceCreditLimit: false,
                cancellationToken);

            var reversalEntry = new LedgerEntry
            {
                TenantId = tenantId.Value,
                AccountId = accountId,
                OrderId = original.OrderId,
                InvoiceId = reversalInvoiceId,
                EntryType = counterEntryType,
                Amount = reversalAmount,
                RunningBalance = newRunningBalance,
                Notes = string.IsNullOrWhiteSpace(dto?.Notes)
                    ? $"Reversal of ledger entry {original.Id}"
                    : dto!.Notes!.Trim(),
                IdempotencyKey = normalizedIdempotencyKey,
                ReversesEntryId = original.Id,
                CreatedBy = createdBy
            };

            await _context.LedgerEntries.AddAsync(reversalEntry, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "LEDGER_ENTRY_REVERSED",
                "LedgerEntry",
                reversalEntry.Id,
                oldValues: new { OriginalEntryId = original.Id, original.EntryType, original.Amount },
                newValues: new { ReversalEntryId = reversalEntry.Id, reversalEntry.EntryType, reversalEntry.Amount, RunningBalance = newRunningBalance },
                userId: createdBy,
                cancellationToken: cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new LedgerPostingResult
            {
                Entry = reversalEntry,
                AccountCurrentBalance = newRunningBalance,
                Allocations = Array.Empty<LedgerAllocation>(),
                UnallocatedCreditAmount = 0m
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error reversing ledger entry {EntryId} for tenant {TenantId}", entryId, tenantId);
            return Result.Failure<LedgerPostingResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation reversing ledger entry {EntryId} for tenant {TenantId}", entryId, tenantId);
            return Result.Failure<LedgerPostingResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error reversing ledger entry {EntryId} for tenant {TenantId}", entryId, tenantId);
            return Result.Failure<LedgerPostingResult>(ex.Message);
        }
    }

    public async Task<Result<FifoAllocationResult>> AllocatePaymentFifoAsync(
        Guid accountId,
        Guid creditEntryId,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<FifoAllocationResult>("Tenant context is not set.");

        try
        {
            var creditEntry = await _context.LedgerEntries
                .AsNoTracking()
                .FirstOrDefaultAsync(
                    e => e.TenantId == tenantId.Value && e.AccountId == accountId && e.Id == creditEntryId,
                    cancellationToken);

            if (creditEntry is null)
                return Result.Failure<FifoAllocationResult>("Credit ledger entry not found.");

            if (creditEntry.EntryType != "CREDIT")
                return Result.Failure<FifoAllocationResult>("FIFO allocation requires a CREDIT ledger entry.");

            if (creditEntry.ReversesEntryId.HasValue)
                return Result.Failure<FifoAllocationResult>("Cannot allocate a reversal ledger entry.");

            var creditWasReversed = await _context.LedgerEntries
                .AsNoTracking()
                .AnyAsync(
                    e => e.TenantId == tenantId.Value && e.ReversesEntryId == creditEntry.Id,
                    cancellationToken);

            if (creditWasReversed)
                return Result.Failure<FifoAllocationResult>("Cannot allocate a reversed credit entry.");

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var fifo = await ExecuteFifoAllocationInternalAsync(
                tenantId.Value,
                accountId,
                creditEntry,
                createdBy,
                cancellationToken);

            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(fifo);
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error allocating FIFO payment {CreditEntryId} for tenant {TenantId}", creditEntryId, tenantId);
            return Result.Failure<FifoAllocationResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation allocating FIFO payment {CreditEntryId} for tenant {TenantId}", creditEntryId, tenantId);
            return Result.Failure<FifoAllocationResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error allocating FIFO payment {CreditEntryId} for tenant {TenantId}", creditEntryId, tenantId);
            return Result.Failure<FifoAllocationResult>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<LedgerAllocation>>> GetAllocationsAsync(
        Guid accountId,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<LedgerAllocation>>("Tenant context is not set.");

        try
        {
            var allocations = await _context.LedgerAllocations
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId.Value && a.AccountId == accountId)
                .OrderByDescending(a => a.CreatedAt)
                .Take(500)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<LedgerAllocation>>(allocations);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving ledger allocations for account {AccountId} and tenant {TenantId}", accountId, tenantId);
            return Result.Failure<IReadOnlyList<LedgerAllocation>>(ex.Message);
        }
    }

    private async Task<FifoAllocationResult> ExecuteFifoAllocationInternalAsync(
        Guid tenantId,
        Guid accountId,
        LedgerEntry creditEntry,
        Guid? createdBy,
        CancellationToken cancellationToken)
    {
        var creditAlreadyAllocated = Round4(
            await _context.LedgerAllocations
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId && a.CreditEntryId == creditEntry.Id)
                .SumAsync(a => (decimal?)a.Amount, cancellationToken) ?? 0m);

        var remainingPayment = Round4(creditEntry.Amount - creditAlreadyAllocated);
        if (remainingPayment <= 0m)
        {
            return new FifoAllocationResult
            {
                CreditEntryId = creditEntry.Id,
                TotalAllocated = 0m,
                RemainingUnallocated = 0m,
                Allocations = Array.Empty<LedgerAllocation>()
            };
        }

        var reversedEntryIds = _context.LedgerEntries
            .Where(r => r.TenantId == tenantId && r.AccountId == accountId && r.ReversesEntryId != null)
            .Select(r => r.ReversesEntryId!.Value);

        var candidateDebits = await _context.LedgerEntries
            .AsNoTracking()
            .Where(e => e.TenantId == tenantId
                        && e.AccountId == accountId
                        && e.EntryType == "DEBIT"
                        && e.ReversesEntryId == null
                        && !reversedEntryIds.Contains(e.Id))
            .OrderBy(e => e.CreatedAt)
            .ThenBy(e => e.Id)
            .ToListAsync(cancellationToken);

        if (candidateDebits.Count == 0)
        {
            return new FifoAllocationResult
            {
                CreditEntryId = creditEntry.Id,
                TotalAllocated = 0m,
                RemainingUnallocated = remainingPayment,
                Allocations = Array.Empty<LedgerAllocation>()
            };
        }

        var debitIds = candidateDebits.Select(d => d.Id).ToList();
        var allocatedByDebit = await _context.LedgerAllocations
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId && debitIds.Contains(a.DebitEntryId))
            .GroupBy(a => a.DebitEntryId)
            .Select(g => new { DebitEntryId = g.Key, Total = g.Sum(x => x.Amount) })
            .ToDictionaryAsync(x => x.DebitEntryId, x => Round4(x.Total), cancellationToken);

        var existingPairsForCredit = (await _context.LedgerAllocations
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.CreditEntryId == creditEntry.Id)
            .Select(a => a.DebitEntryId)
            .ToListAsync(cancellationToken))
            .ToHashSet();

        var invoiceIds = candidateDebits
            .Where(d => d.InvoiceId.HasValue)
            .Select(d => d.InvoiceId!.Value)
            .Distinct()
            .ToList();

        var trackedInvoices = invoiceIds.Count == 0
            ? new Dictionary<Guid, Invoicing.Invoice>()
            : await _context.Invoices
                .Where(i => i.TenantId == tenantId && invoiceIds.Contains(i.Id))
                .ToDictionaryAsync(i => i.Id, cancellationToken);

        var createdAllocations = new List<LedgerAllocation>();

        foreach (var debit in candidateDebits)
        {
            if (remainingPayment <= 0m)
                break;

            if (existingPairsForCredit.Contains(debit.Id))
                continue;

            var alreadyAllocated = allocatedByDebit.GetValueOrDefault(debit.Id, 0m);
            var openDebit = Round4(debit.Amount - alreadyAllocated);
            if (openDebit <= 0m)
                continue;

            var allocAmount = Round4(Math.Min(remainingPayment, openDebit));
            if (allocAmount <= 0m)
                continue;

            var allocation = new LedgerAllocation
            {
                TenantId = tenantId,
                AccountId = accountId,
                DebitEntryId = debit.Id,
                CreditEntryId = creditEntry.Id,
                Amount = allocAmount,
                CreatedBy = createdBy
            };

            await _context.LedgerAllocations.AddAsync(allocation, cancellationToken);
            createdAllocations.Add(allocation);

            if (debit.InvoiceId.HasValue && trackedInvoices.TryGetValue(debit.InvoiceId.Value, out var invoice))
            {
                var updatedPaid = Round4(invoice.AmountPaid + allocAmount);
                if (updatedPaid >= invoice.GrandTotal)
                {
                    invoice.AmountPaid = Round4(invoice.GrandTotal);
                    invoice.InvoiceStatus = "PAID";
                }
                else if (updatedPaid > 0m)
                {
                    invoice.AmountPaid = updatedPaid;
                    invoice.InvoiceStatus = "PARTIALLY_PAID";
                }
                else
                {
                    invoice.AmountPaid = 0m;
                    invoice.InvoiceStatus = "ISSUED";
                }
            }

            remainingPayment = Round4(remainingPayment - allocAmount);
        }

        return new FifoAllocationResult
        {
            CreditEntryId = creditEntry.Id,
            TotalAllocated = Round4(createdAllocations.Sum(a => a.Amount)),
            RemainingUnallocated = remainingPayment,
            Allocations = createdAllocations
        };
    }

    private async Task<Result<LedgerPostingResult>> BuildIdempotentPostingResultAsync(
        Guid tenantId,
        Guid accountId,
        LedgerEntry existingEntry,
        CancellationToken cancellationToken)
    {
        var currentBalance = await _context.Accounts
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId && a.Id == accountId)
            .Select(a => a.CurrentBalance)
            .FirstOrDefaultAsync(cancellationToken);

        var allocations = await _context.LedgerAllocations
            .AsNoTracking()
            .Where(a => a.TenantId == tenantId
                        && (a.CreditEntryId == existingEntry.Id || a.DebitEntryId == existingEntry.Id))
            .OrderBy(a => a.CreatedAt)
            .ToListAsync(cancellationToken);

        var unallocatedCredit = existingEntry.EntryType == "CREDIT"
            ? Round4(Math.Max(0m, existingEntry.Amount - allocations.Where(a => a.CreditEntryId == existingEntry.Id).Sum(a => a.Amount)))
            : 0m;

        return Result.Success(new LedgerPostingResult
        {
            Entry = existingEntry,
            AccountCurrentBalance = Round4(currentBalance),
            Allocations = allocations,
            UnallocatedCreditAmount = unallocatedCredit
        });
    }

    private async Task<decimal> ApplyAccountBalanceDeltaAsync(
        Guid tenantId,
        Guid accountId,
        decimal balanceDelta,
        decimal reservedCreditDelta,
        bool enforceCreditLimit,
        CancellationToken cancellationToken)
    {
        var connection = _context.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
            await connection.OpenAsync(cancellationToken);

        await using var command = connection.CreateCommand();
        command.CommandText = """
            SELECT fn_apply_account_balance_delta(
                @p_tenant_id,
                @p_account_id,
                @p_balance_delta,
                @p_reserved_credit_delta,
                @p_enforce_credit_limit
            )
            """;

        if (_context.Database.CurrentTransaction is { } currentTx)
            command.Transaction = currentTx.GetDbTransaction();

        AddParameter(command, "@p_tenant_id", tenantId);
        AddParameter(command, "@p_account_id", accountId);
        AddParameter(command, "@p_balance_delta", Round4(balanceDelta));
        AddParameter(command, "@p_reserved_credit_delta", Round4(reservedCreditDelta));
        AddParameter(command, "@p_enforce_credit_limit", enforceCreditLimit);

        var result = await command.ExecuteScalarAsync(cancellationToken);
        return Round4(Convert.ToDecimal(result, CultureInfo.InvariantCulture));
    }

    private static void AddParameter(DbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }

    private static decimal Round4(decimal value) =>
        Math.Round(value, 4, MidpointRounding.AwayFromZero);

    private static string MapPostgresError(PostgresException pg) =>
        pg.SqlState switch
        {
            "23505" => "Duplicate ledger entry, reversal, idempotency key, or allocation.",
            "23503" => "Referenced tenant, account, order, invoice, or ledger entry does not exist.",
            "23514" => "Ledger data violates a database check constraint.",
            _ => pg.MessageText
        };

    private static string MapDbConstraintError(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg
            ? MapPostgresError(pg)
            : ex.Message;
}
