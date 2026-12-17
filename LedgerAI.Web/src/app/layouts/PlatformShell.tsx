import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';
import { UserAccountMenu } from '@/components/navigation/UserAccountMenu';

export interface PlatformShellProps {
  children: React.ReactNode;
}

const workspaceLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] ${
    isActive ? 'bg-[#113829] text-white' : 'text-stone-700 hover:bg-stone-100'
  }`;

export const PlatformShell: React.FC<PlatformShellProps> = ({ children }) => (
  <div className="min-h-screen bg-[#F7F6F2] text-stone-900">
    <a
      href="#main-content"
      className="sr-only absolute left-3 top-3 z-50 rounded-md bg-white px-4 py-2 text-sm font-semibold text-[#113829] focus:not-sr-only focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829]"
    >
      Skip to content
    </a>
    <header className="sticky top-0 z-30 border-b border-stone-200 bg-white shadow-sm">
      <div className="mx-auto flex min-h-16 max-w-screen-2xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-8">
        <Link to={ROUTES.APP.PLATFORM} className="flex items-center gap-2.5">
          <span aria-hidden="true" className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#113829] text-sm font-black text-white">
            L
          </span>
          <span>
            <span className="block text-sm font-bold text-stone-900">LedgerAI</span>
            <span className="block text-[9px] font-mono font-semibold uppercase tracking-[0.14em] text-stone-500">Platform Master</span>
          </span>
        </Link>

        <nav aria-label="Workspace switcher" className="flex items-center rounded-lg border border-stone-200 bg-stone-50 p-1">
          <NavLink to={ROUTES.APP.PLATFORM} end className={workspaceLinkClass}>Platform</NavLink>
          <NavLink to={ROUTES.APP.COMPANY_DASHBOARD} end className={workspaceLinkClass}>Company</NavLink>
          <NavLink to={ROUTES.APP.DASHBOARD} end className={workspaceLinkClass}>Operations</NavLink>
        </nav>
        <UserAccountMenu />
      </div>
    </header>
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-screen-2xl p-4 outline-none lg:p-8">
      {children}
    </main>
  </div>
);
