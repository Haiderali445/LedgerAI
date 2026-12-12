using System.Text.Json;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Invoicing;
using LedgerAI.Api.Modules.Operations;
using LedgerAI.Api.Modules.Orders;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace LedgerAI.Api.Tests;

public class Phase1HardeningTests
{
    [Fact]
    public void SplitBatchOrderTotal_RecalculatesAcrossSlices_WithAwayFromZeroRounding()
    {
        var items = new[]
        {
            new OrderItem { OrderedQuantity = 3.3333m, OrderedUnitPrice = 100.005m },
            new OrderItem { OrderedQuantity = 1.6667m, OrderedUnitPrice = 100.005m }
        };

        var total = OrderLifecycleService.CalculateOrderTotal(items);

        // Slice 1: round(3.3333 * 100.005, 4) = 333.3467
        // Slice 2: round(1.6667 * 100.005, 4) = 166.6783
        // Sum: 500.0250
        Assert.Equal(500.0250m, total);
    }

    [Fact]
    public void PurchaseReturnWac_RecomputesRemainingAverageCost_AndClampsZeroOnFullReturn()
    {
        // Existing: 100 units @ 250.0000 = 25000.0000
        // Return: 20 units @ 265.0000 = 5300.0000 -> remaining 80 units, value 19700.0000 -> WAC 246.2500
        var partialReturnWac = InvoiceLifecycleService.CalculatePurchaseReturnWac(
            existingQty: 100m,
            existingWac: 250.0000m,
            returnedQty: 20m,
            returnedTotalValue: 5300.0000m);

        Assert.Equal(246.2500m, partialReturnWac);

        // Full return or value exceeding remaining value must clamp cleanly to 0 (non-negative)
        var fullReturnWac = InvoiceLifecycleService.CalculatePurchaseReturnWac(
            existingQty: 20m,
            existingWac: 250.0000m,
            returnedQty: 20m,
            returnedTotalValue: 5000.0000m);

        var overValueGuardWac = InvoiceLifecycleService.CalculatePurchaseReturnWac(
            existingQty: 30m,
            existingWac: 100.0000m,
            returnedQty: 10m,
            returnedTotalValue: 5000.0000m);

        Assert.Equal(0m, fullReturnWac);
        Assert.Equal(0m, overValueGuardWac);
    }

    [Fact]
    public void SalesReturnDto_DefaultsAutoAllocateToFalse_AndStatusTransitionsMatchAllocation()
    {
        var defaultDto = new RecordInvoiceReturnDto();
        var autoDto = new RecordInvoiceReturnDto { AutoAllocateToInvoice = true };

        Assert.False(defaultDto.AutoAllocateToInvoice);
        Assert.True(autoDto.AutoAllocateToInvoice);

        Assert.Equal("ISSUED", InvoiceLifecycleService.ResolveInvoiceStatus(0m, 1000m));
        Assert.Equal("PARTIALLY_PAID", InvoiceLifecycleService.ResolveInvoiceStatus(400m, 1000m));
        Assert.Equal("PAID", InvoiceLifecycleService.ResolveInvoiceStatus(1000m, 1000m));
    }

    [Fact]
    public async Task AuditLogWriter_AppendsImmutableAuditRecord_AndExposesNoMutationMethods()
    {
        var options = new DbContextOptionsBuilder<LedgerDbContext>()
            .UseInMemoryDatabase($"AuditLogTest-{Guid.NewGuid()}")
            .Options;

        await using var db = new LedgerDbContext(options);
        var writer = new AuditLogWriter(db);
        var tenantId = Guid.NewGuid();
        var entityId = Guid.NewGuid();
        var correlationId = Guid.NewGuid();

        await writer.WriteAsync(
            tenantId,
            "ORDER_APPROVED",
            "Order",
            entityId,
            oldValues: new { Status = "PENDING_APPROVAL" },
            newValues: new { Status = "VALIDATED" },
            userId: null,
            actorSnapshot: "OWNER-001 (Owner)",
            correlationId: correlationId);

        await db.SaveChangesAsync();

        var saved = await db.AuditLogs.SingleAsync();
        Assert.Equal(tenantId, saved.TenantId);
        Assert.Equal("ORDER_APPROVED", saved.ActionTaken);
        Assert.Equal("Order", saved.EntityName);
        Assert.Equal(entityId, saved.EntityId);
        Assert.Equal("OWNER-001 (Owner)", saved.ActorSnapshot);
        Assert.Equal(correlationId, saved.CorrelationId);
        Assert.Contains("PENDING_APPROVAL", saved.OldValuesJson);
        Assert.Contains("VALIDATED", saved.NewValuesJson);

        // Verify IAuditLogWriter is strictly append-only (no Update/Delete methods)
        var methods = typeof(IAuditLogWriter).GetMethods().Select(m => m.Name).ToArray();
        Assert.Equal(new[] { nameof(IAuditLogWriter.WriteAsync) }, methods);
    }

    [Fact]
    public async Task CorsPolicy_AllowsConfiguredVercelAndLocalOrigins_WithCredentials()
    {
        var config = new ConfigurationBuilder()
            .AddJsonFile(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "LedgerAI.Api", "appsettings.json")))
            .Build();

        var allowedOrigins = (config.GetSection("CorsSettings:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>())
            .Where(o => !string.IsNullOrWhiteSpace(o))
            .Select(o => o.Trim().TrimEnd('/'))
            .ToArray();

        var services = new ServiceCollection();
        services.AddLogging();
        services.AddCors(options =>
        {
            options.AddPolicy("LedgerCorsPolicy", policy =>
            {
                policy.WithOrigins(allowedOrigins)
                      .AllowAnyHeader()
                      .AllowAnyMethod()
                      .AllowCredentials();
            });
        });

        await using var provider = services.BuildServiceProvider();
        var policyProvider = provider.GetRequiredService<ICorsPolicyProvider>();

        var vercelContext = new DefaultHttpContext();
        vercelContext.Request.Headers.Origin = "https://ledgerai-ims.vercel.app";
        var policy = await policyProvider.GetPolicyAsync(vercelContext, "LedgerCorsPolicy");

        Assert.NotNull(policy);
        Assert.Contains("https://ledgerai-ims.vercel.app", policy!.Origins);
        Assert.Contains("http://localhost:5173", policy.Origins);
        Assert.Contains("http://localhost:4173", policy.Origins);
        Assert.True(policy.SupportsCredentials);
        Assert.True(policy.AllowAnyHeader);
        Assert.True(policy.AllowAnyMethod);
    }
}
