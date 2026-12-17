import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import ledgerIcon from '../../assets/img/ledger-icon-ai.jpg';

export const ClosingCtaFooter: React.FC = () => {
  return (
    <footer id="waitlist" className="bg-slate-50 border-t border-slate-200 pt-16 pb-12 relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] bg-emerald-500/5 blur-[120px] pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Rounded Closing CTA Card (rounded-3xl) */}
        <div className="rounded-3xl bg-white border border-slate-200 shadow-xl shadow-slate-200/70 p-8 sm:p-14 text-center max-w-4xl mx-auto mb-14 relative overflow-hidden">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 text-xs font-mono text-emerald-700 mb-4">
            <span>EARLY ACCESS WAITLIST</span>
          </div>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 font-sans max-w-2xl mx-auto leading-tight">
            Ready for cleaner sales, stock &amp; Khata?
          </h2>
          <p className="mt-4 text-sm sm:text-base text-slate-600 max-w-xl mx-auto leading-relaxed">
            Keep customer orders from getting lost, check balances before delivery, and stay in control of wholesale billing.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
            <Link
              to="/pos"
              className="w-full sm:w-auto px-8 py-3.5 rounded-full text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 border border-emerald-700/20 flex items-center justify-center gap-2 transition-all active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
            >
              Go to Counter POS <span className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] font-mono">F1</span>
            </Link>
            <Link
              to="/coming-soon"
              className="w-full sm:w-auto px-8 py-3.5 rounded-full text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 border border-emerald-700/20 flex items-center justify-center gap-2 transition-all active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
            >
              <span>Join the Waitlist</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <a
              href="#how-it-works"
              className="w-full sm:w-auto px-8 py-3.5 rounded-full text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 flex items-center justify-center gap-2 transition-all motion-reduce:transition-none"
            >
              <span>Review Workflow</span>
            </a>
          </div>
        </div>

        {/* Business-Only Clean Footer Navigation */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 py-8 border-t border-slate-200 text-xs">
          {/* Brand Column */}
          <div className="col-span-2">
            <div className="flex items-center gap-2.5 mb-3">
              <img
                src={ledgerIcon}
                alt="LedgerAI Emblem"
                className="w-8 h-8 rounded-xl object-cover border border-slate-200"
              />
              <span className="font-extrabold text-lg tracking-tight text-slate-900 font-sans">
                Ledger<span className="text-emerald-600">AI</span>
              </span>
            </div>
            <p className="text-slate-600 max-w-sm leading-relaxed mb-4">
              Wholesale sales, stock, and customer balances for distributors, godowns, and Mandi traders.
            </p>
            <div className="flex items-center gap-2 text-slate-600 font-mono text-[11px]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>Manual entry available anytime</span>
            </div>
          </div>

          {/* Column 1: Core Modules */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider font-mono mb-3 text-[11px]">Core Operations</h4>
            <ul className="space-y-2 text-slate-600">
              <li>
                <a href="#mobile-ingress" className="hover:text-emerald-700 transition-colors">
                  WhatsApp &amp; Voice Orders
                </a>
              </li>
              <li>
                <a href="#khata-stock" className="hover:text-emerald-700 transition-colors">
                  Multi-Warehouse Stock
                </a>
              </li>
              <li>
                <a href="#khata-stock" className="hover:text-emerald-700 transition-colors">
                  Udhaar Khata &amp; Dues
                </a>
              </li>
              <li>
                <a href="#khata-stock" className="hover:text-emerald-700 transition-colors">
                  Purchase and sale bill totals
                </a>
              </li>
            </ul>
          </div>

          {/* Column 2: Navigation */}
          <div>
            <h4 className="font-bold text-slate-900 uppercase tracking-wider font-mono mb-3 text-[11px]">Navigation</h4>
            <ul className="space-y-2 text-slate-600">
              <li>
                <a href="#how-it-works" className="hover:text-emerald-700 transition-colors">
                  Workflow
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-emerald-700 transition-colors">
                  About
                </a>
              </li>
              <li>
                <a href="#features" className="hover:text-emerald-700 transition-colors">
                  Features
                </a>
              </li>
              <li>
                <Link to="/coming-soon" className="hover:text-emerald-700 transition-colors">
                  Join Waitlist
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Line */}
       <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 font-mono gap-3">
  <p>© 2026 LedgerAI. All rights reserved.</p>
  <p className="flex items-center gap-1.5 text-slate-500">
    <span>Built by Haider Ali, Ibtisam Kashif &amp; Fazina Mukhtar · University of Gujrat</span>
  </p>
</div>
      </div>
    </footer>
  );
};

export default ClosingCtaFooter;
