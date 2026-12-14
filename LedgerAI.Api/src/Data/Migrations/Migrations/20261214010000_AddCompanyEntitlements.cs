using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LedgerAI.Api.src.Data.Migrations.Migrations;

public partial class AddCompanyEntitlements : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql(
            """
            ALTER TABLE IF EXISTS public.tenants
                ADD COLUMN IF NOT EXISTS allowed_features_json jsonb NOT NULL DEFAULT '{}'::jsonb;

            UPDATE public.tenants
            SET allowed_features_json =
                '{"module.catalog":true,"module.inventory":true,"module.orders":true,"module.invoicing":true,"module.credit_ledger":true,"module.reports":true,"feature.ai":true,"feature.pos":true,"feature.offline_sync":true,"platform.whatsapp":true,"platform.meta":true,"platform.email":true}'::jsonb
            WHERE allowed_features_json IS NULL OR allowed_features_json = '{}'::jsonb;

            ALTER TABLE IF EXISTS public.tenants
                ALTER COLUMN allowed_features_json SET DEFAULT '{}'::jsonb;
            ALTER TABLE IF EXISTS public.tenants
                ALTER COLUMN allowed_features_json SET NOT NULL;
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.Sql(
            "ALTER TABLE IF EXISTS public.tenants DROP COLUMN IF EXISTS allowed_features_json;");
    }
}
