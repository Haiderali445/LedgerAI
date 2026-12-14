using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using LedgerAI.Api.Controllers;
using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Auth;
using LedgerAI.Api.Data.Dtos.Company;
using LedgerAI.Api.Modules.Operations;
using LedgerAI.Api.Modules.TenantAdmin;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Xunit;

namespace LedgerAI.Api.Tests;

public class Phase2AuthCompanyPermissionsTests
{
    private const string TestJwtSecret = "LedgerAI_UnitTest_JwtSigningKey_AtLeast32Chars!";
    private const string TestProvisioningKey = "unit-test-provisioning-key";

    [Fact]
    public async Task Login_ValidCredentials_ReturnsJwtWithTenantAndRoleClaims()
    {
        await using var db = CreateInMemoryDb();
        var (tenant, user) = await SeedTenantAndUserAsync(db, "Owner", "LedgerAI@2026!");

        var tenantContext = new TenantContext();
        var auditWriter = new AuditLogWriter(db);
        var permissionService = new PermissionService(db, tenantContext, auditWriter, NullLogger<PermissionService>.Instance);
        var jwtOptions = Options.Create(new JwtSettings
        {
            Secret = TestJwtSecret,
            Issuer = "LedgerAI.Api",
            Audience = "LedgerAI.Clients",
            ExpiryMinutes = 60
        });
        var authService = new AuthService(
            db,
            permissionService,
            tenantContext,
            jwtOptions,
            NullLogger<AuthService>.Instance,
            auditWriter);

        var result = await authService.LoginAsync(new LoginRequestDto
        {
            Identifier = user.Email,
            Password = "LedgerAI@2026!",
            TenantId = tenant.Id
        });

        Assert.True(result.IsSuccess);
        Assert.Equal("Bearer", result.Value.TokenType);
        Assert.False(string.IsNullOrWhiteSpace(result.Value.AccessToken));
        Assert.Contains(AppPermissions.CompanyManage, result.Value.User.Permissions);

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(result.Value.AccessToken);
        Assert.Equal(user.Id.ToString(), jwt.Claims.First(c => c.Type == JwtRegisteredClaimNames.Sub).Value);
        Assert.Equal(tenant.Id.ToString(), jwt.Claims.First(c => c.Type == "tenant_id").Value);
        Assert.Equal("Owner", jwt.Claims.First(c => c.Type == "role").Value);
        Assert.Equal(user.Email, jwt.Claims.First(c => c.Type == JwtRegisteredClaimNames.Email).Value);
    }

    [Fact]
    public async Task Login_InvalidPassword_ReturnsFailure()
    {
        await using var db = CreateInMemoryDb();
        var (tenant, user) = await SeedTenantAndUserAsync(db, "Owner", "LedgerAI@2026!");

        var tenantContext = new TenantContext();
        var permissionService = new PermissionService(db, tenantContext, new AuditLogWriter(db), NullLogger<PermissionService>.Instance);
        var jwtOptions = Options.Create(new JwtSettings { Secret = TestJwtSecret, Issuer = "LedgerAI.Api", Audience = "LedgerAI.Clients", ExpiryMinutes = 60 });
        var authService = new AuthService(
            db,
            permissionService,
            tenantContext,
            jwtOptions,
            NullLogger<AuthService>.Instance,
            new AuditLogWriter(db));

        var result = await authService.LoginAsync(new LoginRequestDto
        {
            Identifier = user.Email,
            Password = "WrongPassword!",
            TenantId = tenant.Id
        });

        Assert.True(result.IsFailure);
        Assert.Equal("Invalid credentials.", result.Error);
    }

    [Fact]
    public async Task TenantResolutionMiddleware_CrossTenantHeaderMismatch_Returns403Forbidden()
    {
        await using var db = CreateInMemoryDb();
        var (tenant, user) = await SeedTenantAndUserAsync(db, "Owner", "LedgerAI@2026!");

        var context = new DefaultHttpContext();
        context.Request.Path = "/api/company";
        context.Request.Headers["X-Tenant-Id"] = Guid.NewGuid().ToString();
        context.Response.Body = new MemoryStream();

        var identity = new ClaimsIdentity(new[]
        {
            new Claim("sub", user.Id.ToString()),
            new Claim("tenant_id", tenant.Id.ToString()),
            new Claim("role", user.Role)
        }, "Bearer");
        context.User = new ClaimsPrincipal(identity);

        var nextCalled = false;
        var middleware = new TenantResolutionMiddleware(_ =>
        {
            nextCalled = true;
            return Task.CompletedTask;
        });

        await middleware.InvokeAsync(context, new TenantContext(), db);

        Assert.False(nextCalled);
        Assert.Equal(StatusCodes.Status403Forbidden, context.Response.StatusCode);
    }

    [Fact]
    public async Task CompanyProfile_GetAndUpdate_PersistsFieldsAndWritesAuditLog()
    {
        await using var db = CreateInMemoryDb();
        var (tenant, user) = await SeedTenantAndUserAsync(db, "Owner", "LedgerAI@2026!");

        var tenantContext = new TenantContext();
        tenantContext.SetTenant(tenant.Id, tenant.TenantCode);
        tenantContext.SetActor(user.Id, user.Role, user.UserCode);

        var tenantService = new TenantService(db, tenantContext, new AuditLogWriter(db), NullLogger<TenantService>.Instance);

        var getRes = await tenantService.GetCurrentCompanyAsync();
        Assert.True(getRes.IsSuccess);
        Assert.Equal(tenant.BusinessName, getRes.Value.BusinessName);

        var updateRes = await tenantService.UpdateCurrentCompanyAsync(new UpdateCompanyProfileDto
        {
            BusinessName = "Updated Traders Pvt Ltd",
            DomainSlug = "updated-traders",
            WhatsAppPhoneNumberId = "1234567890",
            NtnNo = "7654321-0",
            StrnNo = "03-01-9999-888-77",
            CurrencyCode = "pkr"
        }, user.Id);

        Assert.True(updateRes.IsSuccess);
        Assert.Equal("Updated Traders Pvt Ltd", updateRes.Value.BusinessName);
        Assert.Equal("PKR", updateRes.Value.CurrencyCode);
        Assert.Equal("7654321-0", updateRes.Value.NtnNo);

        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal("COMPANY_PROFILE_UPDATED", audit.ActionTaken);
        Assert.Equal(user.Id, audit.UserId);
    }

    [Fact]
    public async Task PermissionService_AndAuthorizationHandler_EnforceRoleDefaultsAndUserOverrides()
    {
        var dbName = $"PermTest-{Guid.NewGuid()}";
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddDbContext<LedgerDbContext>(opts => opts.UseInMemoryDatabase(dbName));
        services.AddScoped<TenantContext>();
        services.AddScoped<IAuditLogWriter, AuditLogWriter>();
        services.AddScoped<LedgerAI.Api.Core.Interfaces.ITenantProvider>(sp => sp.GetRequiredService<TenantContext>());
        services.AddScoped<IPermissionService, PermissionService>();

        await using var provider = services.BuildServiceProvider();
        Tenant tenant;
        User operatorUser;
        using (var scope = provider.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<LedgerDbContext>();
            (tenant, operatorUser) = await SeedTenantAndUserAsync(db, "Operator", "LedgerAI@2026!");
        }

        var handler = new PermissionAuthorizationHandler(provider.GetRequiredService<IServiceScopeFactory>());
        var principal = new ClaimsPrincipal(new ClaimsIdentity(new[]
        {
            new Claim("sub", operatorUser.Id.ToString()),
            new Claim("user_id", operatorUser.Id.ToString()),
            new Claim("tenant_id", tenant.Id.ToString()),
            new Claim("role", "Operator")
        }, "Bearer"));

        // Operator lacks orders.approve by default -> denied
        var deniedCtx = new AuthorizationHandlerContext(
            new[] { new PermissionRequirement(AppPermissions.OrdersApprove) },
            principal,
            null);
        await handler.HandleAsync(deniedCtx);
        Assert.False(deniedCtx.HasSucceeded);

        // Grant user-specific override for orders.approve -> allowed
        using (var scope = provider.CreateScope())
        {
            var tc = scope.ServiceProvider.GetRequiredService<TenantContext>();
            tc.SetTenant(tenant.Id, tenant.TenantCode);
            var permSvc = scope.ServiceProvider.GetRequiredService<IPermissionService>();
            var updateRes = await permSvc.UpdateUserPermissionsAsync(
                operatorUser.Id,
                new[] { new PermissionGrantDto { PermissionKey = AppPermissions.OrdersApprove, IsGranted = true } });
            Assert.True(updateRes.IsSuccess);
        }

        var allowedCtx = new AuthorizationHandlerContext(
            new[] { new PermissionRequirement(AppPermissions.OrdersApprove) },
            principal,
            null);
        await handler.HandleAsync(allowedCtx);
        Assert.True(allowedCtx.HasSucceeded);
    }

    [Fact]
    public async Task RegisterCompany_CreatesTenantOwnerAndAudit_AndRejectsDuplicateTenantCode()
    {
        await using var db = CreateInMemoryDb();
        var tenantContext = new TenantContext();
        var tenantService = new TenantService(db, tenantContext, new AuditLogWriter(db), NullLogger<TenantService>.Instance);

        var dto = new RegisterCompanyRequestDto
        {
            TenantCode = "ACME-PKR",
            BusinessName = "Acme Wholesale Traders",
            DomainSlug = "acme-pkr",
            NtnNo = "1122334-5",
            CurrencyCode = "pkr",
            OwnerUserCode = "owner-01",
            OwnerFullName = "Ali Khan",
            OwnerEmail = "ALI@ACME.PK",
            OwnerPassword = "StrongPassword@2026!"
        };

        var controller = CreateCompanyController(db, tenantContext, TestProvisioningKey, Environments.Production);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };
        controller.Request.Headers["X-Provisioning-Key"] = TestProvisioningKey;
        var response = await controller.RegisterCompany(dto, CancellationToken.None);
        Assert.IsType<CreatedResult>(response.Result);

        var registeredTenant = await db.Tenants.SingleAsync();
        var registeredOwner = await db.Users.SingleAsync();
        Assert.Equal("ACME-PKR", registeredTenant.TenantCode);
        Assert.Equal("PKR", registeredTenant.CurrencyCode);
        Assert.Equal("Owner", registeredOwner.Role);
        Assert.Equal("ali@acme.pk", registeredOwner.Email);
        Assert.True(AuthService.VerifyPassword("StrongPassword@2026!", registeredOwner.PasswordHash));
        var audit = await db.AuditLogs.SingleAsync();
        Assert.Equal("COMPANY_REGISTERED", audit.ActionTaken);
        Assert.Equal(registeredOwner.Id, audit.UserId);

        var duplicate = await tenantService.RegisterCompanyAsync(dto);
        Assert.True(duplicate.IsFailure);
        Assert.Contains("already exists", duplicate.Error);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("invalid-provisioning-key")]
    public async Task RegisterCompany_MissingOrInvalidProvisioningKey_ReturnsForbidden(string? providedKey)
    {
        await using var db = CreateInMemoryDb();
        var tenantContext = new TenantContext();
        var controller = CreateCompanyController(db, tenantContext, TestProvisioningKey, Environments.Production);
        var httpContext = new DefaultHttpContext();
        if (providedKey is not null)
            httpContext.Request.Headers["X-Provisioning-Key"] = providedKey;
        controller.ControllerContext = new ControllerContext { HttpContext = httpContext };

        var response = await controller.RegisterCompany(new RegisterCompanyRequestDto(), CancellationToken.None);

        var forbidden = Assert.IsType<ObjectResult>(response.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);
        Assert.Empty(await db.Tenants.ToListAsync());
    }

    [Fact]
    public async Task RegisterCompany_RequiresMasterTenantOwnerEvenWithValidProvisioningKey()
    {
        await using var db = CreateInMemoryDb();
        var tenantContext = new TenantContext();
        tenantContext.SetTenant(Guid.NewGuid(), "ACME-PKR");
        tenantContext.SetActor(Guid.NewGuid(), "Owner", "OWNER-001");
        var controller = CreateCompanyController(db, tenantContext, TestProvisioningKey, Environments.Production);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };
        controller.Request.Headers["X-Provisioning-Key"] = TestProvisioningKey;

        var response = await controller.RegisterCompany(new RegisterCompanyRequestDto(), CancellationToken.None);

        var forbidden = Assert.IsType<ObjectResult>(response.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);
        Assert.Empty(await db.Tenants.ToListAsync());
    }

    [Fact]
    public async Task RegisterCompany_DevelopmentUsesLocalProvisioningKeyWhenSecretIsBlank()
    {
        await using var db = CreateInMemoryDb();
        var tenantContext = new TenantContext();
        var controller = CreateCompanyController(db, tenantContext, null, Environments.Development);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };
        controller.Request.Headers["X-Provisioning-Key"] = "ledgerai-local-provisioning-key";

        var response = await controller.RegisterCompany(new RegisterCompanyRequestDto
        {
            TenantCode = "DEV-PKR",
            BusinessName = "Development Workspace",
            CurrencyCode = "PKR",
            OwnerUserCode = "OWNER-DEV",
            OwnerFullName = "Development Owner",
            OwnerEmail = "owner@dev.local",
            OwnerPassword = "StrongPassword@2026!"
        }, CancellationToken.None);

        Assert.IsType<CreatedResult>(response.Result);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public async Task RegisterCompany_ProductionDoesNotUseDevelopmentKeyWhenSecretIsBlank(string? configuredSecret)
    {
        await using var db = CreateInMemoryDb();
        var tenantContext = new TenantContext();
        var controller = CreateCompanyController(db, tenantContext, configuredSecret, Environments.Production);
        controller.ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext() };
        controller.Request.Headers["X-Provisioning-Key"] = "ledgerai-local-provisioning-key";

        var response = await controller.RegisterCompany(new RegisterCompanyRequestDto(), CancellationToken.None);

        var forbidden = Assert.IsType<ObjectResult>(response.Result);
        Assert.Equal(StatusCodes.Status403Forbidden, forbidden.StatusCode);
        Assert.Empty(await db.Tenants.ToListAsync());
    }

    private static CompanyController CreateCompanyController(
        LedgerDbContext db,
        TenantContext tenantContext,
        string? provisioningSecret,
        string environmentName)
    {
        var tenantService = new TenantService(db, tenantContext, new AuditLogWriter(db), NullLogger<TenantService>.Instance);
        tenantContext.SetTenant(Guid.NewGuid(), "MASTER-PKR");
        tenantContext.SetActor(Guid.NewGuid(), "Owner", "PLATFORM-OWNER");
        var permissionService = new PermissionService(
            db,
            tenantContext,
            new AuditLogWriter(db),
            NullLogger<PermissionService>.Instance);
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["TenantProvisioning:Secret"] = provisioningSecret
            })
            .Build();

        return new CompanyController(
            tenantService,
            permissionService,
            tenantContext,
            configuration,
            new TestWebHostEnvironment { EnvironmentName = environmentName });
    }

    private static LedgerDbContext CreateInMemoryDb() =>
        new(new DbContextOptionsBuilder<LedgerDbContext>()
            .UseInMemoryDatabase($"Phase2Test-{Guid.NewGuid()}")
            .Options);

    private static async Task<(Tenant Tenant, User User)> SeedTenantAndUserAsync(
        LedgerDbContext db,
        string role,
        string plainPassword)
    {
        var tenant = new Tenant
        {
            Id = Guid.NewGuid(),
            TenantCode = "TEST-PKR",
            BusinessName = "Test Wholesale",
            CurrencyCode = "PKR",
            IsActive = true
        };

        var user = new User
        {
            Id = Guid.NewGuid(),
            TenantId = tenant.Id,
            UserCode = $"{role.ToUpperInvariant()}-001",
            FullName = $"Test {role}",
            Email = $"{role.ToLowerInvariant()}@ledgerai.local",
            PasswordHash = HashPassword(plainPassword),
            Role = role,
            IsActive = true
        };

        db.Tenants.Add(tenant);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return (tenant, user);
    }

    private static string HashPassword(string plainText)
    {
        var salt = RandomNumberGenerator.GetBytes(16);
        var hash = Rfc2898DeriveBytes.Pbkdf2(plainText, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    private sealed class TestWebHostEnvironment : IWebHostEnvironment
    {
        public string ApplicationName { get; set; } = "LedgerAI.Api.Tests";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public string WebRootPath { get; set; } = string.Empty;
        public string EnvironmentName { get; set; } = Environments.Production;
        public string ContentRootPath { get; set; } = string.Empty;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
