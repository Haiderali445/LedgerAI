import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Check, MessageCircle, Mic, ShieldCheck, Sparkles } from 'lucide-react';
import posDashboard from '../../assets/img/POS Dashboard.jpeg';
import whatsappIngress from '../../assets/img/WhatsApp Ingress.jpeg';

export const ProductPreviewSection: React.FC = () => (
  <>
    <section id="features" className="bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-emerald-50 px-3.5 py-1.5 text-[11px] font-mono font-semibold uppercase tracking-wide text-emerald-800">
            <Sparkles className="h-3.5 w-3.5" />
            Counter billing
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            A clear view of the work in progress.
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Review counter sales, stock set aside for orders, and customer balances in one clear view.
          </p>
        </div>

        <div className="mx-auto max-w-5xl px-1 pb-5 pt-4 sm:px-8 sm:pb-7">
          <div className="relative">
            <figure className="rounded-3xl border border-slate-200 bg-white p-2 shadow-2xl shadow-slate-300/60 [perspective:1200px] [transform:rotateX(1deg)] transition-transform duration-300 hover:[transform:rotateX(0deg)] motion-reduce:transform-none motion-reduce:transition-none sm:p-3">
              <div className="flex aspect-[16/9] items-center justify-center rounded-2xl bg-slate-50 p-2 sm:p-4">
                <img
                  src={posDashboard}
                  alt="LedgerAI POS Dashboard showing counter operations and sales controls"
                  className="h-full w-full object-contain"
                  fetchPriority="high"
                />
              </div>
              <figcaption className="flex flex-col gap-3 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">POS Dashboard</p>
                  <p className="mt-0.5 text-xs text-slate-600">                  Counter billing with current stock and customer balances.</p>
                </div>
                <Link
                  to="/pos"
                  className="inline-flex items-center justify-center gap-2 self-start rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none sm:self-auto"
                >
                  Open Counter POS <span className="rounded border border-white/30 px-1.5 py-0.5 font-mono text-[10px]">F1</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </figcaption>
            </figure>

            <div className="pointer-events-none absolute -left-1 top-7 z-10 max-w-[190px] rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-lg shadow-slate-900/10 backdrop-blur sm:-left-7 sm:top-10 sm:max-w-none">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                  <Mic className="h-3.5 w-3.5" />
                </span>
                <span className="text-[10px] font-semibold leading-snug text-slate-800 sm:text-xs">
                  Voice order · 50 bags of sugar listed
                </span>
              </div>
            </div>

            <div className="pointer-events-none absolute -bottom-2 right-1 z-10 rounded-2xl border border-emerald-200 bg-white/95 p-3 shadow-lg shadow-slate-900/10 backdrop-blur sm:-bottom-4 sm:right-0">
              <div className="flex items-center gap-2">
                <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-700" />
                <span className="text-[10px] font-semibold text-slate-800 sm:text-xs">FEFO · earliest-expiring batch #2026-A set aside</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="mobile-ingress" aria-labelledby="mobile-ingress-title" className="border-t border-slate-200 bg-slate-50 py-20 sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 md:grid-cols-2 lg:gap-16 lg:px-8">
        <div className="order-2 md:order-1">
          <figure className="mx-auto max-w-[370px] rounded-[2.4rem] border-[7px] border-slate-900 bg-slate-900 p-2 shadow-2xl shadow-slate-300/70">
            <div className="overflow-hidden rounded-[1.8rem] bg-white">
              <div className="flex h-8 items-center justify-center bg-white">
                <span className="h-1.5 w-16 rounded-full bg-slate-300" />
              </div>
              <div className="flex items-center gap-2 border-y border-slate-100 px-4 py-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">AM</span>
                <div>
                  <p className="text-xs font-bold text-slate-900">Al-Madina Traders</p>
                  <p className="text-[10px] text-slate-500">Customer order</p>
                </div>
                <MessageCircle className="ml-auto h-4 w-4 text-emerald-600" />
              </div>
              <div className="bg-[#F3F8F3] p-3">
                <div className="mb-2 rounded-2xl rounded-tl-sm bg-white p-3 text-[11px] leading-relaxed text-slate-700 shadow-sm">
                  Assalam o Alaikum, 50 bori chini bhej dein. Central Hub se.
                  <span className="mt-1 block text-right text-[9px] text-slate-400">10:42 AM</span>
                </div>
                <div className="ml-8 rounded-2xl rounded-tr-sm bg-emerald-100 p-3 text-[11px] leading-relaxed text-slate-700">
                  We found 50 bags in an eligible batch. Order is ready for your review.
                  <span className="mt-1 block text-right text-[9px] text-slate-500">Order to review · no bill yet</span>
                </div>
                <div className="mt-3 flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                  <img
                    src={whatsappIngress}
                    alt="WhatsApp order shown in LedgerAI for staff review"
                    className="h-full w-full object-contain"
                    loading="lazy"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between rounded-xl bg-white px-3 py-2 text-[10px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5"><Mic className="h-3 w-3 text-emerald-700" /> Voice note written out</span>
                  <span className="font-mono text-emerald-700">Ready to check</span>
                </div>
              </div>
            </div>
          </figure>
        </div>

        <div className="order-1 md:order-2">
          <p className="text-[11px] font-mono font-bold uppercase tracking-[0.18em] text-emerald-700">Orders from WhatsApp</p>
          <h2 id="mobile-ingress-title" className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Turn WhatsApp and voice orders into details your staff can check.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
            Capture customer messages in English or Roman Urdu, list the items and pack sizes, then check stock and the
            customer’s credit limit before anyone accepts the order.
          </p>
          <ul className="mt-6 space-y-3 text-sm text-slate-700">
            <li className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Written-out voice notes for staff to check.</span></li>
            <li className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Clear items, quantities, pack sizes, and selected godown.</span></li>
            <li className="flex items-start gap-2.5"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /><span>Manual entry whenever you need it.</span></li>
          </ul>
        </div>
      </div>
    </section>

    <section aria-labelledby="guardrail-band-title" className="overflow-hidden bg-[#04120F] py-20 text-white sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 md:grid-cols-[0.9fr_1.1fr] lg:px-8">
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-300">WhatsApp order &amp; balance checks</p>
          <h2 id="guardrail-band-title" className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Orders are checked. You decide what gets posted.
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-relaxed text-emerald-50/75">
            No 01 Sale bill is issued until a person approves the order. LedgerAI checks earliest-expiring stock and
            the customer’s credit limit first.
          </p>
          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-300/10 px-3 py-2 text-xs font-semibold text-emerald-100">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            You can enter orders and bill manually at any time.
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[440px] px-4 py-8 sm:px-8">
          <div className="relative rounded-[2.2rem] border border-white/15 bg-[#F0F5F0] p-2 shadow-2xl shadow-black/30">
            <div className="overflow-hidden rounded-[1.7rem]">
              <div className="flex items-center gap-3 bg-white px-4 py-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-900">MT</span>
                <div>
                  <p className="text-xs font-bold text-slate-900">Mandi Traders</p>
                  <p className="text-[10px] text-slate-500">WhatsApp voice order</p>
                </div>
                <span className="ml-auto h-2 w-2 rounded-full bg-emerald-500" />
              </div>
              <div className="space-y-3 bg-[#E9F1E8] p-4">
                <div className="max-w-[90%] rounded-2xl rounded-tl-sm bg-white p-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                  Assalam o Alaikum, 50 bori chini bhej dein. Central Hub se. Pichla hisaab bhi check kar lena.
                  <span className="mt-1 block text-right text-[9px] text-slate-400">10:42 AM</span>
                </div>
                <div className="ml-auto max-w-[88%] rounded-2xl rounded-tr-sm bg-[#D9FDD3] p-3 text-xs leading-relaxed text-slate-800 shadow-sm">
                  Order details: 50 bags of sugar · Central Hub. Stock and customer balance checked. Ready for your approval.
                  <span className="mt-1 block text-right text-[9px] text-slate-500">Not billed · 10:42 AM</span>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-emerald-100 bg-white px-3 py-2 text-[10px] text-slate-700">
                  <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" />
                  01 Sale is issued only after your approval
                </div>
              </div>
            </div>
          </div>
          <div className="absolute left-0 top-5 rounded-2xl border border-emerald-200/20 bg-[#0A382C] px-3 py-2 text-[10px] font-semibold text-emerald-100 shadow-xl sm:-left-2 sm:text-xs">
            <span className="flex items-center gap-2"><Mic className="h-3.5 w-3.5 text-emerald-300" /> Voice note written out · ready to check</span>
          </div>
          <div className="absolute bottom-4 right-0 rounded-2xl border border-emerald-200/20 bg-[#0A382C] px-3 py-2 text-[10px] font-semibold text-emerald-100 shadow-xl sm:-right-2 sm:text-xs">
            <span className="flex items-center gap-2"><ShieldCheck className="h-3.5 w-3.5 text-emerald-300" /> Customer credit checked</span>
          </div>
        </div>
      </div>
    </section>
  </>
);

export default ProductPreviewSection;
