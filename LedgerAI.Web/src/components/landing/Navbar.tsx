import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Menu, X } from 'lucide-react';
import ledgerIcon from '../../assets/img/ledger-icon-ai.jpg';

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 w-full backdrop-blur-xl bg-white/90 border-b border-slate-200 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
        {/* Left: Brand Emblem + Wordmark */}
        <Link to="/" className="flex items-center gap-2.5 group">
          <img
            src={ledgerIcon}
            alt="LedgerAI Emblem"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-slate-200 shadow-md shadow-slate-200 group-hover:border-emerald-500/40 transition-all"
          />
          <span className="font-extrabold text-lg sm:text-xl tracking-tight text-slate-900 font-sans">
            Ledger<span className="text-emerald-600">AI</span>
          </span>
        </Link>

        {/* Center: Short, Clean Scroll Links */}
        <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-0.5 px-2 py-1.5 rounded-full bg-slate-50 border border-slate-200 shadow-sm">
          <a href="#about" className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors motion-reduce:transition-none">
            About
          </a>
          <a href="#how-it-works" className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors motion-reduce:transition-none">
            Workflow
          </a>
          <a href="#features" className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors motion-reduce:transition-none">
            Features
          </a>
          <a href="#khata-stock" className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors motion-reduce:transition-none">
            Khata &amp; Stock
          </a>
          <Link to="/coming-soon" className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-full hover:bg-slate-100 transition-colors motion-reduce:transition-none">
            Waitlist
          </Link>
          <details className="group relative">
            <summary className="cursor-pointer list-none px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-emerald-700 rounded-full hover:bg-emerald-50 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 motion-reduce:transition-none">
              Portals
            </summary>
            <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
              <Link to="/staff-login" className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">
                Staff &amp; Operator Login
              </Link>
              <Link to="/dashboard" className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">
                Company Dashboard
              </Link>
              <Link to="/platform" className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">
                Platform Control
              </Link>
            </div>
          </details>
        </nav>

        {/* Counter workstation is the primary entry point. */}
        <div className="hidden sm:flex items-center gap-3">
          <Link
            to="/pos"
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-full shadow-md shadow-emerald-600/20 border border-emerald-700/20 flex items-center gap-2 transition-all duration-200 active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
          >
            <span>Go to Counter POS</span>
            <kbd className="rounded border border-white/20 px-1.5 py-0.5 text-[10px] font-mono">F1</kbd>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Mobile Hamburger Toggle */}
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="xl:hidden p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600"
          aria-label="Toggle navigation"
          aria-expanded={mobileMenuOpen}
          aria-controls="mobile-primary-navigation"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <nav id="mobile-primary-navigation" aria-label="Mobile navigation" className="xl:hidden border-t border-slate-200 bg-white px-4 pt-4 pb-6 space-y-2">
          <a href="#about" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-50">
            About
          </a>
          <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-50">
            Workflow
          </a>
          <a href="#features" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-50">
            Features
          </a>
          <a href="#khata-stock" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-50">
            Khata &amp; Stock
          </a>
          <Link
            to="/coming-soon"
            onClick={() => setMobileMenuOpen(false)}
            className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-50"
          >
            Waitlist
          </Link>
          <Link to="/staff-login" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 rounded-xl hover:bg-emerald-50">
            Staff Portal
          </Link>
          <Link to="/dashboard" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 rounded-xl hover:bg-emerald-50">
            Company Dashboard
          </Link>
          <Link to="/platform" onClick={() => setMobileMenuOpen(false)} className="block px-3 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 rounded-xl hover:bg-emerald-50">
            Platform Control
          </Link>
          <div className="pt-2">
            <Link
              to="/pos"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 text-xs font-semibold text-white bg-emerald-600 rounded-full shadow-md shadow-emerald-600/20 block"
            >
              Go to Counter POS · F1
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
};

export default Navbar;
