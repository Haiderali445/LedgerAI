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

    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> CreateAccount(
        [FromBody] CreateAccountDto dto,
        CancellationToken cancellationToken)
    {
        var account = new Account
        {
            AccountCode = dto.AccountCode,
            AccountType = dto.AccountType,
            SubCategory = dto.SubCategory,
            Name = dto.Name,
            CnicNo = dto.CnicNo,
            PhoneNo = dto.PhoneNo,
            MobileNo = dto.MobileNo,
            WhatsAppWamidRef = dto.WhatsAppWamidRef,
            Email = dto.Email,
            NtnNo = dto.NtnNo,
            StrnNo = dto.StrnNo,
            IbanNo = dto.IbanNo,
            BankAccountNo = dto.BankAccountNo,
            ContactPerson = dto.ContactPerson,
            CpContactNo = dto.CpContactNo,
            Address = dto.Address,
            BusinessAddress = dto.BusinessAddress,
            Remarks = dto.Remarks,
            OpeningBalance = dto.OpeningBalance,
            OpeningBalanceType = dto.OpeningBalanceType,
            CreditLimit = dto.CreditLimit,
            RiskTier = dto.RiskTier,
            IsActive = dto.IsActive,
            MetadataJson = string.IsNullOrWhiteSpace(dto.MetadataJson) ? "{}" : dto.MetadataJson,
            CreatedBy = GetCurrentUserId()
        };

        var result = await _accountService.CreateAccountAsync(account, cancellationToken);
        if (result.IsFailure)
            return MapFailure<AccountDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/accounts/{mapped.Id}", ApiResponseDto<AccountDto>.Ok(mapped));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> UpdateAccount(
        Guid id,
        [FromBody] UpdateAccountDto dto,
        CancellationToken cancellationToken)
    {
        var account = new Account
        {
            AccountCode = dto.AccountCode,
            AccountType = dto.AccountType,
            SubCategory = dto.SubCategory,
            Name = dto.Name,
            CnicNo = dto.CnicNo,
            PhoneNo = dto.PhoneNo,
            MobileNo = dto.MobileNo,
            WhatsAppWamidRef = dto.WhatsAppWamidRef,
            Email = dto.Email,
            NtnNo = dto.NtnNo,
            StrnNo = dto.StrnNo,
            IbanNo = dto.IbanNo,
            BankAccountNo = dto.BankAccountNo,
            ContactPerson = dto.ContactPerson,
            CpContactNo = dto.CpContactNo,
            Address = dto.Address,
            BusinessAddress = dto.BusinessAddress,
            Remarks = dto.Remarks,
            CreditLimit = dto.CreditLimit,
            RiskTier = dto.RiskTier,
            IsActive = dto.IsActive,
            MetadataJson = string.IsNullOrWhiteSpace(dto.MetadataJson) ? "{}" : dto.MetadataJson
        };

        var result = await _accountService.UpdateAccountAsync(id, account, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<AccountDto>(result.Error!);

        return Ok(ApiResponseDto<AccountDto>.Ok(MapToDto(result.Value)));
    }

    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> SoftDeleteAccount(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.SoftDeleteAccountAsync(id, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<AccountDto>(result.Error!);

        return Ok(ApiResponseDto<AccountDto>.Ok(MapToDto(result.Value), "Account soft-deleted."));
    }

    private Guid? GetCurrentUserId()
    {
        var claim = User.FindFirst("user_id")?.Value ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var userId) && userId != Guid.Empty ? userId : null;
    }

    private ActionResult<ApiResponseDto<T>> MapFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));

        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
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
