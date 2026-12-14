using System.Text.Json;
using Microsoft.AspNetCore.Http;

namespace LedgerAI.Api.Core.Security;

public static class CompanyEntitlements
{
    public const string Catalog = "module.catalog";
    public const string Inventory = "module.inventory";
    public const string Orders = "module.orders";
    public const string Invoicing = "module.invoicing";
    public const string CreditLedger = "module.credit_ledger";
    public const string Reports = "module.reports";
    public const string Ai = "feature.ai";
    public const string Pos = "feature.pos";
    public const string OfflineSync = "feature.offline_sync";
    public const string WhatsApp = "platform.whatsapp";
    public const string Meta = "platform.meta";
    public const string Email = "platform.email";

    public static IReadOnlyList<string> AllKeys { get; } =
    [
        Catalog, Inventory, Orders, Invoicing, CreditLedger, Reports,
        Ai, Pos, OfflineSync, WhatsApp, Meta, Email
    ];

    public static IReadOnlyDictionary<string, bool> NewCompanyDefaults { get; } =
        new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase)
        {
            [Catalog] = true,
            [Inventory] = true,
            [Orders] = true,
            [Invoicing] = true,
            [CreditLedger] = true,
            [Reports] = true,
            [Ai] = false,
            [Pos] = false,
            [OfflineSync] = false,
            [WhatsApp] = false,
            [Meta] = false,
            [Email] = false
        };

    public static IReadOnlyDictionary<string, bool> ExistingCompanyDefaults { get; } =
        AllKeys.ToDictionary(key => key, _ => true, StringComparer.OrdinalIgnoreCase);

    public static Dictionary<string, bool> Parse(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
            return new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);

        try
        {
            var values = JsonSerializer.Deserialize<Dictionary<string, bool>>(json ?? "{}");
            return values is null
                ? new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase)
                : new Dictionary<string, bool>(values, StringComparer.OrdinalIgnoreCase);
        }
        catch (JsonException)
        {
            return new Dictionary<string, bool>(StringComparer.OrdinalIgnoreCase);
        }
    }

    public static Dictionary<string, bool> MergeWithCanonicalKeys(string? json)
    {
        var stored = Parse(json);
        return AllKeys.ToDictionary(
            key => key,
            key => stored.TryGetValue(key, out var enabled)
                ? enabled
                : ExistingCompanyDefaults[key],
            StringComparer.OrdinalIgnoreCase);
    }

    public static bool IsEnabled(string? json, string entitlementKey) =>
        MergeWithCanonicalKeys(json).TryGetValue(entitlementKey, out var enabled) && enabled;

    public static string? RequiredForPath(PathString path)
    {
        if (path.StartsWithSegments("/api/catalog")) return Catalog;
        if (path.StartsWithSegments("/api/inventory")) return Inventory;
        if (path.StartsWithSegments("/api/orders")) return Orders;
        if (path.StartsWithSegments("/api/invoices")) return Invoicing;
        if (path.StartsWithSegments("/api/accounts")) return CreditLedger;
        if (path.StartsWithSegments("/api/reports") || path.StartsWithSegments("/api/audit")) return Reports;
        if (path.StartsWithSegments("/api/aichat")) return Ai;
        if (path.StartsWithSegments("/api/pos")) return Pos;
        if (path.StartsWithSegments("/api/whatsapp")) return WhatsApp;
        if (path.StartsWithSegments("/api/meta")) return Meta;
        if (path.StartsWithSegments("/api/email")) return Email;
        if (path.StartsWithSegments("/hubs/ledger")) return OfflineSync;
        return null;
    }
}
