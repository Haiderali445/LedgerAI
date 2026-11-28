using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Accounts;

public class AccountService : IAccountService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<AccountService> _logger;

    public AccountService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<AccountService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyList<Account>>> GetAccountsAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Account>>("Tenant context is not set.");

        try
        {
            var accounts = await _context.Accounts
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId.Value && !a.IsDeleted)
                .OrderBy(a => a.Name)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Account>>(accounts);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving accounts for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Account>>(ex.Message);
        }
    }

    public async Task<Result<Account>> GetAccountByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Account>("Tenant context is not set.");

        try
        {
            var account = await _context.Accounts
                .AsNoTracking()
                .FirstOrDefaultAsync(a => a.TenantId == tenantId.Value && a.Id == id && !a.IsDeleted, cancellationToken);

            return account is null
                ? Result.Failure<Account>("Account not found.")
                : Result.Success(account);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving account {AccountId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Account>(ex.Message);
        }
    }

    public async Task<Result<Account>> CreateAccountAsync(Account account, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Account>("Tenant context is not set.");

        try
        {
            account.TenantId = tenantId.Value;

            await _context.Accounts.AddAsync(account, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(account);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating account {AccountCode} for tenant {TenantId}", account.AccountCode, tenantId);
            return Result.Failure<Account>(ex.Message);
        }
    }

    public async Task<Result<IReadOnlyList<LedgerEntry>>> GetLedgerEntriesAsync(Guid accountId, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<LedgerEntry>>("Tenant context is not set.");

        try
        {
            var entries = await _context.LedgerEntries
                .AsNoTracking()
                .Where(e => e.TenantId == tenantId.Value && e.AccountId == accountId)
                .OrderByDescending(e => e.CreatedAt)
                .Take(500)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<LedgerEntry>>(entries);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving ledger entries for account {AccountId} and tenant {TenantId}", accountId, tenantId);
            return Result.Failure<IReadOnlyList<LedgerEntry>>(ex.Message);
        }
    }
}
