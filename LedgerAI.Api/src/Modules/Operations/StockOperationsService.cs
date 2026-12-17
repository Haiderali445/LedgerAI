using LedgerAI.Api.Core.Common;
using LedgerAI.Api.Core.Enums;
using LedgerAI.Api.Core.Interfaces;
using LedgerAI.Api.Data.Context;
using LedgerAI.Api.Data.Dtos.Inventory;
using LedgerAI.Api.Modules.Inventory;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace LedgerAI.Api.Modules.Operations;

/// <summary>
/// Orchestrates atomic stock adjustments (ADJUSTMENT / DAMAGE_EXPIRY) and
/// inter-warehouse stock transfers (TRANSFER_OUT -> TRANSFER_IN) while keeping
/// stock_movements append-only and letting DB triggers sync stock_items.
/// </summary>
public class StockOperationsService : IStockOperationsService
{
    private readonly LedgerDbContext _context;
    private readonly ITenantProvider _tenantProvider;
    private readonly IAuditLogWriter _auditLogWriter;
    private readonly ILogger<StockOperationsService> _logger;

    public StockOperationsService(
        LedgerDbContext context,
        ITenantProvider tenantProvider,
        IAuditLogWriter auditLogWriter,
        ILogger<StockOperationsService> logger)
    {
        _context = context;
        _tenantProvider = tenantProvider;
        _auditLogWriter = auditLogWriter;
        _logger = logger;
    }

    public async Task<Result<StockMovement>> AdjustStockAsync(
        StockAdjustmentDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockMovement>("Tenant context is not set.");

        var delta = Round4(dto.QuantityDelta);
        if (delta == 0m)
            return Result.Failure<StockMovement>("QuantityDelta cannot be 0.");

        if (dto.IsDamageOrExpiry && delta > 0m)
            return Result.Failure<StockMovement>("DAMAGE_EXPIRY adjustments must have a negative QuantityDelta.");

        try
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var batch = await _context.StockBatches
                .FirstOrDefaultAsync(
                    b => b.TenantId == tenantId.Value
                         && b.Id == dto.BatchId
                         && b.WarehouseId == dto.WarehouseId
                         && b.ProductId == dto.ProductId,
                    cancellationToken);

            if (batch is null)
                return Result.Failure<StockMovement>("Stock batch not found for the specified warehouse and product.");

            var projectedOnHand = Round4(batch.QuantityOnHand + delta);
            if (projectedOnHand < batch.QuantityReserved)
                return Result.Failure<StockMovement>(
                    $"Adjustment would reduce QuantityOnHand ({projectedOnHand}) below QuantityReserved ({batch.QuantityReserved}).");

            batch.QuantityOnHand = projectedOnHand;

            var movement = new StockMovement
            {
                TenantId = tenantId.Value,
                WarehouseId = dto.WarehouseId,
                ProductId = dto.ProductId,
                BatchId = dto.BatchId,
                MovementType = dto.IsDamageOrExpiry ? StockMovementType.DamageExpiry : StockMovementType.Adjustment,
                QuantityDelta = delta,
                UnitCost = Round4(batch.UnitCost),
                ReferenceType = dto.IsDamageOrExpiry ? "DAMAGE_EXPIRY" : "ADJUSTMENT",
                ReferenceId = Guid.NewGuid(),
                Notes = string.IsNullOrWhiteSpace(dto.Notes) ? null : dto.Notes.Trim(),
                CreatedBy = actorId
            };

            await _context.StockMovements.AddAsync(movement, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "STOCK_ADJUSTED",
                "StockBatch",
                batch.Id,
                newValues: new { batch.WarehouseId, batch.ProductId, MovementType = movement.MovementType.ToString(), QuantityDelta = delta, ProjectedOnHand = projectedOnHand },
                userId: actorId,
                cancellationToken: cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(movement);
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error adjusting stock batch {BatchId} for tenant {TenantId}", dto.BatchId, tenantId);
            return Result.Failure<StockMovement>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation adjusting stock batch {BatchId} for tenant {TenantId}", dto.BatchId, tenantId);
            return Result.Failure<StockMovement>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error adjusting stock batch {BatchId} for tenant {TenantId}", dto.BatchId, tenantId);
            return Result.Failure<StockMovement>(ex.Message);
        }
    }

    public async Task<Result<StockTransferResult>> TransferStockAsync(
        StockTransferDto dto,
        Guid? actorId = null,
        CancellationToken cancellationToken = default)
    {
        var tenantId = _tenantProvider.GetCurrentTenantId();
        if (!tenantId.HasValue || tenantId.Value == Guid.Empty)
            return Result.Failure<StockTransferResult>("Tenant context is not set.");

        if (dto.SourceWarehouseId == dto.DestinationWarehouseId)
            return Result.Failure<StockTransferResult>("SourceWarehouseId and DestinationWarehouseId must be different.");

        var qty = Round4(dto.Quantity);
        if (qty <= 0m)
            return Result.Failure<StockTransferResult>("Transfer Quantity must be greater than 0.");

        try
        {
            var destWarehouseActive = await _context.Warehouses
                .AsNoTracking()
                .AnyAsync(w => w.TenantId == tenantId.Value && w.Id == dto.DestinationWarehouseId && w.IsActive, cancellationToken);

            if (!destWarehouseActive)
                return Result.Failure<StockTransferResult>("Active destination warehouse not found.");

            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);

            var sourceBatch = await _context.StockBatches
                .FirstOrDefaultAsync(
                    b => b.TenantId == tenantId.Value
                         && b.Id == dto.SourceBatchId
                         && b.WarehouseId == dto.SourceWarehouseId
                         && b.ProductId == dto.ProductId,
                    cancellationToken);

            if (sourceBatch is null)
                return Result.Failure<StockTransferResult>("Source stock batch not found for the specified warehouse and product.");

            var available = Round4(sourceBatch.QuantityOnHand - sourceBatch.QuantityReserved);
            if (available < qty)
                return Result.Failure<StockTransferResult>(
                    $"Insufficient unreserved stock in source batch (required: {qty}, available: {available}).");

            sourceBatch.QuantityOnHand = Round4(sourceBatch.QuantityOnHand - qty);

            var destBatch = await _context.StockBatches
                .FirstOrDefaultAsync(
                    b => b.TenantId == tenantId.Value
                         && b.WarehouseId == dto.DestinationWarehouseId
                         && b.ProductId == dto.ProductId
                         && b.BatchCode == sourceBatch.BatchCode,
                    cancellationToken);

            if (destBatch is null)
            {
                destBatch = new StockBatch
                {
                    TenantId = tenantId.Value,
                    WarehouseId = dto.DestinationWarehouseId,
                    ProductId = dto.ProductId,
                    BatchCode = sourceBatch.BatchCode,
                    UnitCost = Round4(sourceBatch.UnitCost),
                    QuantityOnHand = qty,
                    QuantityReserved = 0m,
                    ManufacturedAt = sourceBatch.ManufacturedAt,
                    ExpiresAt = sourceBatch.ExpiresAt
                };

                await _context.StockBatches.AddAsync(destBatch, cancellationToken);
                await _context.SaveChangesAsync(cancellationToken);
            }
            else
            {
                destBatch.QuantityOnHand = Round4(destBatch.QuantityOnHand + qty);
            }

            var transferRefId = Guid.NewGuid();
            var notes = string.IsNullOrWhiteSpace(dto.Notes)
                ? $"Transfer {sourceBatch.BatchCode} from {dto.SourceWarehouseId} to {dto.DestinationWarehouseId}"
                : dto.Notes.Trim();

            var outMovement = new StockMovement
            {
                TenantId = tenantId.Value,
                WarehouseId = dto.SourceWarehouseId,
                ProductId = dto.ProductId,
                BatchId = sourceBatch.Id,
                MovementType = StockMovementType.TransferOut,
                QuantityDelta = -qty,
                UnitCost = Round4(sourceBatch.UnitCost),
                ReferenceType = "TRANSFER",
                ReferenceId = transferRefId,
                Notes = notes,
                CreatedBy = actorId
            };

            var inMovement = new StockMovement
            {
                TenantId = tenantId.Value,
                WarehouseId = dto.DestinationWarehouseId,
                ProductId = dto.ProductId,
                BatchId = destBatch.Id,
                MovementType = StockMovementType.TransferIn,
                QuantityDelta = qty,
                UnitCost = Round4(sourceBatch.UnitCost),
                ReferenceType = "TRANSFER",
                ReferenceId = transferRefId,
                Notes = notes,
                CreatedBy = actorId
            };

            await _context.StockMovements.AddRangeAsync(new[] { outMovement, inMovement }, cancellationToken);
            await _auditLogWriter.WriteAsync(
                tenantId.Value,
                "STOCK_TRANSFERRED",
                "StockBatch",
                sourceBatch.Id,
                newValues: new { TransferReferenceId = transferRefId, dto.SourceWarehouseId, dto.DestinationWarehouseId, dto.ProductId, DestinationBatchId = destBatch.Id, Quantity = qty },
                userId: actorId,
                cancellationToken: cancellationToken);
            await _context.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return Result.Success(new StockTransferResult
            {
                TransferReferenceId = transferRefId,
                SourceBatchId = sourceBatch.Id,
                DestinationBatchId = destBatch.Id,
                QuantityTransferred = qty,
                OutMovement = outMovement,
                InMovement = inMovement
            });
        }
        catch (PostgresException pg)
        {
            _logger.LogWarning(pg, "PostgreSQL error transferring stock batch {BatchId} for tenant {TenantId}", dto.SourceBatchId, tenantId);
            return Result.Failure<StockTransferResult>(MapPostgresError(pg));
        }
        catch (DbUpdateException ex)
        {
            _logger.LogWarning(ex, "Database constraint violation transferring stock batch {BatchId} for tenant {TenantId}", dto.SourceBatchId, tenantId);
            return Result.Failure<StockTransferResult>(MapDbConstraintError(ex));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error transferring stock batch {BatchId} for tenant {TenantId}", dto.SourceBatchId, tenantId);
            return Result.Failure<StockTransferResult>(ex.Message);
        }
    }

    private static decimal Round4(decimal value) =>
        Math.Round(value, 4, MidpointRounding.AwayFromZero);

    private static string MapPostgresError(PostgresException pg) =>
        pg.SqlState switch
        {
            "23505" => "Duplicate stock batch code for destination warehouse and product.",
            "23503" => "Referenced tenant, warehouse, product, or batch does not exist.",
            "23514" => "Stock adjustment or transfer violates a database check constraint.",
            _ => pg.MessageText
        };

    private static string MapDbConstraintError(DbUpdateException ex) =>
        ex.InnerException is PostgresException pg
            ? MapPostgresError(pg)
            : ex.Message;
}
