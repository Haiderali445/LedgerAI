using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Modules.TenantAdmin;
using Microsoft.EntityFrameworkCore;

namespace LedgerAI.Api.Core.Security;

public class TenantResolutionMiddleware
{
    private readonly RequestDelegate _next;

    public TenantResolutionMiddleware(RequestDelegate next)
    {
        _next = next;
    }

    public async Task InvokeAsync(HttpContext context, TenantContext tenantContext, LedgerDbContext dbContext)
    {
        if (IsPublicPath(context.Request.Path))
        {
            await _next(context);
            return;
        }

        var headerTenantText = context.Request.Headers["X-Tenant-Id"].FirstOrDefault();
        var hasHeaderTenant = Guid.TryParse(headerTenantText, out var headerTenantId) && headerTenantId != Guid.Empty;

        if (context.User.Identity?.IsAuthenticated == true)
        {
            var claimTenantText = context.User.FindFirst("tenant_id")?.Value
                                  ?? context.User.FindFirst("TenantId")?.Value;

            if (!Guid.TryParse(claimTenantText, out var claimTenantId) || claimTenantId == Guid.Empty)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(
                    ApiResponseDto<object>.Fail("Authenticated token is missing a valid tenant_id claim."),
                    context.RequestAborted);
                return;
            }

            if (hasHeaderTenant && headerTenantId != claimTenantId)
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(
                    ApiResponseDto<object>.Fail("Cross-tenant access denied: X-Tenant-Id does not match authenticated user's tenant."),
                    context.RequestAborted);
                return;
            }

            var tenant = await dbContext.Tenants
                .AsNoTracking()
                .Where(t => t.Id == claimTenantId && t.IsActive)
                .Select(t => new { t.Id, t.TenantCode, t.IsPlatformTenant, t.AllowedFeaturesJson })
                .FirstOrDefaultAsync(context.RequestAborted);

            if (tenant is null)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(
                    ApiResponseDto<object>.Fail("Invalid or inactive tenant."),
                    context.RequestAborted);
                return;
            }

            var tenantCode = context.User.FindFirst("tenant_code")?.Value ?? tenant.TenantCode;
            tenantContext.SetTenant(tenant.Id, tenantCode);
            context.Items["TenantId"] = tenant.Id;

            var userIdText = context.User.FindFirst("user_id")?.Value ?? context.User.FindFirst("sub")?.Value;
            Guid? userId = Guid.TryParse(userIdText, out var parsedUserId) && parsedUserId != Guid.Empty
                ? parsedUserId
                : null;
            var role = context.User.FindFirst("role")?.Value;
            var userCode = context.User.FindFirst("user_code")?.Value;
            tenantContext.SetActor(userId, role, userCode);

            var requiredEntitlement = CompanyEntitlements.RequiredForPath(context.Request.Path);
            if (!tenant.IsPlatformTenant &&
                requiredEntitlement is not null &&
                !CompanyEntitlements.IsEnabled(tenant.AllowedFeaturesJson, requiredEntitlement))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(
                    ApiResponseDto<object>.Fail($"This company is not entitled to use '{requiredEntitlement}'."),
                    context.RequestAborted);
                return;
            }

            await _next(context);
            return;
        }

        if (hasHeaderTenant)
        {
            var tenant = await dbContext.Tenants
                .AsNoTracking()
                .Where(t => t.Id == headerTenantId && t.IsActive)
                .Select(t => new { t.Id, t.TenantCode })
                .FirstOrDefaultAsync(context.RequestAborted);

            if (tenant is null)
            {
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(
                    ApiResponseDto<object>.Fail("Invalid or inactive tenant."),
                    context.RequestAborted);
                return;
            }

            tenantContext.SetTenant(tenant.Id, tenant.TenantCode);
            context.Items["TenantId"] = tenant.Id;
        }

        await _next(context);
    }

    private static bool IsPublicPath(PathString path) =>
        path.StartsWithSegments("/health") ||
        path.StartsWithSegments("/api/metadata") ||
        path.StartsWithSegments("/api/webhooks") ||
        path.StartsWithSegments("/api/auth/login");
}
