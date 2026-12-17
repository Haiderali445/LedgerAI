import React, { useEffect, useState } from 'react';
import { ArrowUpRight, Building2, KeyRound, Users, Workflow } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/core/auth/authStore';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { usersApi } from '@/core/api/endpoints/usersApi';
import { UserRole } from '@/types/enums';
import { APP_ENTITLEMENTS, APP_PERMISSIONS } from '@/constants/permissions';

const managementAreas: Array<{
  to: string;
  title: string;
  description: string;
  summary: string;
  icon: typeof Building2;
  permission?: string;
  entitlements?: string[];
}> = [
  {
    to: ROUTES.APP.COMPANY_PROFILE,
    title: 'Company Profile',
    description: 'Manage company identity, tenant details, and default currency.',
    summary: 'Identity, contact, and financial defaults',
    icon: Building2,
    permission: APP_PERMISSIONS.COMPANY_MANAGE,
  },
  {
    to: ROUTES.APP.COMPANY_CHANNELS,
    title: 'Workspace & Channels',
    description: 'Review workspace configuration and connected communication channels.',
    summary: 'Workspace configuration and channel access',
    icon: Workflow,
    permission: APP_PERMISSIONS.COMPANY_MANAGE,
    entitlements: [APP_ENTITLEMENTS.WHATSAPP, APP_ENTITLEMENTS.EMAIL],
  },
  {
    to: ROUTES.APP.COMPANY_TEAM,
    title: 'Team Directory',
    description: 'Review team members and manage workspace access.',
    summary: 'Accounts, roles, and password security',
    icon: Users,
    permission: APP_PERMISSIONS.USERS_MANAGE,
  },
  {
    to: ROUTES.APP.COMPANY_PERMISSIONS,
    title: 'Permissions Matrix',
    description: 'Review role-level and individual user permissions.',
    summary: 'Effective permissions and role grants',
    icon: KeyRound,
    permission: APP_PERMISSIONS.COMPANY_MANAGE,
  },
];

export const CompanyDashboardPage: React.FC = () => {
  const { user, hasPermission, hasEntitlement } = useAuth();
  const [metrics, setMetrics] = useState({ team: '—', accounts: '—', orders: '—', invoices: '—' });

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      usersApi.list({ isActive: true }),
      accountsApi.list(),
      ordersApi.list(),
      invoicesApi.list(),
    ]).then(([usersRes, accountsRes, ordersRes, invoicesRes]) => {
      if (cancelled) return;
      setMetrics({
        team: usersRes.status === 'fulfilled' ? String(usersRes.value.length) : '—',
        accounts: accountsRes.status === 'fulfilled' ? String(accountsRes.value.length) : '—',
        orders: ordersRes.status === 'fulfilled' ? String(ordersRes.value.length) : '—',
        invoices: invoicesRes.status === 'fulfilled' ? String(invoicesRes.value.length) : '—',
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isMasterOwner = user?.isPlatformTenant === true &&
    user.role.toLowerCase() === UserRole.Owner.toLowerCase();
  const cards: typeof managementAreas = (isMasterOwner
    ? [
        {
          to: ROUTES.APP.PLATFORM,
          title: 'Platform Companies',
          description: 'Provision workspaces and manage company status and server-enforced entitlements.',
          summary: 'Provision companies and manage platform entitlements',
          icon: Building2,
        },
        ...managementAreas,
      ]
    : managementAreas).filter((card) =>
      (!card.permission || hasPermission(card.permission)) &&
      (!card.entitlements || card.entitlements.some((key) => hasEntitlement(key)))
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-borderSubtle bg-surface px-4 py-3 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Active Team</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink-primary">{metrics.team}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-4 py-3 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Accounts</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink-primary">{metrics.accounts}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-4 py-3 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Orders</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink-primary">{metrics.orders}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-4 py-3 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Invoices</p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-ink-primary">{metrics.invoices}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {cards.map(({ to, title, description, summary, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="group rounded-lg border border-borderSubtle bg-surface p-5 shadow-card transition-colors hover:border-pine/40"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-md bg-elevated text-pine">
                <Icon className="h-4 w-4" />
              </span>
              <ArrowUpRight className="h-4 w-4 text-ink-muted transition-colors group-hover:text-pine" />
            </div>
            <h2 className="mt-4 text-sm font-bold text-ink-primary">{title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-muted">{description}</p>
            <p className="mt-4 border-t border-borderSubtle pt-3 text-[10px] font-semibold text-ink-secondary">
              {summary}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
};
