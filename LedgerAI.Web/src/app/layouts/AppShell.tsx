import React, { useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Bot,
  Boxes,
  ClipboardList,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { APP_ENTITLEMENTS, APP_PERMISSIONS } from '@/constants/permissions';
import { NAV_SHORTCUTS, SHORTCUTS } from '@/constants/shortcuts';
import { useHotkeys } from '@/core/keyboard/useHotkeys';
import { useOnlineStatus } from '@/core/pwa/networkStatus';
import { useTenant } from '@/core/tenant/tenantStore';
import { useAuth } from '@/core/auth/authStore';
import { ModuleNavItem } from '@/components/navigation/ModuleNavItem';
import { UserAccountMenu } from '@/components/navigation/UserAccountMenu';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { LedgeDrawerShell } from '@/features/ledge/LedgeDrawerShell';
import { cn } from '@/lib/cn';
import { UserRole } from '@/types/enums';

const RAIL_STORAGE_KEY = 'ledgerai_rail_collapsed';

export interface AppShellProps {
  pageTitle: string;
  moduleLabel: string;
  primaryInputHint?: string;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  pageTitle,
  moduleLabel,
  primaryInputHint,
  children,
}) => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(RAIL_STORAGE_KEY) === 'true';
  });
  const [ledgeOpen, setLedgeOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const commandInputRef = useRef<HTMLInputElement>(null);
  const isOnline = useOnlineStatus();
  const tenant = useTenant();
  const { user, hasEntitlement, hasPermission } = useAuth();
  const isPlatformOwner = user?.isPlatformTenant === true &&
    user.role.toLowerCase() === UserRole.Owner.toLowerCase();
  const canOpenCompanyWorkspace = isPlatformOwner ||
    user?.role.toLowerCase() === UserRole.Owner.toLowerCase() ||
    user?.role.toLowerCase() === UserRole.Admin.toLowerCase();
  const canAccessCatalog = hasEntitlement(APP_ENTITLEMENTS.CATALOG) &&
    hasPermission(APP_PERMISSIONS.CATALOG_VIEW);
  const canAccessInventory = hasEntitlement(APP_ENTITLEMENTS.INVENTORY) &&
    hasPermission(APP_PERMISSIONS.INVENTORY_VIEW);

  const toggleRail = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(RAIL_STORAGE_KEY, String(next));
      }
      return next;
    });
  };

  const navSections: Array<{
    label: string;
    items: Array<{
      to: string;
      label: string;
      icon: LucideIcon;
      shortcut: string;
      combo: string;
      entitlement?: string;
      entitlements?: string[];
      permission?: string;
      permissions?: string[];
      visible?: boolean;
    }>;
  }> = useMemo(
    () => {
      const sections: Array<{
        label: string;
        items: Array<{
          to: string;
          label: string;
          icon: LucideIcon;
          shortcut: string;
          combo: string;
          entitlement?: string;
          entitlements?: string[];
          permission?: string;
          permissions?: string[];
          visible?: boolean;
        }>;
      }> = [
      {
        label: 'Operations',
        items: [
          {
            to: ROUTES.APP.DASHBOARD,
            label: 'Dashboard',
            icon: LayoutDashboard,
            shortcut: NAV_SHORTCUTS.DASHBOARD.label,
            combo: NAV_SHORTCUTS.DASHBOARD.combo,
          },
          {
            to: ROUTES.APP.COMMAND_CENTER,
            label: 'Command Center',
            icon: Activity,
            shortcut: NAV_SHORTCUTS.COMMAND_CENTER.label,
            combo: NAV_SHORTCUTS.COMMAND_CENTER.combo,
          },
          {
            to: ROUTES.APP.AI_INGRESS,
            label: 'AI Ingress',
            icon: Inbox,
            shortcut: NAV_SHORTCUTS.AI_INGRESS.label,
            combo: NAV_SHORTCUTS.AI_INGRESS.combo,
            entitlement: APP_ENTITLEMENTS.AI,
          },
          {
            to: ROUTES.APP.ORDERS,
            label: 'Orders',
            icon: ClipboardList,
            shortcut: NAV_SHORTCUTS.ORDERS.label,
            combo: NAV_SHORTCUTS.ORDERS.combo,
            entitlement: APP_ENTITLEMENTS.ORDERS,
            permission: APP_PERMISSIONS.ORDERS_VIEW,
          },
          {
            to: canAccessCatalog ? ROUTES.APP.CATALOG : ROUTES.APP.INVENTORY,
            label: 'Catalog & Inventory',
            icon: Boxes,
            shortcut: NAV_SHORTCUTS.CATALOG_INVENTORY.label,
            combo: NAV_SHORTCUTS.CATALOG_INVENTORY.combo,
            visible: canAccessCatalog || canAccessInventory,
          },
        ],
      },
      {
        label: 'Finance',
        items: [
          {
            to: ROUTES.APP.ACCOUNTS,
            label: 'Accounts',
            icon: BookOpenCheck,
            shortcut: NAV_SHORTCUTS.ACCOUNTS.label,
            combo: NAV_SHORTCUTS.ACCOUNTS.combo,
            entitlement: APP_ENTITLEMENTS.CREDIT_LEDGER,
            permission: APP_PERMISSIONS.ACCOUNTS_VIEW,
          },
          {
            to: ROUTES.APP.INVOICES,
            label: 'Invoices',
            icon: FileSpreadsheet,
            shortcut: NAV_SHORTCUTS.INVOICES.label,
            combo: NAV_SHORTCUTS.INVOICES.combo,
            entitlement: APP_ENTITLEMENTS.INVOICING,
            permission: APP_PERMISSIONS.INVOICES_VIEW,
          },
        ],
      },
      {
        label: 'Intelligence',
        items: [
          {
            to: ROUTES.APP.AUDIT,
            label: 'Audit & Reports',
            icon: BarChart3,
            shortcut: NAV_SHORTCUTS.AUDIT_REPORTS.label,
            combo: NAV_SHORTCUTS.AUDIT_REPORTS.combo,
          },
        ],
      },
      ];
      return sections.map((section) => ({
        ...section,
        items: section.items.filter((item) =>
        item.visible !== false &&
        (!item.entitlement || hasEntitlement(item.entitlement)) &&
        (!item.entitlements || item.entitlements.some(hasEntitlement)) &&
        (!item.permission || hasPermission(item.permission)) &&
        (!item.permissions || item.permissions.some(hasPermission))
        ),
      })).filter((section) => section.items.length > 0);
    },
    [canAccessCatalog, canAccessInventory, hasEntitlement, hasPermission]
  );

  const hotkeyBindings = useMemo(
    () => [
      // Live F1-F10 module navigation shortcuts (ignored inside inputs)
      ...navSections.flatMap((section) =>
        section.items.map((item) => ({
          combo: item.combo,
          allowInInputs: false,
          handler: () => {
            navigate(item.to);
            setSidebarOpen(false);
          },
        }))
      ),
      {
        combo: SHORTCUTS.COMMAND_PALETTE.combo,
        allowInInputs: true,
        handler: () => {
          commandInputRef.current?.focus();
          commandInputRef.current?.select();
        },
      },
      {
        combo: SHORTCUTS.SIDEBAR_TOGGLE.combo,
        allowInInputs: true,
        handler: toggleRail,
      },
      {
        combo: SHORTCUTS.LEDGE_DRAWER.combo,
        allowInInputs: true,
        handler: () => setLedgeOpen((prev) => !prev),
      },
      {
        combo: SHORTCUTS.CLOSE_PANEL.combo,
        allowInInputs: true,
        handler: () => {
          if (document.activeElement === commandInputRef.current) {
            commandInputRef.current?.blur();
          }
          setLedgeOpen(false);
          setSidebarOpen(false);
        },
      },
    ],
    [navSections, navigate]
  );

  useHotkeys(hotkeyBindings);

  const renderSidebarContent = (isCollapsed: boolean) => (
    <div className="flex flex-col h-full bg-pine text-ink-inverse">
      <div
        className={cn(
          'h-14 flex items-center border-b border-parchment/15 shrink-0',
          isCollapsed ? 'justify-center px-2' : 'justify-between px-4'
        )}
      >
        {!isCollapsed && (
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-md bg-parchment text-pine font-heading font-extrabold flex items-center justify-center text-xs shrink-0">
              L
            </div>
            <div className="min-w-0">
              <p className="font-heading font-bold text-sm tracking-tight truncate">LedgerAI</p>
              <p className="text-[10px] font-mono text-ink-inverse/70 truncate">
                Tenant: {tenant.tenantCode} · PKR
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={toggleRail}
          title={
            isCollapsed
              ? `Expand rail (${SHORTCUTS.SIDEBAR_TOGGLE.label})`
              : `Collapse rail (${SHORTCUTS.SIDEBAR_TOGGLE.label})`
          }
          aria-label={isCollapsed ? 'Expand navigation rail' : 'Collapse navigation rail'}
          className="hidden lg:inline-flex p-1.5 rounded-md text-ink-inverse/80 hover:text-ink-inverse hover:bg-surface/10 transition-colors"
        >
          {isCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1 rounded-md text-ink-inverse/80 hover:text-ink-inverse"
          aria-label="Close navigation rail"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className={cn('flex-1 overflow-y-auto py-4 space-y-5', isCollapsed ? 'px-2' : 'px-3')}>
        {navSections.map((section) => (
          <div key={section.label}>
            {!isCollapsed && (
              <p className="px-2.5 mb-1.5 text-[10px] font-mono uppercase tracking-wider text-ink-inverse/55">
                {section.label}
              </p>
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <ModuleNavItem
                  key={item.to}
                  to={item.to}
                  label={item.label}
                  icon={item.icon}
                  shortcut={item.shortcut}
                  collapsed={isCollapsed}
                  onClick={() => setSidebarOpen(false)}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className={cn('border-t border-parchment/15 text-xs shrink-0', isCollapsed ? 'p-2' : 'p-3')}>
        {isCollapsed ? (
          <div
            title={`${user?.fullName || 'Guest'} · ${user?.role || 'Viewer'}`}
            className="mx-auto flex h-9 w-9 items-center justify-center rounded-md border border-parchment/15 bg-surface/10 font-mono text-[11px] font-semibold text-ink-inverse"
          >
            {(user?.fullName || 'GU').slice(0, 2).toUpperCase()}
          </div>
        ) : (
          <div className="rounded-md bg-surface/10 border border-parchment/15 px-3 py-2">
            <div className="min-w-0">
              <p className="font-medium text-ink-inverse truncate">
                {user?.fullName || 'Workspace Preview'}
              </p>
              <p className="text-[11px] font-mono text-ink-inverse/70 truncate">
                {user?.role || 'Owner'} · {tenant.companyName}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-ink-primary flex">
      <a
        href="#main-content"
        className="sr-only absolute left-3 top-3 z-50 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#113829] focus:not-sr-only focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
      >
        Skip to content
      </a>
      <aside
        className={cn(
          'hidden lg:block shrink-0 border-r border-borderStrong transition-[width] duration-200 ease-out',
          railCollapsed ? 'w-16' : 'w-64'
        )}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(railCollapsed)}</div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-pine/50" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-drawer">
            {renderSidebarContent(false)}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-16 bg-white border-b border-stone-200 shadow-sm px-4 lg:px-6 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded-md border border-borderSubtle text-ink-secondary hover:bg-elevated"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-wider text-ink-muted truncate">
                {moduleLabel}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-ink-primary truncate">{pageTitle}</h1>
            </div>
          </div>

          <div className="hidden md:flex items-center flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                placeholder={primaryInputHint || 'Jump to order, account, product, or invoice...'}
                className="w-full pl-8 pr-16 py-1.5 text-xs rounded-md bg-elevated border border-borderSubtle text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-pine"
              />
              <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-ink-muted bg-surface border border-borderSubtle px-1.5 py-0.5 rounded-sm">
                {SHORTCUTS.COMMAND_PALETTE.label}
              </kbd>
            </div>
          </div>

          <nav aria-label="Workspace switcher" className="order-last flex basis-full items-center justify-center gap-0.5 overflow-x-auto rounded-lg border border-stone-200 bg-stone-50 p-1 md:order-none md:basis-auto">
            {isPlatformOwner && (
              <NavLink
                to={ROUTES.APP.PLATFORM}
                end
                className={({ isActive }) => cn(
                  'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]',
                  isActive ? 'bg-[#113829] text-white' : 'text-stone-700 hover:bg-stone-100'
                )}
              >
                Platform
              </NavLink>
            )}
            {canOpenCompanyWorkspace && (
              <NavLink
                to={ROUTES.APP.COMPANY_DASHBOARD}
                end
                className={({ isActive }) => cn(
                  'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]',
                  isActive ? 'bg-[#113829] text-white' : 'text-stone-700 hover:bg-stone-100'
                )}
              >
                Company
              </NavLink>
            )}
            <NavLink
              to={ROUTES.APP.DASHBOARD}
              end
              className={({ isActive }) => cn(
                'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]',
                isActive ? 'bg-[#113829] text-white' : 'text-stone-700 hover:bg-stone-100'
              )}
            >
              Operations
            </NavLink>
          </nav>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="hidden rounded-full bg-emerald-100 px-2.5 py-1 text-[9px] font-bold tracking-wider text-emerald-950 sm:inline-flex">
              OPERATIONS ERP
            </span>
            <Badge variant={isOnline ? 'success' : 'warning'} size="sm" className="gap-1 font-mono">
              {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
            </Badge>

            <Button
              variant={ledgeOpen ? 'primary' : 'outline'}
              size="sm"
              onClick={() => setLedgeOpen((prev) => !prev)}
              title={SHORTCUTS.LEDGE_DRAWER.behavior}
              className="gap-1.5"
            >
              <Bot className="w-3.5 h-3.5 text-brass" />
              <span>Ledge</span>
              <kbd className="hidden sm:inline text-[10px] font-mono opacity-75">
                {SHORTCUTS.LEDGE_DRAWER.label}
              </kbd>
            </Button>
            <UserAccountMenu />
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 outline-none lg:p-6 min-w-0">{children}</main>
      </div>

      <LedgeDrawerShell isOpen={ledgeOpen} onClose={() => setLedgeOpen(false)} />
    </div>
  );
};
