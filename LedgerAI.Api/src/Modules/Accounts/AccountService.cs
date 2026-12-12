using System.Text.Json;
using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;
using Npgsql;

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

    public async Task<Result<IReadOnlyList<Account>>> GetAccountsAsync(
        Core.Enums.AccountType? accountType = null,
        bool? isActive = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Account>>("Tenant context is not set.");

        try
        {
            var query = _context.Accounts
                .AsNoTracking()
                .Where(a => a.TenantId == tenantId.Value && !a.IsDeleted);

            if (accountType.HasValue)
                query = query.Where(a => a.AccountType == accountType.Value);

            if (isActive.HasValue)
                query = query.Where(a => a.IsActive == isActive.Value);

            var accounts = await query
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

        var validationError = ValidateAccountInput(account);
        if (validationError is not null)
            return Result.Failure<Account>(validationError);

        var normalizedCode = account.AccountCode.Trim();

        try
        {
            var duplicate = await _context.Accounts
                .AsNoTracking()
                .AnyAsync(a => a.TenantId == tenantId.Value && a.AccountCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Account>($"Account code '{normalizedCode}' already exists for this tenant.");

            account.TenantId = tenantId.Value;
            account.AccountCode = normalizedCode;
            account.Name = account.Name.Trim();
            account.IsDeleted = false;
            var roundedOpening = Math.Round(Math.Abs(account.OpeningBalance), 4, MidpointRounding.AwayFromZero);
            var normalizedBalanceType = string.IsNullOrWhiteSpace(account.OpeningBalanceType)
                ? null
                : account.OpeningBalanceType.Trim().ToUpperInvariant();
            account.OpeningBalance = roundedOpening;
            account.OpeningBalanceType = normalizedBalanceType;
            account.CurrentBalance = normalizedBalanceType == "CR" ? -roundedOpening : roundedOpening;
            account.ReservedCredit = 0m;

            await _context.Accounts.AddAsync(account, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(account);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation creating account {AccountCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Account>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating account {AccountCode} for tenant {TenantId}", normalizedCode, tenantId);
            return Result.Failure<Account>(ex.Message);
        }
    }

    public async Task<Result<Account>> UpdateAccountAsync(
        Guid id,
        Account account,
        Guid? modifiedBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Account>("Tenant context is not set.");

        var validationError = ValidateAccountInput(account);
        if (validationError is not null)
            return Result.Failure<Account>(validationError);

        var normalizedCode = account.AccountCode.Trim();

        try
        {
            var existing = await _context.Accounts
                .FirstOrDefaultAsync(a => a.TenantId == tenantId.Value && a.Id == id && !a.IsDeleted, cancellationToken);

            if (existing is null)
                return Result.Failure<Account>("Account not found.");

            var duplicate = await _context.Accounts
                .AsNoTracking()
                .AnyAsync(a => a.TenantId == tenantId.Value && a.Id != id && a.AccountCode.ToLower() == normalizedCode.ToLower(), cancellationToken);

            if (duplicate)
                return Result.Failure<Account>($"Account code '{normalizedCode}' already exists for this tenant.");

            existing.AccountCode = normalizedCode;
            existing.AccountType = account.AccountType;
            existing.SubCategory = account.SubCategory;
            existing.Name = account.Name.Trim();
            existing.CnicNo = account.CnicNo;
            existing.PhoneNo = account.PhoneNo;
            existing.MobileNo = account.MobileNo;
            existing.WhatsAppWamidRef = account.WhatsAppWamidRef;
            existing.Email = account.Email;
            existing.NtnNo = account.NtnNo;
            existing.StrnNo = account.StrnNo;
            existing.IbanNo = account.IbanNo;
            existing.BankAccountNo = account.BankAccountNo;
            existing.ContactPerson = account.ContactPerson;
            existing.CpContactNo = account.CpContactNo;
            existing.Address = account.Address;
            existing.BusinessAddress = account.BusinessAddress;
            existing.Remarks = account.Remarks;
            existing.CreditLimit = account.CreditLimit;
            existing.RiskTier = account.RiskTier;
            existing.IsActive = account.IsActive;
            existing.MetadataJson = account.MetadataJson;
            existing.ModifiedBy = modifiedBy;
            existing.ModifiedAt = DateTimeOffset.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation updating account {AccountId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Account>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error updating account {AccountId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Account>(ex.Message);
        }
    }

    public async Task<Result<Account>> SoftDeleteAccountAsync(
        Guid id,
        Guid? modifiedBy = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Account>("Tenant context is not set.");

        try
        {
            var existing = await _context.Accounts
                .FirstOrDefaultAsync(a => a.TenantId == tenantId.Value && a.Id == id && !a.IsDeleted, cancellationToken);

            if (existing is null)
                return Result.Failure<Account>("Account not found.");

            existing.IsDeleted = true;
            existing.IsActive = false;
            existing.ModifiedBy = modifiedBy;
            existing.ModifiedAt = DateTimeOffset.UtcNow;

            await _context.SaveChangesAsync(cancellationToken);
            return Result.Success(existing);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error soft-deleting account {AccountId} for tenant {TenantId}", id, tenantId);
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

    private static string? ValidateAccountInput(Account account)
    {
        if (string.IsNullOrWhiteSpace(account.AccountCode) || string.IsNullOrWhiteSpace(account.Name))
            return "AccountCode and Name are required.";

        if (!Enum.IsDefined(account.AccountType))
            return "Invalid AccountType. Allowed values: Customer, Supplier, Bank, Cash, Expense, Transporter, Investor.";

        if (!Enum.IsDefined(account.RiskTier))
            return "Invalid RiskTier. Allowed values: Low, Medium, High, Critical.";

        if (account.CreditLimit < 0)
            return "CreditLimit cannot be negative.";

        if (!IsValidJson(account.MetadataJson))
            return "MetadataJson must be valid JSON.";

        return null;
    }

    private static bool IsValidJson(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return false;

        try
        {
            using var _ = JsonDocument.Parse(json);
            return true;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static string MapDbConstraintError(DbUpdateException ex)
    {
        if (ex.InnerException is PostgresException pg)
        {
            return pg.SqlState switch
            {
                "23505" => "An account with the same account code already exists for this tenant.",
                "23503" => "Referenced entity does not exist or cannot be modified due to existing references.",
                "23514" => "Account data violates a database check constraint.",
                _ => pg.MessageText
            };
        }

        return ex.Message;
    }
}
