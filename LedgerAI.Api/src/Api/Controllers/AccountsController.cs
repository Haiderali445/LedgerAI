using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Data.Dtos.Accounts;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.Accounts;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AccountsController : ControllerBase
{
    private readonly IAccountService _accountService;
    private readonly ILogger<AccountsController> _logger;

    public AccountsController(IAccountService accountService, ILogger<AccountsController> logger)
    {
        _accountService = accountService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<AccountDto>>>> GetAccounts(CancellationToken cancellationToken)
    {
        var result = await _accountService.GetAccountsAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<AccountDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<AccountDto>>.Ok(mapped));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> GetAccountById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.GetAccountByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<AccountDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<AccountDto>.Ok(MapToDto(result.Value)));
    }

    [HttpGet("{id:guid}/ledger")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<LedgerEntryDto>>>> GetLedgerEntries(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.GetLedgerEntriesAsync(id, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<LedgerEntryDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<LedgerEntryDto>>.Ok(mapped));
    }

    private static AccountDto MapToDto(Account account) => new()
    {
        Id = account.Id,
        AccountCode = account.AccountCode,
        AccountType = account.AccountType,
        Name = account.Name,
        PhoneNo = account.PhoneNo,
        MobileNo = account.MobileNo,
        CurrentBalance = account.CurrentBalance,
        CreditLimit = account.CreditLimit,
        RiskTier = account.RiskTier,
        IsActive = account.IsActive
    };

    private static LedgerEntryDto MapToDto(LedgerEntry entry) => new()
    {
        Id = entry.Id,
        AccountId = entry.AccountId,
        OrderId = entry.OrderId,
        InvoiceId = entry.InvoiceId,
        EntryType = entry.EntryType,
        Amount = entry.Amount,
        RunningBalance = entry.RunningBalance,
        Notes = entry.Notes,
        CreatedAt = entry.CreatedAt
    };
}
