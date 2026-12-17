import React from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/constants/routes';

export interface SplitAuthLayoutProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const SplitAuthLayout: React.FC<SplitAuthLayoutProps> = ({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}) => {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-surface text-ink-primary">
      {/* Left 50%: Deep Pine Ink (#18382F) */}
      <aside className="relative overflow-hidden bg-[#18382F] text-white p-8 sm:p-12 lg:p-16 flex flex-col justify-between min-h-[240px] lg:min-h-screen">
        {/* Top Minimal Brand Mark */}
        <div className="relative z-10 flex items-center justify-between">
          <Link to={ROUTES.PUBLIC.LANDING} className="inline-flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-sm bg-parchment text-[#18382F] font-heading font-extrabold flex items-center justify-center text-xs">
              L
            </div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#B8CEC5]">
              ENTERPRISE LEDGER PLATFORM
            </span>
          </Link>
        </div>

        {/* Center Statement */}
        <div className="relative z-10 my-10 lg:my-0 max-w-md space-y-3">
          <h1 className="font-heading text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.1]">
            Every ledger, under control.
          </h1>
          <p className="text-sm sm:text-base text-[#B8CEC5]">
            Deterministic wholesale billing, batch stock, and credit ledgers in one isolated workspace.
          </p>
        </div>

        {/* Bottom-Left Status Indicator */}
        <div className="relative z-10 flex items-center gap-2 text-xs font-mono text-[#B8CEC5]">
          <span className="w-2 h-2 rounded-full bg-status-successBg border border-parchment/70 inline-block" />
          <span>Systems operational</span>
        </div>

        {/* Subtle Bottom-Right Geometric Ring */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full border border-parchment/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-12 -right-12 w-52 h-52 rounded-full border border-parchment/10"
        />
      </aside>

      {/* Right 50%: Clean Light Surface Centered Form */}
      <main className="bg-surface flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
        <div className="w-full max-w-md mx-auto">
          <div className="mb-6">
            <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.18em] text-brass">
              {eyebrow}
            </p>
            <h2 className="mt-1.5 font-heading text-2xl font-bold tracking-tight text-ink-primary">
              {title}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-ink-muted">{subtitle}</p>
          </div>

          {children}

          {footer && (
            <div className="mt-6 pt-5 border-t border-borderSubtle text-xs text-ink-muted">
              {footer}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
