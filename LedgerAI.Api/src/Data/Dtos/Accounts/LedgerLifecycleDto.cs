namespace LedgerAI.Api.Data.Dtos.Accounts;

public class PostLedgerEntryDto
{
    public string EntryType { get; set; } = "CREDIT";
    public decimal Amount { get; set; }
    public Guid? OrderId { get; set; }
    public Guid? InvoiceId { get; set; }
    public string? Notes { get; set; }
    public string? IdempotencyKey { get; set; }
    public bool EnforceCreditLimit { get; set; } = false;
    public bool AutoAllocateFifo { get; set; } = true;
}

public class ReverseLedgerEntryDto
{
    public string? Notes { get; set; }
    public string? IdempotencyKey { get; set; }
}

public class AllocatePaymentDto
{
    public Guid CreditEntryId { get; set; }
}

public class LedgerPostingResultDto
{
    public LedgerEntryDto Entry { get; set; } = new();
    public decimal AccountCurrentBalance { get; set; }
    public IReadOnlyList<PaymentAllocationDto> Allocations { get; set; } = Array.Empty<PaymentAllocationDto>();
    public decimal UnallocatedCreditAmount { get; set; }
}

public class FifoAllocationResultDto
{
    public Guid CreditEntryId { get; set; }
    public decimal TotalAllocated { get; set; }
    public decimal RemainingUnallocated { get; set; }
    public IReadOnlyList<PaymentAllocationDto> Allocations { get; set; } = Array.Empty<PaymentAllocationDto>();
}
