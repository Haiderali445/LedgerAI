using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Data.Dtos.Accounts;
using LedgerAI.Api.Modules.Accounts;

namespace LedgerAI.Api.Modules.Operations;

public interface ILedgerLifecycleService
{
    Task<Result<LedgerPostingResult>> PostEntryAsync(
        Guid accountId,
        PostLedgerEntryDto dto,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<LedgerPostingResult>> ReverseEntryAsync(
        Guid accountId,
        Guid entryId,
        ReverseLedgerEntryDto? dto = null,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<FifoAllocationResult>> AllocatePaymentFifoAsync(
        Guid accountId,
        Guid creditEntryId,
        Guid? createdBy = null,
        CancellationToken cancellationToken = default);

    Task<Result<IReadOnlyList<LedgerAllocation>>> GetAllocationsAsync(
        Guid accountId,
        CancellationToken cancellationToken = default);
}

public class LedgerPostingResult
{
    public LedgerEntry Entry { get; set; } = null!;
    public decimal AccountCurrentBalance { get; set; }
    public IReadOnlyList<LedgerAllocation> Allocations { get; set; } = Array.Empty<LedgerAllocation>();
    public decimal UnallocatedCreditAmount { get; set; }
}

public class FifoAllocationResult
{
    public Guid CreditEntryId { get; set; }
    public decimal TotalAllocated { get; set; }
    public decimal RemainingUnallocated { get; set; }
    public IReadOnlyList<LedgerAllocation> Allocations { get; set; } = Array.Empty<LedgerAllocation>();
}
