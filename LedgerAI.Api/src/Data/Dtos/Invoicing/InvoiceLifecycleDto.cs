using LedgerAI.Api.Data.Dtos.Accounts;

namespace LedgerAI.Api.Data.Dtos.Invoicing;

public class IssueInvoiceFromOrderDto
{
    public string? InvoiceNumber { get; set; }
    public Guid? TransporterAccountId { get; set; }
    public string? BiltyNumber { get; set; }
    public decimal DiscountAmount { get; set; }
    public decimal? PaymentAmount { get; set; }
    public DateOnly? DueDate { get; set; }
    public string? IdempotencyKey { get; set; }
    public string? Notes { get; set; }
    public List<CreateInvoiceChargeDto> Charges { get; set; } = new();
}

public class InvoiceLifecycleResultDto
{
    public InvoiceDto Invoice { get; set; } = new();
    public decimal AccountCurrentBalance { get; set; }
    public LedgerEntryDto? InvoiceLedgerEntry { get; set; }
    public LedgerEntryDto? PaymentLedgerEntry { get; set; }
}

public class RecordInvoicePaymentDto
{
    public decimal Amount { get; set; }
    public string? Notes { get; set; }
    public string? IdempotencyKey { get; set; }
}

public class RecordInvoiceReturnDto
{
    public string? Notes { get; set; }
    public string? IdempotencyKey { get; set; }
    public bool AutoAllocateToInvoice { get; set; } = false;
    public List<ReturnInvoiceItemDto> Items { get; set; } = new();
}

public class ReturnInvoiceItemDto
{
    public Guid InvoiceItemId { get; set; }
    public decimal Quantity { get; set; }
}

public class VoidInvoiceDto
{
    public string? Reason { get; set; }
    public string? IdempotencyKey { get; set; }
}

public class InvoiceReturnResultDto
{
    public InvoiceDto Invoice { get; set; } = new();
    public decimal ReturnTotal { get; set; }
    public decimal AccountCurrentBalance { get; set; }
    public LedgerEntryDto ReturnLedgerEntry { get; set; } = new();
}

public class UpdateDraftInvoiceDto
{
    public Guid? TransporterAccountId { get; set; }
    public string? BiltyNumber { get; set; }
    public decimal DiscountAmount { get; set; }
    public DateOnly? DueDate { get; set; }
    public string? Notes { get; set; }
}
