using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;
using LedgerAI.Api.AI.Agents;
using LedgerAI.Api.AI.Monitoring;
using LedgerAI.Api.AI.Pipelines;
using LedgerAI.Api.AI.Routers;
using LedgerAI.Api.Communication.WhatsApp;
using LedgerAI.Api.Communication.Workers;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Interceptors;
using LedgerAI.Api.Data.Configuration;
using LedgerAI.Api.Data.Repositories;
using LedgerAI.Api.Data.UnitOfWork;
using LedgerAI.Api.Hubs;
using LedgerAI.Api.Modules.Accounts;
using LedgerAI.Api.Core.Middleware;
using LedgerAI.Api.Modules.Catalog;
using LedgerAI.Api.Modules.Inventory;
using LedgerAI.Api.Modules.Invoicing;
using LedgerAI.Api.Modules.Operations;
using LedgerAI.Api.Modules.Orders;
using LedgerAI.Api.Modules.TenantAdmin;
using Serilog;
using Serilog.Context;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((context, services, configuration) =>
{
    configuration
        .ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext();
});

// 1. Controller & Presentation Services
builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddOpenApi();
builder.Services.AddHealthChecks();

var allowedOrigins = (builder.Configuration.GetSection("CorsSettings:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>())
    .Where(origin => !string.IsNullOrWhiteSpace(origin))
    .Select(origin => origin.Trim().TrimEnd('/'))
    .Distinct(StringComparer.OrdinalIgnoreCase)
    .ToArray();

builder.Services.AddCors(options =>
{
    options.AddPolicy("LedgerCorsPolicy", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        }
    });
});

builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    options.KnownNetworks.Clear();
    options.KnownProxies.Clear();
});

// 2. Multi-Tenant Context & Security
builder.Services.AddScoped<TenantContext>();
builder.Services.AddScoped<ITenantProvider>(sp => sp.GetRequiredService<TenantContext>());
builder.Services.AddScoped<TenantRlsInterceptor>();
builder.Services.AddSingleton<IOutboxWakeupSignal, OutboxWakeupSignal>();
builder.Services.AddScoped<OutboxCommitInterceptor>();

// 3. Persistence & Unit of Work
builder.Services.AddDbContext<LedgerDbContext>((sp, options) =>
{
    var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
    var rlsInterceptor = sp.GetRequiredService<TenantRlsInterceptor>();
    var outboxCommitInterceptor = sp.GetRequiredService<OutboxCommitInterceptor>();
    options.UseNpgsql(connectionString)
           .UseSnakeCaseNamingConvention()
           .AddInterceptors(rlsInterceptor, outboxCommitInterceptor);
});

builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped(typeof(IRepository<>), typeof(Repository<>));

// 4. Domain Feature Modules (Service Stubs)
builder.Services.AddScoped<ITenantService, TenantService>();
builder.Services.AddScoped<IUserService, UserService>();
builder.Services.AddScoped<ICatalogService, CatalogService>();
builder.Services.AddScoped<IInventoryService, InventoryService>();
builder.Services.AddScoped<IAccountService, AccountService>();
builder.Services.AddScoped<ILedgerLifecycleService, LedgerLifecycleService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IOrderLifecycleService, OrderLifecycleService>();
builder.Services.AddScoped<IInvoiceService, InvoiceService>();
builder.Services.AddScoped<IInvoiceLifecycleService, InvoiceLifecycleService>();
builder.Services.AddScoped<IStockOperationsService, StockOperationsService>();
builder.Services.AddScoped<IAuditLogWriter, AuditLogWriter>();

// 5. AI Multi-Agent & Orchestration Stubs
builder.Services.AddScoped<IntentExtractorAgent>();
builder.Services.AddScoped<SupervisorAgent>();
builder.Services.AddScoped<OrderAgent>();
builder.Services.AddScoped<LedgerAgent>();
builder.Services.AddScoped<IAiTelemetryService, AiDecisionLogger>();
builder.Services.AddScoped<LlmFailoverRouter>();
builder.Services.AddSingleton<TextSanitizerPipeline>();
builder.Services.AddSingleton<IntentValidationPipeline>();

// 6. External Communication & Background Workers
builder.Services.AddHttpClient<WhatsAppClient>();
builder.Services.AddSingleton<WebhookSignatureVerifier>();
builder.Services.AddHostedService<OutboxDispatcherWorker>();

var app = builder.Build();

app.UseForwardedHeaders();
app.UseMiddleware<ExceptionHandlingMiddleware>();

app.Use(async (context, next) =>
{
    var correlationId = context.Request.Headers["X-Correlation-ID"].FirstOrDefault()
                        ?? context.TraceIdentifier;
    context.Response.Headers["X-Correlation-ID"] = correlationId;

    var tenantId = context.Request.Headers["X-Tenant-Id"].FirstOrDefault();
    using var tenantScope = LogContext.PushProperty("TenantId", tenantId ?? "none");
    using var correlationScope = LogContext.PushProperty("CorrelationId", correlationId);
    await next(context);
});

app.UseSerilogRequestLogging(options =>
{
    options.EnrichDiagnosticContext = (diagnosticContext, httpContext) =>
    {
        diagnosticContext.Set(
            "TenantId",
            httpContext.Request.Headers["X-Tenant-Id"].FirstOrDefault()
            ?? httpContext.Items["TenantId"]?.ToString()
            ?? "none");
        diagnosticContext.Set(
            "CorrelationId",
            httpContext.Response.Headers["X-Correlation-ID"].FirstOrDefault()
            ?? httpContext.TraceIdentifier);
    };
});

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference();
}

app.UseHttpsRedirection();
app.UseCors("LedgerCorsPolicy");

app.UseMiddleware<TenantResolutionMiddleware>();
app.UseAuthorization();

app.MapHealthChecks("/health");
app.MapHub<LedgerHub>("/hubs/ledger");
app.MapControllers();

using (var scope = app.Services.CreateScope())
{
    var logger = scope.ServiceProvider.GetRequiredService<ILoggerFactory>()
        .CreateLogger("DatabaseStartup");
    var db = scope.ServiceProvider.GetRequiredService<LedgerDbContext>();

    await DatabaseReadinessCheck.CheckAsync(db, logger);
}

app.Run();
