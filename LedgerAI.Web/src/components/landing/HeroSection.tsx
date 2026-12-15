import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles, CheckCircle2 } from 'lucide-react';

export const HeroSection: React.FC = () => {
  return (
    <section className="relative pt-12 pb-16 sm:pt-20 sm:pb-24 overflow-hidden bg-white">
      {/* Subtle Ambient Radial Glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[340px] bg-gradient-to-b from-emerald-500/10 via-emerald-600/5 to-transparent blur-[120px] pointer-events-none -z-10" />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 shadow-sm mb-6 hover:border-emerald-300 transition-colors">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span className="text-[11px] sm:text-xs font-semibold tracking-wider uppercase text-slate-700 font-mono">
            SALES · PURCHASE · STOCK · UDHAAR KHATA
          </span>
        </div>

        {/* Sharp, Punchy Headline */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-900 max-w-4xl mx-auto leading-[1.1] font-sans">
          Wholesale trade,{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 via-emerald-500 to-emerald-400">
            clearly accounted.
          </span>
        </h1>

        {/* Short, Crisp Subheadline (1-2 lines) */}
        <p className="mt-5 text-base sm:text-lg lg:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed">
          Turn WhatsApp and voice orders into details your staff can check, use the earliest-expiring stock first, and
          keep every 00 Purchase, 01 Sale, and Udhaar Khata entry under staff control before a bill is issued.
        </p>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
          <Link
            to="/pos"
            className="w-full sm:w-auto px-7 py-3.5 rounded-full text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 shadow-lg shadow-emerald-600/20 border border-emerald-700/20 flex items-center justify-center gap-2 transition-all active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
          >
            <span>Go to Counter POS</span>
            <kbd className="rounded border border-white/30 px-1.5 py-0.5 text-[10px] font-mono">F1</kbd>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <a
            href="#how-it-works"
            className="w-full sm:w-auto px-7 py-3.5 rounded-full text-sm font-semibold text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 hover:border-emerald-300 flex items-center justify-center gap-2 transition-all"
          >
            <span>Explore the workflow ↓</span>
          </a>
        </div>

        <p className="mt-6 text-xs sm:text-sm text-slate-600 font-mono">
          Wholesale distributors · Godowns · Mandi &amp; commercial traders
        </p>

        {/* Quick Trust Highlights */}
        <div className="mt-10 pt-8 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4 text-left max-w-3xl mx-auto text-xs">
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Less retyping from WhatsApp</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Use earliest-expiring stock first (FEFO)</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Check credit before dispatch</span>
          </div>
          <div className="flex items-center gap-2 text-slate-700 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Staff approval before a bill is issued</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default HeroSection;
