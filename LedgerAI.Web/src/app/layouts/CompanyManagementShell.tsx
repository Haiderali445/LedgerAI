import React from 'react';
import { Building2 } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/core/auth/authStore';
import { UserRole } from '@/types/enums';
import { APP_ENTITLEMENTS, APP_PERMISSIONS } from '@/constants/permissions';
import { UserAccountMenu } from '@/components/navigation/UserAccountMenu';
import { cn } from '@/lib/cn';

const companyNavItems: Array<{
  to: string;
  label: string;
  end?: boolean;
  permission?: string;
  entitlements?: string[];
}> = [
  { to: ROUTES.APP.COMPANY_DASHBOARD, label: 'Overview', end: true },
  { to: ROUTES.APP.COMPANY_PROFILE, label: 'Company Profile', permission: APP_PERMISSIONS.COMPANY_MANAGE },
  {
    to: ROUTES.APP.COMPANY_CHANNELS,
    label: 'Workspace & Channels',
    permission: APP_PERMISSIONS.COMPANY_MANAGE,
    entitlements: [APP_ENTITLEMENTS.WHATSAPP, APP_ENTITLEMENTS.EMAIL],
  },
  { to: ROUTES.APP.COMPANY_TEAM, label: 'Team Directory', permission: APP_PERMISSIONS.USERS_MANAGE },
  { to: ROUTES.APP.COMPANY_PERMISSIONS, label: 'Permissions Matrix', permission: APP_PERMISSIONS.COMPANY_MANAGE },
];

export interface CompanyManagementShellProps {
  title: string;
  children: React.ReactNode;
}

const workspaceLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] ${
    isActive ? 'bg-[#113829] text-white' : 'text-stone-700 hover:bg-stone-100'
  }`;

export const CompanyManagementShell: React.FC<CompanyManagementShellProps> = ({ title, children }) => {
  const { user, hasPermission, hasEntitlement } = useAuth();
  const isMasterOwner = user?.isPlatformTenant === true &&
    user.role.toLowerCase() === UserRole.Owner.toLowerCase();
  const navItems = companyNavItems.filter((item) =>
    (!item.permission || hasPermission(item.permission)) &&
    (!item.entitlements || item.entitlements.some((key) => hasEntitlement(key)))
  );

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-stone-900">
      <a
        href="#main-content"
        className="sr-only absolute left-3 top-3 z-50 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#113829] focus:not-sr-only focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white shadow-sm">
        <div className="mx-auto flex min-h-16 max-w-screen-2xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-8">
          <Link to={ROUTES.APP.COMPANY_DASHBOARD} className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#113829] text-sm font-extrabold text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-stone-900">Company Management</span>
              <span className="block max-w-48 truncate text-[9px] font-mono font-semibold uppercase tracking-[0.12em] text-stone-500">
                {user?.businessName || 'Company workspace'}
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-full bg-emerald-100 px-2.5 py-1 text-[9px] font-bold tracking-wider text-emerald-950 sm:inline-flex">
              COMPANY ADMIN
            </span>
            <nav aria-label="Workspace switcher" className="flex items-center rounded-lg border border-stone-200 bg-stone-50 p-1">
              {isMasterOwner && <NavLink to={ROUTES.APP.PLATFORM} end className={workspaceLinkClass}>Platform</NavLink>}
              <NavLink to={ROUTES.APP.COMPANY_DASHBOARD} end className={workspaceLinkClass}>Company</NavLink>
              <NavLink to={ROUTES.APP.DASHBOARD} end className={workspaceLinkClass}>Operations</NavLink>
            </nav>
            <UserAccountMenu />
          </div>
        </div>

        <nav
          aria-label="Company management"
          className="mx-auto flex max-w-screen-2xl gap-1 overflow-x-auto px-4 pb-2 lg:px-8"
        >
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  'whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]',
                  isActive
                    ? 'bg-[#113829] text-white'
                    : 'text-stone-700 hover:bg-stone-100 hover:text-stone-950'
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-screen-2xl p-4 outline-none lg:p-8">
        <div className="mb-5">
          <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-ink-muted">
            Company administration
          </p>
          <h1 className="mt-1 text-xl font-bold tracking-tight text-ink-primary">{title}</h1>
        </div>
        {children}
      </main>
    </div>
  );
};
