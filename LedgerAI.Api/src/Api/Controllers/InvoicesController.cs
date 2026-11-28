using Microsoft.AspNetCore.Mvc;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Invoicing;
using LedgerAI.Api.Modules.Invoicing;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class InvoicesController : ControllerBase
{
    private readonly IInvoiceService _invoiceService;
    private readonly ILogger<InvoicesController> _logger;

    public InvoicesController(IInvoiceService invoiceService, ILogger<InvoicesController> logger)
    {
        _invoiceService = invoiceService;
        _logger = logger;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<InvoiceDto>>>> GetInvoices(CancellationToken cancellationToken)
    {
        var result = await _invoiceService.GetInvoicesAsync(cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<InvoiceDto>>.Fail(result.Error!));

        var mapped = result.Value.Select(MapToDto).ToList();
        return Ok(ApiResponseDto<IReadOnlyList<InvoiceDto>>.Ok(mapped));
    }

    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ApiResponseDto<InvoiceDto>>> GetInvoiceById(Guid id, CancellationToken cancellationToken)
    {
        var result = await _invoiceService.GetInvoiceByIdAsync(id, cancellationToken);
        if (result.IsFailure)
            return NotFound(ApiResponseDto<InvoiceDto>.Fail(result.Error!));

        return Ok(ApiResponseDto<InvoiceDto>.Ok(MapToDto(result.Value)));
    }

    [HttpPost]
    public async Task<ActionResult<ApiResponseDto<InvoiceDto>>> CreateInvoice(
        [FromBody] CreateInvoiceDto dto,
        CancellationToken cancellationToken)
    {
        var subtotal = dto.Items.Sum(i => (i.Quantity * i.UnitPrice) - i.DiscountAmount);
        var taxAmount = dto.Items.Sum(i => Math.Round(i.Quantity * i.UnitPrice * i.TaxRate / 100m, 4));
        var chargesNetAdd = dto.Charges.Where(c => c.ChargeDirection == ChargeDirection.AddToBill).Sum(c => c.Amount)
                          - dto.Charges.Where(c => c.ChargeDirection == ChargeDirection.DeductFromBill).Sum(c => c.Amount);

        var invoice = new Invoice
        {
            InvoiceType = dto.InvoiceType,
            InvoiceNumber = dto.InvoiceNumber,
            OrderId = dto.OrderId,
            AccountId = dto.AccountId,
            WarehouseId = dto.WarehouseId,
            TransporterAccountId = dto.TransporterAccountId,
            BiltyNumber = dto.BiltyNumber,
            DiscountAmount = dto.DiscountAmount,
            SubtotalAmount = subtotal,
            TaxAmount = taxAmount,
            GrandTotal = subtotal - dto.DiscountAmount + taxAmount + chargesNetAdd,
            AmountPaid = 0m,
            DueDate = dto.DueDate,
            Notes = dto.Notes,
            InvoiceStatus = "ISSUED",
            Items = dto.Items.Select(i => new InvoiceItem
            {
                WarehouseId = i.WarehouseId,
                ProductId = i.ProductId,
                BatchId = i.BatchId,
                UnitId = i.UnitId,
                Quantity = i.Quantity,
                UnitPrice = i.UnitPrice,
                DiscountAmount = i.DiscountAmount,
                TaxRate = i.TaxRate,
                TaxAmount = Math.Round(i.Quantity * i.UnitPrice * i.TaxRate / 100m, 4),
                ConversionFactor = 1m,
                BaseQuantity = i.Quantity,
                BaseUnitCost = i.UnitPrice
            }).ToList(),
            Charges = dto.Charges.Select(c => new InvoiceCharge
            {
                ChargeType = c.ChargeType,
                ChargeDirection = c.ChargeDirection,
                AccountingTreatment = c.AccountingTreatment,
                PayableAccountId = c.PayableAccountId,
                Amount = c.Amount,
                Notes = c.Notes
            }).ToList()
        };

        var result = await _invoiceService.CreateInvoiceAsync(invoice, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<InvoiceDto>.Fail(result.Error!));

        var mapped = MapToDto(result.Value);
        return Created($"/api/invoices/{mapped.Id}", ApiResponseDto<InvoiceDto>.Ok(mapped));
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
        IssuedAt = invoice.IssuedAt
    };
}
