using LedgerAI.Api.Core.Security;
using LedgerAI.Api.Data.Dtos.Common;
using LedgerAI.Api.Data.Dtos.Operations;
using LedgerAI.Api.Modules.Operations;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LedgerAI.Api.Controllers;

[ApiController]
[Authorize(Policy = AppPermissions.PolicyPrefix + AppPermissions.ReportsView)]
[Route("api/[controller]")]
public class AuditController : ControllerBase
{
    private readonly IAuditLogQueryService _auditLogQueryService;

    public AuditController(IAuditLogQueryService auditLogQueryService)
    {
        _auditLogQueryService = auditLogQueryService;
    }

    [HttpGet]
    public async Task<ActionResult<ApiResponseDto<IReadOnlyList<AuditLogDto>>>> GetAuditLogs(
        [FromQuery] string? search,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] int? limit,
        CancellationToken cancellationToken)
    {
        var result = await _auditLogQueryService.GetLogsAsync(search, from, to, limit, cancellationToken);
        if (result.IsFailure)
            return BadRequest(ApiResponseDto<IReadOnlyList<AuditLogDto>>.Fail(result.Error!));
        return Ok(ApiResponseDto<IReadOnlyList<AuditLogDto>>.Ok(result.Value));
    }
}
