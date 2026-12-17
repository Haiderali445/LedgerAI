import React from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { ROUTES } from '@/constants/routes';

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  asideHighlights?: string[];
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  title,
  subtitle,
  children,
  asideHighlights = [
    'Multi-warehouse stock batch tracking & reservation locking',
    'Account credit limits, risk tiers & ledger entry traceability',
    'Dual-series (Purchase / Sale) invoicing with surcharge rules',
  ],
}) => {
  return (
    <div className="min-h-screen bg-canvas text-ink-primary grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand & Operational Context Column */}
      <aside className="lg:col-span-5 bg-pine text-ink-inverse p-8 lg:p-12 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-borderStrong">
        <div>
          <Link to={ROUTES.PUBLIC.LANDING} className="inline-flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-md bg-parchment text-pine font-heading font-extrabold flex items-center justify-center text-sm">
              L
            </div>
            <span className="font-heading font-bold text-lg tracking-tight text-ink-inverse">
              LedgerAI
            </span>
          </Link>

          <div className="mt-10 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-surface/10 border border-parchment/20 text-[11px] font-mono uppercase tracking-wider text-ink-inverse">
              <ShieldCheck className="w-3.5 h-3.5 text-brass-soft" />
              <span>Wholesale ERP &amp; Ledger</span>
            </span>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight text-ink-inverse">
              Sign in to your company ledger.
            </h1>
            <p className="text-sm text-ink-inverse/80 leading-relaxed">
              Keyboard-first order workbench, batch-level inventory control, and tenant-isolated financial ledgers.
            </p>
          </div>

          <ul className="mt-8 space-y-3 border-t border-parchment/15 pt-6">
            {asideHighlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5 text-xs text-ink-inverse/85">
                <span className="mt-1 w-1.5 h-1.5 rounded-full bg-brass-soft shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10 pt-6 border-t border-parchment/15 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-inverse/70 font-mono">
          <span>Tenant-Isolated · PostgreSQL RLS</span>
          <Link to={ROUTES.PUBLIC.LANDING} className="underline hover:text-ink-inverse">
            Back to Public Site
          </Link>
        </div>
      </aside>

      {/* Right Entry Form Column */}
      <main className="lg:col-span-7 flex flex-col justify-center p-6 sm:p-10 lg:p-16">
        <div className="w-full max-w-md mx-auto">
          {/* Dual Entry Path Switcher */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-md bg-elevated border border-borderSubtle mb-6">
            <Link
              to={ROUTES.AUTH.SIGN_IN}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-sm bg-surface border border-borderSubtle shadow-card text-xs font-medium text-ink-primary"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Sign In</span>
            </Link>
            <Link
              to={ROUTES.AUTH.STAFF_LOGIN}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-sm text-xs font-medium text-ink-muted hover:text-ink-primary"
            >
              <span>Staff Sign In</span>
            </Link>
          </div>

          <div className="bg-surface border border-borderSubtle rounded-lg shadow-card p-6 sm:p-7">
            <div className="mb-5">
              <h2 className="text-xl font-bold text-ink-primary tracking-tight">{title}</h2>
              <p className="mt-1 text-xs text-ink-muted">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
};
