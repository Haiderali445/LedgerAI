<<<<<<< HEAD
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
=======
    using System.Text;
    using System.Threading.RateLimiting;
    using Microsoft.AspNetCore.Authentication.JwtBearer;
    using Microsoft.AspNetCore.Authorization;
    using Microsoft.AspNetCore.HttpOverrides;
    using Microsoft.AspNetCore.RateLimiting;
    using Microsoft.EntityFrameworkCore;
    using Microsoft.IdentityModel.Tokens;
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
    using LedgerAI.Api.Data.Dtos.Common;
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
>>>>>>> origin/main

    var builder = WebApplication.CreateBuilder(args);

<<<<<<< HEAD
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
=======
    builder.Host.UseSerilog((context, services, configuration) =>
>>>>>>> origin/main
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
    builder.Services.AddRateLimiter(options =>
    {
        options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
        options.AddPolicy("login", context =>
            RateLimitPartition.GetFixedWindowLimiter(
                partitionKey: context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                factory: _ => new FixedWindowRateLimiterOptions
                {
                    PermitLimit = 10,
                    Window = TimeSpan.FromMinutes(1),
                    QueueLimit = 0,
                    AutoReplenishment = true
                }));
    });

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

    // 2. Multi-Tenant Context, JWT Authentication & Granular Permissions
    var jwtSection = builder.Configuration.GetSection(JwtSettings.SectionName);
    var jwtSettings = jwtSection.Get<JwtSettings>() ?? new JwtSettings();
    var resolvedJwtSecret = jwtSettings.Secret;
    var resolvedJwtIssuer = string.IsNullOrWhiteSpace(jwtSettings.Issuer) ? "LedgerAI.Api" : jwtSettings.Issuer.Trim();
    var resolvedJwtAudience = string.IsNullOrWhiteSpace(jwtSettings.Audience) ? "LedgerAI.Clients" : jwtSettings.Audience.Trim();
    var resolvedJwtExpiryMinutes = jwtSettings.ExpiryMinutes > 0 ? jwtSettings.ExpiryMinutes : 120;

    if (string.IsNullOrWhiteSpace(resolvedJwtSecret) || resolvedJwtSecret.Length < 32)
    {
        if (builder.Environment.IsDevelopment())
        {
            resolvedJwtSecret = "LedgerAI_LocalDevOnly_JwtSecret_DoNotUseInProduction_2026!";
        }
        else
        {
            throw new InvalidOperationException(
                "JwtSettings:Secret (environment variable JwtSettings__Secret) must be configured with at least 32 characters in non-Development environments.");
        }
    }

    builder.Services.Configure<JwtSettings>(jwtSection);
    builder.Services.PostConfigure<JwtSettings>(options =>
    {
        options.Secret = resolvedJwtSecret;
        options.Issuer = resolvedJwtIssuer;
        options.Audience = resolvedJwtAudience;
        options.ExpiryMinutes = resolvedJwtExpiryMinutes;
    });

    var jwtKeyBytes = Encoding.UTF8.GetBytes(resolvedJwtSecret);

    builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
        .AddJwtBearer(options =>
        {
            options.MapInboundClaims = false;
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidIssuer = resolvedJwtIssuer,
                ValidateAudience = true,
                ValidAudience = resolvedJwtAudience,
                ValidateIssuerSigningKey = true,
                IssuerSigningKey = new SymmetricSecurityKey(jwtKeyBytes),
                ValidateLifetime = true,
                ClockSkew = TimeSpan.FromMinutes(1),
                NameClaimType = "sub",
                RoleClaimType = "role"
            };
            options.Events = new JwtBearerEvents
            {
                OnChallenge = async context =>
                {
                    context.HandleResponse();
                    if (!context.Response.HasStarted)
                    {
                        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                        await context.Response.WriteAsJsonAsync(
                            ApiResponseDto<object>.Fail("Authentication required. Provide a valid Bearer JWT token."));
                    }
                },
                OnForbidden = async context =>
                {
                    if (!context.Response.HasStarted)
                    {
                        context.Response.StatusCode = StatusCodes.Status403Forbidden;
                        await context.Response.WriteAsJsonAsync(
                            ApiResponseDto<object>.Fail("Access denied: insufficient permissions."));
                    }
                }
            };
        });

    builder.Services.AddAuthorization();
    builder.Services.AddSingleton<IAuthorizationPolicyProvider, PermissionPolicyProvider>();
    builder.Services.AddSingleton<IAuthorizationHandler, PermissionAuthorizationHandler>();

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
    builder.Services.AddScoped<IAuditLogQueryService, AuditLogQueryService>();
    builder.Services.AddScoped<IPermissionService, PermissionService>();
    builder.Services.AddScoped<IAuthService, AuthService>();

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

    app.UseRouting();
    app.UseCors("LedgerCorsPolicy");
    app.UseRateLimiter();
    app.UseWhen(
        context => !app.Environment.IsDevelopment() && !HttpMethods.IsOptions(context.Request.Method),
        nonOptions => nonOptions.UseHttpsRedirection());

    app.UseAuthentication();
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
