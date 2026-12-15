import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpenCheck,
  Boxes,
  Calculator,
  LayoutDashboard,
  MessageSquareText,
  ShieldCheck,
  ShoppingBag,
  Store,
} from 'lucide-react';

const capabilityGroups = [
  {
    title: 'Order Channels',
    icon: MessageSquareText,
    items: ['WhatsApp messages', 'Roman Urdu voice notes', 'Email orders', 'Counter & manual entry'],
  },
  {
    title: '00/01 Billing & Tax',
    icon: Calculator,
    items: ['00 Purchase · goods bought', '01 Sale · goods sold', 'Bilty (freight) · Mazdoori (labor)', 'WHT Sec 236G/H tax · Kasar roundoff'],
  },
  {
    title: 'Warehouse & FEFO',
    icon: Boxes,
    items: ['Stock across godowns', 'FEFO · earliest expiry first', 'Set stock aside for orders', 'Packing slip checks'],
  },
  {
    title: 'Udhaar Khata & Audit',
    icon: BookOpenCheck,
    items: ['DR · amount customer owes', 'CR · customer credit', 'Check the credit limit', 'FIFO · oldest unpaid bills first'],
  },
];

const portals = [
  { title: 'Counter POS', href: '/pos', badge: 'F1 Live', icon: ShoppingBag, detail: 'Open the counter and start billing.' },
  { title: 'Staff & Operator Login', href: '/staff-login', badge: 'Operational', icon: ShieldCheck, detail: 'Sign in to staff and operator tools.' },
  { title: 'Company Dashboard', href: '/dashboard', badge: 'Management', icon: LayoutDashboard, detail: 'See company sales and stock reports.' },
  { title: 'Platform Control', href: '/platform', badge: 'Platform Owner', icon: Store, detail: 'Open platform owner tools.' },
];

export const BenefitsSection: React.FC = () => (
  <section id="about" className="border-t border-slate-200 bg-white py-20 sm:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="grid gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-end lg:gap-14">
        <div>
          <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-700">About LedgerAI</p>
          <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Wholesale operations that stay understandable and under your control.
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
          LedgerAI supports wholesalers, godowns, and Mandi traders from WhatsApp and voice orders through staff-approved
          00 Purchase (goods bought) and 01 Sale (goods sold) vouchers. It works out Bilty (freight), Mazdoori (labor),
          WHT Sec 236G/H (withholding tax), and Kasar (rounding adjustment). FEFO (First-Expired, First-Out) uses the batch that expires soonest
          across your godowns. The Udhaar Khata is the customer ledger: DR is money owed, CR is credit on the account,
          and FIFO applies payments to the oldest unpaid bills first. Staff can enter and bill orders manually anytime.
        </p>
      </div>

      <div className="mt-10 rounded-3xl border border-emerald-100 bg-emerald-50/60 p-5 sm:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-emerald-800">What you can manage</p>
              <h3 id="capabilities" className="mt-1 text-xl font-bold text-slate-900 sm:text-2xl">From order to payment</h3>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-slate-600">Follow each order from the first message through final payment.</p>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {capabilityGroups.map((group) => {
            const Icon = group.icon;
            return (
              <article key={group.title} className="rounded-2xl border border-slate-200 bg-white p-4">
                <h4 className="flex items-center gap-2 text-xs font-bold text-slate-900">
                  <Icon className="h-4 w-4 text-emerald-700" />
                  {group.title}
                </h4>
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {group.items.map((item) => (
                    <li key={item} className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[10px] leading-snug text-slate-600">
                      {item}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>

      <section id="portals" aria-labelledby="portal-gateways-title" className="mt-14">
        <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-mono font-bold uppercase tracking-[0.18em] text-emerald-700">Portal access</p>
            <h3 id="portal-gateways-title" className="mt-1 text-2xl font-bold text-slate-900">Open a LedgerAI portal.</h3>
          </div>
          <p className="text-xs text-slate-600">Direct links to LedgerAI portals.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {portals.map((portal) => {
            const Icon = portal.icon;
            return (
              <Link
                key={portal.href}
                to={portal.href}
                className="group flex min-h-40 flex-col rounded-2xl border border-slate-200 bg-white p-4 transition-all hover:-translate-y-1 hover:border-emerald-300 hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transform-none motion-reduce:transition-none"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[9px] font-mono font-semibold text-emerald-800">{portal.badge}</span>
                </div>
                <h4 className="mt-4 text-sm font-bold leading-snug text-slate-900 group-hover:text-emerald-800">{portal.title}</h4>
                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <p className="text-[11px] leading-relaxed text-slate-600">{portal.detail}</p>
                  <ArrowRight className="h-4 w-4 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-1 motion-reduce:transition-none" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <p className="mt-8 flex items-center justify-center gap-2 text-center text-xs text-slate-600">
        <ShieldCheck className="h-4 w-4 text-emerald-700" />
        Staff approval before a bill is issued · manual entry available anytime
        <Link to="/coming-soon" className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:text-emerald-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600">
          Join waitlist <ArrowRight className="h-3 w-3" />
        </Link>
      </p>
    </div>
  </section>
);

export default BenefitsSection;
