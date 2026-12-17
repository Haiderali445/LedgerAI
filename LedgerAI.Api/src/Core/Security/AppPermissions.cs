namespace LedgerAI.Api.Core.Security;

public static class AppPermissions
{
    public const string PolicyPrefix = "perm:";

    public const string CatalogView = "catalog.view";
    public const string CatalogManage = "catalog.manage";

    public const string InventoryView = "inventory.view";
    public const string InventoryManage = "inventory.manage";
    public const string InventoryAdjust = "inventory.adjust";

    public const string OrdersView = "orders.view";
    public const string OrdersCreate = "orders.create";
    public const string OrdersApprove = "orders.approve";
    public const string OrdersReject = "orders.reject";
    public const string OrdersCancel = "orders.cancel";
    public const string OrdersDelete = "orders.delete";

    public const string InvoicesView = "invoices.view";
    public const string InvoicesCreate = "invoices.create";
    public const string InvoicesPay = "invoices.pay";
    public const string InvoicesReturn = "invoices.return";
    public const string InvoicesVoid = "invoices.void";

    public const string AccountsView = "accounts.view";
    public const string AccountsManage = "accounts.manage";
    public const string LedgerPost = "ledger.post";
    public const string LedgerReverse = "ledger.reverse";
    public const string LedgerAllocate = "ledger.allocate";

    public const string CompanyManage = "company.manage";
    public const string UsersManage = "users.manage";
    public const string ReportsView = "reports.view";
    public const string ReportsMargins = "reports.margins";
    public const string AiUse = "ai.use";
    public const string WhatsAppManage = "messaging.whatsapp.manage";
    public const string MetaManage = "messaging.meta.manage";
    public const string EmailManage = "messaging.email.manage";

    public static readonly IReadOnlyList<string> All = new[]
    {
        CatalogView, CatalogManage,
        InventoryView, InventoryManage, InventoryAdjust,
        OrdersView, OrdersCreate, OrdersApprove, OrdersReject, OrdersCancel, OrdersDelete,
        InvoicesView, InvoicesCreate, InvoicesPay, InvoicesReturn, InvoicesVoid,
        AccountsView, AccountsManage, LedgerPost, LedgerReverse, LedgerAllocate,
        CompanyManage, UsersManage,
        ReportsView, ReportsMargins,
        AiUse, WhatsAppManage, MetaManage, EmailManage
    };

    public static IReadOnlySet<string> GetDefaultPermissionsForRole(string? role) =>
        role switch
        {
            AppRoles.Owner => All.ToHashSet(StringComparer.OrdinalIgnoreCase),
            AppRoles.Admin => All.ToHashSet(StringComparer.OrdinalIgnoreCase),
            AppRoles.Manager => new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                CatalogView, CatalogManage,
                InventoryView, InventoryManage, InventoryAdjust,
                OrdersView, OrdersCreate, OrdersApprove, OrdersReject, OrdersCancel,
                InvoicesView, InvoicesCreate, InvoicesPay, InvoicesReturn,
                AccountsView, AccountsManage, LedgerPost, LedgerAllocate,
                ReportsView, ReportsMargins
            },
            AppRoles.Operator => new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                CatalogView,
                InventoryView,
                OrdersView, OrdersCreate,
                InvoicesView, InvoicesCreate, InvoicesPay,
                AccountsView, LedgerPost, LedgerAllocate,
                ReportsView
            },
            AppRoles.Viewer => new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                CatalogView,
                InventoryView,
                OrdersView,
                InvoicesView,
                AccountsView,
                ReportsView
            },
            _ => new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        };
}
