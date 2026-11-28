using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Common;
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

        var tenantIdText = context.Request.Headers["X-Tenant-Id"].FirstOrDefault()
                           ?? context.User.FindFirst("tenant_id")?.Value
                           ?? context.User.FindFirst("TenantId")?.Value;

        if (Guid.TryParse(tenantIdText, out var tenantId) && tenantId != Guid.Empty)
        {
            var tenant = await dbContext.Tenants
                .AsNoTracking()
                .Where(t => t.Id == tenantId && t.IsActive)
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

            var tenantCode = context.User.FindFirst("tenant_code")?.Value ?? tenant.TenantCode;
            tenantContext.SetTenant(tenant.Id, tenantCode);
            context.Items["TenantId"] = tenant.Id;
        }

        await _next(context);
    }

    private static bool IsPublicPath(PathString path) =>
        path.StartsWithSegments("/health") ||
        path.StartsWithSegments("/api/metadata") ||
        path.StartsWithSegments("/api/webhooks");
}
