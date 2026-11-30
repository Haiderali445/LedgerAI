using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Invoicing;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Modules.Invoicing;

namespace LedgerAI.Api.Modules.Operations;

public interface IInvoiceLifecycleService
{
    Task<Result<InvoiceLifecycleResult>> IssueInvoiceAsync(
        CreateInvoiceDto dto,
        Guid? issuedBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceLifecycleResult>> IssueSaleInvoiceFromOrderAsync(
        Guid orderId,
        IssueInvoiceFromOrderDto? dto = null,
        Guid? issuedBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceLifecycleResult>> RecordInvoicePaymentAsync(
        Guid invoiceId,
        RecordInvoicePaymentDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceReturnResult>> RecordInvoiceReturnAsync(
        Guid invoiceId,
        RecordInvoiceReturnDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default);

    Task<Result<InvoiceLifecycleResult>> VoidInvoiceAsync(
        Guid invoiceId,
        VoidInvoiceDto? dto = null,
        Guid? actorId = null,
        CancellationToken cancellationToken = default);

    Task<Result<Invoice>> UpdateDraftInvoiceAsync(
        Guid invoiceId,
        UpdateDraftInvoiceDto dto,
        CancellationToken cancellationToken = default);

    Task<Result<bool>> DeleteDraftInvoiceAsync(
        Guid invoiceId,
        CancellationToken cancellationToken = default);
}

public class InvoiceLifecycleResult
{
    public Invoice Invoice { get; set; } = null!;
    public decimal AccountCurrentBalance { get; set; }
    public LedgerEntry? InvoiceLedgerEntry { get; set; }
    public LedgerEntry? PaymentLedgerEntry { get; set; }
}

public class InvoiceReturnResult
{
    public Invoice Invoice { get; set; } = null!;
    public decimal ReturnTotal { get; set; }
    public decimal AccountCurrentBalance { get; set; }
    public LedgerEntry ReturnLedgerEntry { get; set; } = null!;
}
