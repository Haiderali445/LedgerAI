using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Accounts;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Invoicing;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Modules.Invoicing;
using LedgerAI.Api.Modules.Operations;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/[controller]")]
public class InvoicesController : ControllerBase
{
    private readonly IInvoiceService _invoiceService;
    private readonly IInvoiceLifecycleService _invoiceLifecycleService;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<InvoicesController> _logger;

    public InvoicesController(
        IInvoiceService invoiceService,
        IInvoiceLifecycleService invoiceLifecycleService,
        ITenantProvider tenantProvider,
        ILogger<InvoicesController> logger)
    {
        _invoiceService = invoiceService;
        _invoiceLifecycleService = invoiceLifecycleService;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesView)]
    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<InvoiceDto>>>> GetInvoices(CancellationToken cancellationToken)
    {
        var result = await _invoiceService.GetInvoicesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<InvoiceDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<InvoiceDto>>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesView)]
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<InvoiceDto>>> GetInvoiceById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _invoiceService.GetInvoiceByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<InvoiceDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<InvoiceDto>.Ok(MapToDto(result.Value)));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesCreate)]
    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<InvoiceLifecycleResultDto>>> CreateInvoice(
        [FromBody] CreateInvoiceDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.IssueInvoiceAsync(dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceLifecycleResultDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/invoices/{mapped.Invoice.Id}", ApiResponseDto<InvoiceLifecycleResultDto>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesCreate)]
    [HttpPost("from-order/{orderId:guid}")]
    public async Task<ActionResult<ApiResponseDto<InvoiceLifecycleResultDto>>> IssueSaleInvoiceFromOrder(
        Guid orderId,
        [FromBody] IssueInvoiceFromOrderDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.IssueSaleInvoiceFromOrderAsync(orderId, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceLifecycleResultDto>(result.Error!);

        var mapped = MapToDto(result.Value);
        return Created($"/api/invoices/{mapped.Invoice.Id}", ApiResponseDto<InvoiceLifecycleResultDto>.Ok(mapped));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesPay)]
    [HttpPost("{id:guid}/payments")]
    public async Task<ActionResult<ApiResponseDto<InvoiceLifecycleResultDto>>> RecordPayment(
        Guid id,
        [FromBody] RecordInvoicePaymentDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.RecordInvoicePaymentAsync(id, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<InvoiceLifecycleResultDto>.Ok(MapToDto(result.Value), "Invoice payment recorded."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesReturn)]
    [HttpPost("{id:guid}/return")]
    public async Task<ActionResult<ApiResponseDto<InvoiceReturnResultDto>>> RecordReturn(
        Guid id,
        [FromBody] RecordInvoiceReturnDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.RecordInvoiceReturnAsync(id, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceReturnResultDto>(result.Error!);

        return Ok(ApiResponseDto<InvoiceReturnResultDto>.Ok(MapToDto(result.Value), "Invoice return recorded."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesVoid)]
    [HttpPost("{id:guid}/void")]
    public async Task<ActionResult<ApiResponseDto<InvoiceLifecycleResultDto>>> VoidInvoice(
        Guid id,
        [FromBody] VoidInvoiceDto? dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.VoidInvoiceAsync(id, dto, GetCurrentUserId(), cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceLifecycleResultDto>(result.Error!);

        return Ok(ApiResponseDto<InvoiceLifecycleResultDto>.Ok(MapToDto(result.Value), "Invoice voided."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesCreate)]
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<InvoiceDto>>> UpdateDraftInvoice(
        Guid id,
        [FromBody] UpdateDraftInvoiceDto dto,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.UpdateDraftInvoiceAsync(id, dto, cancellationToken);
        if (result.IsFailure)
            return MapFailure<InvoiceDto>(result.Error!);

        return Ok(ApiResponseDto<InvoiceDto>.Ok(MapToDto(result.Value), "Draft invoice updated."));
    }

    [Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.InvoicesVoid)]
    [HttpDelete("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<object>>> DeleteDraftInvoice(
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await _invoiceLifecycleService.DeleteDraftInvoiceAsync(id, cancellationToken);
        if (result.IsFailure)
            return MapFailure<object>(result.Error!);

        return Ok(ApiResponseDto<object>.Ok(new { id, deleted = true }, "Draft invoice deleted."));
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

        if (error.Contains("Duplicate", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("already exists", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Only VALIDATED", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Only DRAFT", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Cannot delete", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Cannot void", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Cannot record", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("Insufficient", StringComparison.OrdinalIgnoreCase) ||
            error.Contains("constraint", StringComparison.OrdinalIgnoreCase))
            return Conflict(ApiResponseDto<T>.Fail(error));

        return BadRequest(ApiResponseDto<T>.Fail(error));
    }

    private static InvoiceDto MapToDto(Invoice invoice) => new()
    {
        Id = invoice.Id,
        InvoiceType = invoice.InvoiceType,
        VoucherSeries = invoice.VoucherSeries,
        InvoiceNumber = invoice.InvoiceNumber,
        OrderId = invoice.OrderId,
        AccountId = invoice.AccountId,
        InvoiceStatus = invoice.InvoiceStatus,
        SubtotalAmount = invoice.SubtotalAmount,
        DiscountAmount = invoice.DiscountAmount,
        TaxAmount = invoice.TaxAmount,
        GrandTotal = invoice.GrandTotal,
        AmountPaid = invoice.AmountPaid,
        BalanceDue = invoice.BalanceDue,
        DueDate = invoice.DueDate,
        IssuedAt = invoice.IssuedAt,
        Items = invoice.Items.Select(item => new InvoiceItemDto
        {
            Id = item.Id,
            ProductId = item.ProductId,
            WarehouseId = item.WarehouseId,
            BatchId = item.BatchId,
            UnitId = item.UnitId,
            Quantity = item.Quantity,
            UnitPrice = item.UnitPrice,
            LineTotal = item.LineTotal
        }).ToList()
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

    private static InvoiceLifecycleResultDto MapToDto(InvoiceLifecycleResult result) => new()
    {
        Invoice = MapToDto(result.Invoice),
        AccountCurrentBalance = result.AccountCurrentBalance,
        InvoiceLedgerEntry = result.InvoiceLedgerEntry is null ? null : MapToDto(result.InvoiceLedgerEntry),
        PaymentLedgerEntry = result.PaymentLedgerEntry is null ? null : MapToDto(result.PaymentLedgerEntry)
    };

    private static InvoiceReturnResultDto MapToDto(InvoiceReturnResult result) => new()
    {
        Invoice = MapToDto(result.Invoice),
        ReturnTotal = result.ReturnTotal,
        AccountCurrentBalance = result.AccountCurrentBalance,
        ReturnLedgerEntry = MapToDto(result.ReturnLedgerEntry)
    };
}
