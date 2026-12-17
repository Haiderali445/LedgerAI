using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LedgerAI.Api.src.Data.Migrations.Migrations
{
    /// <inheritdoc />
    public partial class AddPlatformTenantFlag : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "is_platform_tenant",
                table: "tenants",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.Sql(
                """
                UPDATE public.tenants
                SET is_platform_tenant = TRUE
                WHERE tenant_code = 'MASTER-PKR';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "is_platform_tenant",
                table: "tenants");
        }
    }
}
