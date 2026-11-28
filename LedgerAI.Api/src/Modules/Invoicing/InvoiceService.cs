using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Modules.Invoicing;

public class InvoiceService : IInvoiceService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly ILogger<InvoiceService> _logger;

    public InvoiceService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        ILogger<InvoiceService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _logger = logger;
    }

    public async Task<Result<IReadOnlyList<Invoice>>> GetInvoicesAsync(CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<IReadOnlyList<Invoice>>("Tenant context is not set.");

        try
        {
            var invoices = await _context.Invoices
                .AsNoTracking()
                .Where(i => i.TenantId == tenantId.Value)
                .OrderByDescending(i => i.IssuedAt)
                .ToListAsync(cancellationToken);

            return Result.Success<IReadOnlyList<Invoice>>(invoices);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving invoices for tenant {TenantId}", tenantId);
            return Result.Failure<IReadOnlyList<Invoice>>(ex.Message);
        }
    }

    public async Task<Result<Invoice>> GetInvoiceByIdAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Invoice>("Tenant context is not set.");

        try
        {
            var invoice = await _context.Invoices
                .AsNoTracking()
                .Include(i => i.Account)
                .Include(i => i.Items)
                .Include(i => i.Charges)
                .FirstOrDefaultAsync(i => i.TenantId == tenantId.Value && i.Id == id, cancellationToken);

            return invoice is null
                ? Result.Failure<Invoice>("Invoice not found.")
                : Result.Success(invoice);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error retrieving invoice {InvoiceId} for tenant {TenantId}", id, tenantId);
            return Result.Failure<Invoice>(ex.Message);
        }
    }

    public async Task<Result<Invoice>> CreateInvoiceAsync(Invoice invoice, CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<Invoice>("Tenant context is not set.");

        try
        {
            invoice.TenantId = tenantId.Value;
            invoice.IssuedAt = DateTimeOffset.UtcNow;

            if (string.IsNullOrWhiteSpace(invoice.IdempotencyKey))
                invoice.IdempotencyKey = Guid.NewGuid().ToString();

            foreach (var item in invoice.Items)
            {
                item.TenantId = tenantId.Value;
                item.InvoiceId = invoice.Id;
            }

            foreach (var charge in invoice.Charges)
            {
                charge.TenantId = tenantId.Value;
                charge.InvoiceId = invoice.Id;
            }

            await _context.Invoices.AddAsync(invoice, cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);

            return Result.Success(invoice);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error creating invoice for tenant {TenantId}", tenantId);
            return Result.Failure<Invoice>(ex.Message);
        }
    }
}
