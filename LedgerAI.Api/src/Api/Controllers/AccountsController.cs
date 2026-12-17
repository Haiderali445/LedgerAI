using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Accounts;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Modules.Operations;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class AccountsController : ControllerBase
{
    private readonly IAccountService _accountService;
    private readonly ILedgerLifecycleService _ledgerLifecycleService;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<AccountsController> _logger;

    public AccountsController(
        IAccountService accountService,
        ILedgerLifecycleService ledgerLifecycleService,
        ITenantProvider tenantProvider,
        ILogger<AccountsController> logger)
    {
        _accountService = accountService;
        _ledgerLifecycleService = ledgerLifecycleService;
        _tenantProvider = tenantProvider;
        _logger = logger;
    } 

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsView)]
    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<AccountDto>>>> GetAccounts(
        [FromQuery] Core.Enums.AccountType? accountType,
        [FromQuery] bool? isActive,
        CancellationToken cancellationToken)
    {
        var result = await _accountService.GetAccountsAsync(accountType, isActive, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<AccountDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<AccountDto>>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsView)]
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> GetAccountById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.GetAccountByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<AccountDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<AccountDto>.Ok(MapToDto(result.Value)));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsView)]
    [HttpGet("{id:guid}/ledger")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<LedgerEntryDto>>>> GetLedgerEntries(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.GetLedgerEntriesAsync(id, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<LedgerEntryDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<LedgerEntryDto>>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsManage)]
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

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsManage)]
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

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsManage)]
    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<AccountDto>>> SoftDeleteAccount(Guid id, CancellationToken cancellationToken)
    {
        var result = await _accountService.SoftDeleteAccountAsync(id, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<AccountDto>(result.Error!);

        return Ok(ApiResponseDto<AccountDto>.Ok(MapToDto(result.Value), "Account soft-deleted."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.LedgerPost)]
    [HttpPost("{id:guid}/ledger")]
    public async Task<ActionResult<ApiResponseDto<LedgerPostingResultDto>>> PostLedgerEntry(
        Guid id,
        [FromBody] PostLedgerEntryDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _ledgerLifecycleService.PostEntryAsync(id, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<LedgerPostingResultDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/accounts/{id}/ledger", ApiResponseDto<LedgerPostingResultDto>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.LedgerReverse)]
    [HttpPost("{id:guid}/ledger/{entryId:guid}/reverse")]
    public async Task<ActionResult<ApiResponseDto<LedgerPostingResultDto>>> ReverseLedgerEntry(
        Guid id,
        Guid entryId,
        [FromBody] ReverseLedgerEntryDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _ledgerLifecycleService.ReverseEntryAsync(id, entryId, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<LedgerPostingResultDto>(result.Error!);

        return Created($"/api/accounts/{id}/ledger", ApiResponseDto<LedgerPostingResultDto>.Ok(MapToDto(result.Value), "Ledger entry reversed."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.LedgerAllocate)]
    [HttpPost("{id:guid}/ledger/allocate")]
    public async Task<ActionResult<ApiResponseDto<FifoAllocationResultDto>>> AllocatePaymentFifo(
        Guid id,
        [FromBody] AllocatePaymentDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _ledgerLifecycleService.AllocatePaymentFifoAsync(id, dto.CreditEntryId, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<FifoAllocationResultDto>(result.Error!);

        return Ok(ApiResponseDto<FifoAllocationResultDto>.Ok(MapToDto(result.Value)));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.AccountsView)]
    [HttpGet("{id:guid}/ledger/allocations")]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<PaymentAllocationDto>>>> GetLedgerAllocations(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _ledgerLifecycleService.GetAllocationsAsync(id, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<PaymentAllocationDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<PaymentAllocationDto>>.Ok(mapped));
    }

    private Guid? GetCurrentUserId()
    {
        var actorId = _tenantProvider.GetCurrentUserId();
        if (actorId.HasValue && actorId.Value != Guid.Empty)
            return actorId.Value;

        var claim = User.FindFirst("user_id")?.Value ?? User.FindFirst("sub")?.Value;
        return Guid.TryParse(claim, out var userId) && userId != Guid.Empty ? userId : null;
    }

    private ActionResult<ApiResponseDto<T>> MapFailure<T>(string error)
    {
        if (error.Contains("not found", StringComparison.OrdinalIgnoreCase))
            return NotFound(ApiResponseDto<T>.Fail(error));

        if (error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("already been reversed", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("already has payment allocations", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Duplicate", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
    }

    private static AccountDto MapToDto(Account account) => new()
    {
        Id = account.Id,
        AccountCode = account.AccountCode,
        AccountType = account.AccountType,
        SubCategory = account.SubCategory,
        Name = account.Name,
        CnicNo = account.CnicNo,
        PhoneNo = account.PhoneNo,
        MobileNo = account.MobileNo,
        WhatsAppWamidRef = account.WhatsAppWamidRef,
        Email = account.Email,
        NtnNo = account.NtnNo,
        StrnNo = account.StrnNo,
        IbanNo = account.IbanNo,
        BankAccountNo = account.BankAccountNo,
        ContactPerson = account.ContactPerson,
        CpContactNo = account.CpContactNo,
        Address = account.Address,
        BusinessAddress = account.BusinessAddress,
        Remarks = account.Remarks,
        MetadataJson = account.MetadataJson,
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

    private static PaymentAllocationDto MapToDto(LedgerAllocation allocation) => new()
    {
        Id = allocation.Id,
        AccountId = allocation.AccountId,
        DebitEntryId = allocation.DebitEntryId,
        CreditEntryId = allocation.CreditEntryId,
        Amount = allocation.Amount,
        CreatedAt = allocation.CreatedAt
    };

    private static LedgerPostingResultDto MapToDto(LedgerPostingResult result) => new()
    {
        Entry = MapToDto(result.Entry),
        AccountCurrentBalance = result.AccountCurrentBalance,
        Allocations = result.Allocations.Select(MapToDto).ToList(),
        UnallocatedCreditAmount = result.UnallocatedCreditAmount
    };

    private static FifoAllocationResultDto MapToDto(FifoAllocationResult result) => new()
    {
        CreditEntryId = result.CreditEntryId,
        TotalAllocated = result.TotalAllocated,
        RemainingUnallocated = result.RemainingUnallocated,
        Allocations = result.Allocations.Select(MapToDto).ToList()
    };
}
