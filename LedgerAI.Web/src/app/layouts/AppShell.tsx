import React, { useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BookOpenCheck,
  Bot,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  Inbox,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShoppingCart,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ROUTE_METADATA, ROUTES } from '@/constants/routes';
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

interface NavChild {
  to: string;
  label: string;
}

interface NavItemConfig {
  to: string;
  label: string;
  icon: LucideIcon;
  shortcut: string;
  combo: string;
  entitlement?: string;
  permission?: string;
  visible?: boolean;
  children?: NavChild[];
}

export const AppShell: React.FC<AppShellProps> = ({
  pageTitle,
  moduleLabel,
  primaryInputHint,
  children,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(RAIL_STORAGE_KEY) === 'true';
  });
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Catalog: true,
    Inventory: true,
    Accounts: true,
  });
  const [ledgeOpen, setLedgeOpen] = useState(false);
  const [commandQuery, setCommandQuery] = useState('');
  const [commandOpen, setCommandOpen] = useState(false);
  const commandInputRef = useRef<HTMLInputElement>(null);
  const isOnline = useOnlineStatus();
  const tenant = useTenant();
  const { user, hasEntitlement, hasPermission } = useAuth();

  const isPlatformOwner =
    user?.isPlatformTenant === true && user.role.toLowerCase() === UserRole.Owner.toLowerCase();
  const canOpenCompanyWorkspace =
    isPlatformOwner ||
    user?.role.toLowerCase() === UserRole.Owner.toLowerCase() ||
    user?.role.toLowerCase() === UserRole.Admin.toLowerCase();
  const canAccessCatalog =
    hasEntitlement(APP_ENTITLEMENTS.CATALOG) && hasPermission(APP_PERMISSIONS.CATALOG_VIEW);
  const canAccessInventory =
    hasEntitlement(APP_ENTITLEMENTS.INVENTORY) && hasPermission(APP_PERMISSIONS.INVENTORY_VIEW);

  const toggleRail = () => {
    setRailCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(RAIL_STORAGE_KEY, String(next));
      }
      return next;
    });
  };

  const toggleGroup = (label: string) => {
    setExpandedGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const navSections = useMemo(() => {
    const sections: Array<{ label: string; items: NavItemConfig[] }> = [
      {
        label: 'Operations',
        items: [
          {
            to: ROUTES.APP.POS,
            label: 'POS',
            icon: ShoppingCart,
            shortcut: NAV_SHORTCUTS.DASHBOARD.label,
            combo: NAV_SHORTCUTS.DASHBOARD.combo,
            entitlement: APP_ENTITLEMENTS.ORDERS,
            permission: APP_PERMISSIONS.ORDERS_VIEW,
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
            to: ROUTES.APP.INVOICES,
            label: 'Invoices',
            icon: FileSpreadsheet,
            shortcut: NAV_SHORTCUTS.INVOICES.label,
            combo: NAV_SHORTCUTS.INVOICES.combo,
            entitlement: APP_ENTITLEMENTS.INVOICING,
            permission: APP_PERMISSIONS.INVOICES_VIEW,
          },
          {
            to: ROUTES.APP.CATALOG_PRODUCTS,
            label: 'Catalog',
            icon: Package,
            shortcut: NAV_SHORTCUTS.CATALOG_INVENTORY.label,
            combo: NAV_SHORTCUTS.CATALOG_INVENTORY.combo,
            entitlement: APP_ENTITLEMENTS.CATALOG,
            permission: APP_PERMISSIONS.CATALOG_VIEW,
            visible: canAccessCatalog,
            children: [
              { to: ROUTES.APP.CATALOG_PRODUCTS, label: 'Products' },
              { to: ROUTES.APP.CATALOG_CATEGORIES, label: 'Categories' },
              { to: ROUTES.APP.CATALOG_UOM, label: 'Units of Measure' },
            ],
          },
          {
            to: ROUTES.APP.INVENTORY_STOCK,
            label: 'Inventory',
            icon: Boxes,
            shortcut: '',
            combo: '',
            entitlement: APP_ENTITLEMENTS.INVENTORY,
            permission: APP_PERMISSIONS.INVENTORY_VIEW,
            visible: canAccessInventory,
            children: [
              { to: ROUTES.APP.INVENTORY_STOCK, label: 'Stock Summary' },
              { to: ROUTES.APP.INVENTORY_BATCHES, label: 'Stock Batches' },
              { to: ROUTES.APP.INVENTORY_MOVEMENTS, label: 'Stock Movements' },
              { to: ROUTES.APP.INVENTORY_WAREHOUSES, label: 'Warehouses' },
            ],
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
            children: [
              { to: ROUTES.APP.ACCOUNTS, label: 'Accounts' },
              { to: ROUTES.APP.ACCOUNTS_CATEGORIES, label: 'Account Categories' },
              { to: ROUTES.APP.ACCOUNTS_LEDGER, label: 'Ledger' },
            ],
          },
          {
            to: ROUTES.APP.DASHBOARD,
            label: 'Dashboard',
            icon: LayoutDashboard,
            shortcut: '',
            combo: '',
          },
        ],
      },
      {
        label: 'Intelligence',
        items: [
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
            to: ROUTES.APP.AUDIT,
            label: 'Audit & Reports',
            icon: BarChart3,
            shortcut: NAV_SHORTCUTS.AUDIT_REPORTS.label,
            combo: NAV_SHORTCUTS.AUDIT_REPORTS.combo,
          },
        ],
      },
    ];

    return sections
      .map((section) => ({
        ...section,
        items: section.items.filter(
          (item) =>
            item.visible !== false &&
            (!item.entitlement || hasEntitlement(item.entitlement)) &&
            (!item.permission || hasPermission(item.permission))
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [canAccessCatalog, canAccessInventory, hasEntitlement, hasPermission]);

  const commandResults = useMemo(() => {
    const q = commandQuery.trim().toLowerCase();
    const searchable = ROUTE_METADATA.filter(
      (meta) => meta.layout !== 'auth' && !meta.path.includes(':')
    );
    if (!q) return searchable.slice(0, 8);
    return searchable
      .filter(
        (meta) =>
          meta.title.toLowerCase().includes(q) ||
          meta.module.toLowerCase().includes(q) ||
          meta.path.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [commandQuery]);

  const navigateFromCommand = (path: string) => {
    navigate(path);
    setCommandQuery('');
    setCommandOpen(false);
    commandInputRef.current?.blur();
  };

  const hotkeyBindings = useMemo(
    () => [
      ...navSections.flatMap((section) =>
        section.items
          .filter((item) => item.combo)
          .map((item) => ({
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
          setCommandOpen(true);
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
          setCommandOpen(false);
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
          'h-16 flex items-center border-b border-parchment/15 shrink-0',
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
              <p className="text-[10px] font-mono text-ink-inverse/80 truncate">
                {tenant.companyName || tenant.tenantCode}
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
              {section.items.map((item) => {
                if (item.children && !isCollapsed) {
                  const isOpen = expandedGroups[item.label] ?? true;
                  const groupActive = item.children.some((c) => location.pathname.startsWith(c.to));
                  const Icon = item.icon;
                  return (
                    <div key={item.label} className="space-y-0.5">
                      <button
                        type="button"
                        onClick={() => toggleGroup(item.label)}
                        aria-expanded={isOpen}
                        className={cn(
                          'w-full flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition-colors',
                          groupActive
                            ? 'bg-surface/15 text-ink-inverse border border-parchment/20'
                            : 'text-ink-inverse/80 hover:text-ink-inverse hover:bg-surface/10 border border-transparent'
                        )}
                      >
                        <span className="flex items-center gap-2.5 truncate">
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        )}
                      </button>
                      {isOpen && (
                        <div className="ml-4 pl-2.5 border-l border-parchment/15 space-y-0.5">
                          {item.children.map((child) => (
                            <NavLink
                              key={child.to}
                              to={child.to}
                              onClick={() => setSidebarOpen(false)}
                              className={({ isActive }) =>
                                cn(
                                  'block px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors',
                                  isActive
                                    ? 'bg-surface/15 text-ink-inverse'
                                    : 'text-ink-inverse/75 hover:text-ink-inverse hover:bg-surface/10'
                                )
                              }
                            >
                              {child.label}
                            </NavLink>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <ModuleNavItem
                    key={item.to}
                    to={item.to}
                    label={item.label}
                    icon={item.icon}
                    shortcut={item.shortcut}
                    collapsed={isCollapsed}
                    onClick={() => setSidebarOpen(false)}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas text-ink-primary flex">
      <a
        href="#main-content"
        className="sr-only absolute left-3 top-3 z-50 rounded-md bg-surface px-4 py-2 text-sm font-semibold text-pine focus:not-sr-only focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine"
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
        <header className="min-h-16 bg-surface border-b border-borderSubtle shadow-card px-4 lg:px-6 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-30">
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
                {moduleLabel} · {tenant.tenantCode}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-ink-primary truncate">{pageTitle}</h1>
            </div>
          </div>

          <div className="hidden md:flex items-center flex-1 max-w-md relative">
            <div className="relative w-full">
              <Search className="w-3.5 h-3.5 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onFocus={() => setCommandOpen(true)}
                onBlur={() => setTimeout(() => setCommandOpen(false), 150)}
                onChange={(e) => {
                  setCommandQuery(e.target.value);
                  setCommandOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && commandResults[0]) {
                    e.preventDefault();
                    navigateFromCommand(commandResults[0].path);
                  }
                }}
                placeholder={primaryInputHint || 'Jump to POS, orders, invoices, accounts...'}
                aria-label="Global workspace search"
                className="w-full pl-8 pr-16 py-1.5 text-xs rounded-md bg-elevated border border-borderSubtle text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-pine"
              />
              <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-ink-muted bg-surface border border-borderSubtle px-1.5 py-0.5 rounded-sm">
                {SHORTCUTS.COMMAND_PALETTE.label}
              </kbd>
            </div>
            {commandOpen && commandResults.length > 0 && (
              <ul
                role="listbox"
                aria-label="Navigation search results"
                className="absolute top-full left-0 right-0 mt-1 rounded-md border border-borderStrong bg-surface shadow-drawer py-1 z-50 max-h-72 overflow-y-auto"
              >
                {commandResults.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        navigateFromCommand(item.path);
                      }}
                      className="w-full px-3 py-2 text-left text-xs hover:bg-elevated flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-ink-primary">{item.title}</span>
                      <span className="text-[10px] font-mono text-ink-muted">{item.module}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <nav
            aria-label="Workspace switcher"
            className="order-last flex basis-full items-center justify-center gap-0.5 overflow-x-auto rounded-lg border border-borderSubtle bg-elevated p-1 md:order-none md:basis-auto"
          >
            {isPlatformOwner && (
              <NavLink
                to={ROUTES.APP.PLATFORM}
                end
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine',
                    isActive ? 'bg-pine text-ink-inverse' : 'text-ink-secondary hover:bg-surface'
                  )
                }
              >
                Platform
              </NavLink>
            )}
            {canOpenCompanyWorkspace && (
              <NavLink
                to={ROUTES.APP.COMPANY_DASHBOARD}
                end
                className={({ isActive }) =>
                  cn(
                    'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine',
                    isActive ? 'bg-pine text-ink-inverse' : 'text-ink-secondary hover:bg-surface'
                  )
                }
              >
                Company
              </NavLink>
            )}
            <NavLink
              to={ROUTES.APP.POS}
              end
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap rounded-md px-2.5 py-1.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pine',
                  isActive ? 'bg-pine text-ink-inverse' : 'text-ink-secondary hover:bg-surface'
                )
              }
            >
              Operations
            </NavLink>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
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

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 outline-none lg:p-6 min-w-0">
          {children}
        </main>
      </div>

      <LedgeDrawerShell isOpen={ledgeOpen} onClose={() => setLedgeOpen(false)} />
    </div>
  );
};
