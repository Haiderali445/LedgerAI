import React, { useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  FileText,
  Keyboard,
  Mail,
  MessageCircle,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react';
import orderWorkflow from '../../assets/img/Order Workflow.jpeg';

const channels = [
  {
    id: 'whatsapp',
    name: 'WhatsApp Orders',
    icon: MessageCircle,
    sample: '50 bori chini bhej dein · customer message',
    draft: '50 bags · Sugar Grade-A · Central Hub',
  },
  {
    id: 'voice',
    name: 'Roman Urdu Voice Notes',
    icon: AudioLines,
    sample: '“20 carton ghee bhej dein” · voice note',
    draft: '20 cartons · Banaspati Ghee · needs review',
  },
  {
    id: 'email',
    name: 'Email Orders',
    icon: Mail,
    sample: 'Purchase request · attached order sheet',
    draft: '12 items · quantities listed',
  },
  {
    id: 'pos',
    name: 'Counter POS (F1)',
    icon: ShoppingCart,
    sample: 'Walk-in order · Counter 01',
    draft: '4 items · customer and price confirmed',
  },
  {
    id: 'manual',
    name: 'Manual Entry',
    icon: Keyboard,
    sample: 'Order entered by staff at the counter',
    draft: 'Staff entered · ready to check',
  },
];

const approvalSteps = [
  { number: '01', title: 'Capture', detail: 'Keep the original message with the order details.' },
  { number: '02', title: 'Set Aside Earliest-Expiry Stock', detail: 'Use the batch that expires soonest first (FEFO) across your godowns.' },
  { number: '03', title: 'Check Balance & Credit Limit', detail: 'See what the customer owes (DR) or has in credit (CR) before dispatch.' },
  { number: '04', title: 'Manager Approval', detail: 'A staff member or manager approves before the voucher is issued.' },
];

const tradeExamples = [
  {
    label: 'English',
    lang: 'en',
    query: 'Please send 20 cartons of ghee from Central Hub. Check my balance first.',
    dir: 'ltr' as const,
  },
  {
    label: 'Urdu',
    lang: 'ur',
    query: 'مرکزی گودام سے گھی کے 20 کارٹن بھیج دیں۔ پہلے میرا حساب دیکھ لیں۔',
    dir: 'rtl' as const,
  },
  {
    label: 'Roman Urdu',
    lang: 'ur-Latn',
    query: 'Markazi godaam se ghee ke 20 carton bhej dein. Pehle mera hisaab dekh lein.',
    dir: 'ltr' as const,
  },
];

export const ArrowedWorkflowSection: React.FC = () => {
  const [activeChannel, setActiveChannel] = useState(channels[0].id);
  const selectedChannel = channels.find((channel) => channel.id === activeChannel) ?? channels[0];

  const QueueCard = () => (
    <div key={selectedChannel.id} className="h-full rounded-3xl border border-emerald-200 bg-white p-4 shadow-xl shadow-emerald-950/10 animate-fadeIn motion-reduce:animate-none sm:p-5" aria-live="polite">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <p className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-emerald-700">Ready for review</p>
          <h3 className="mt-1 text-sm font-bold text-slate-900 sm:text-base">Orders to Review</h3>
        </div>
        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[9px] font-mono font-bold text-emerald-800 sm:text-[10px]">Needs review</span>
      </div>
      <div className="mt-4 space-y-3">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-[9px] font-mono uppercase tracking-wide text-slate-500">Order came from</p>
          <p className="mt-1 text-xs font-semibold text-slate-800">{selectedChannel.name}</p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-600">{selectedChannel.sample}</p>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
          <p className="text-[9px] font-mono uppercase tracking-wide text-emerald-800">Order details</p>
          <p className="mt-1 text-xs font-bold text-slate-900">{selectedChannel.draft}</p>
        </div>
        <div className="flex items-center gap-2 text-[10px] leading-relaxed text-slate-600">
          <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-700" />
          Checks earliest-expiring stock and customer balance; a person approves before billing.
        </div>
      </div>
    </div>
  );

  return (
    <section id="how-it-works" className="border-t border-slate-200 bg-white py-20 sm:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-14">
          <div>
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-700">01 | Order Intake</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Orders come in six ways. One list for your team to check.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600">
              WhatsApp text, voice notes, email orders and attachments, counter sales, and manual entry all reach the same order list.
              Choose a source to see how its details are presented for review.
            </p>
            <div className="mt-6 flex items-start gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <FileText className="h-4 w-4" />
              </span>
              <p className="text-xs leading-relaxed text-slate-700">
                Staff can check order photos and email attachments alongside messages. A person approves before a voucher is issued.
              </p>
            </div>
          </div>

          <div>
            <div className="relative hidden min-h-[420px] rounded-3xl border border-slate-200 bg-slate-50 p-4 lg:block">
              <svg aria-hidden="true" viewBox="0 0 720 420" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
                <defs>
                  <marker id="ingress-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="#059669" />
                  </marker>
                </defs>
                {[40, 116, 192, 268, 344].map((y, index) => (
                  <path
                    key={y}
                    d={`M236 ${y} C310 ${y}, 328 ${146 + index * 35}, 414 ${146 + index * 35}`}
                    fill="none"
                    stroke={selectedChannel.id === channels[index].id ? '#059669' : '#94A3B8'}
                    strokeWidth={selectedChannel.id === channels[index].id ? '2.5' : '1.5'}
                    strokeDasharray="7 7"
                    markerEnd="url(#ingress-arrow)"
                    className="transition-colors motion-reduce:transition-none"
                  />
                ))}
              </svg>

              {channels.map((channel, index) => {
                const Icon = channel.icon;
                return (
                  <button
                    key={channel.id}
                    type="button"
                    aria-pressed={activeChannel === channel.id}
                    onClick={() => setActiveChannel(channel.id)}
                    style={{ top: `${12 + index * 76}px` }}
                    className={`absolute left-[2%] z-10 flex min-h-14 w-[32%] items-center gap-2 rounded-2xl border px-3 text-left text-[11px] font-semibold shadow-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none ${
                      activeChannel === channel.id
                        ? 'border-emerald-400 bg-white text-emerald-900 shadow-md shadow-emerald-900/10'
                        : 'border-slate-200 bg-white/95 text-slate-700 hover:border-emerald-200'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{channel.name}</span>
                  </button>
                );
              })}

              <div className="absolute bottom-[13%] right-[2%] top-[27%] z-10 w-[40%]">
                <QueueCard />
              </div>
            </div>

            <div className="lg:hidden">
              <div role="group" aria-label="Order intake channels" className="grid grid-cols-2 gap-2">
                {channels.map((channel) => {
                  const Icon = channel.icon;
                  return (
                    <button
                      key={channel.id}
                      type="button"
                      aria-pressed={activeChannel === channel.id}
                      onClick={() => setActiveChannel(channel.id)}
                      className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-[10px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none ${
                        activeChannel === channel.id ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-emerald-700" />
                      {channel.name}
                    </button>
                  );
                })}
              </div>
              <svg aria-hidden="true" viewBox="0 0 360 56" className="h-14 w-full">
                <defs>
                  <marker id="ingress-mobile-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
                    <path d="M0 0 8 4 0 8z" fill="#059669" />
                  </marker>
                </defs>
                <path d="M180 2v46" fill="none" stroke="#059669" strokeWidth="2" strokeDasharray="6 6" markerEnd="url(#ingress-mobile-arrow)" />
              </svg>
              <div className="min-h-[255px]">
                <QueueCard />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-20 sm:mt-24">
          <div className="mx-auto mb-8 max-w-3xl text-center">
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-700">Orders in your customers’ words</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              English, Urdu, and Roman Urdu orders—ready for staff to check.
            </h2>
            <p className="mt-3 text-sm text-slate-600">Your team can review the details the same way, whichever language the customer uses.</p>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {tradeExamples.map((example) => (
              <article key={example.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-5 transition-all hover:-translate-y-1 hover:border-emerald-200 hover:shadow-lg motion-reduce:transform-none motion-reduce:transition-none">
                <span className="inline-flex rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-mono font-semibold text-slate-600">
                  {example.label}
                </span>
                <p lang={example.lang} dir={example.dir} className={`mt-4 min-h-[72px] text-sm leading-relaxed text-slate-800 ${example.dir === 'rtl' ? 'text-right' : ''}`}>
                  “{example.query}”
                </p>
                <div className="mt-4 rounded-xl border border-emerald-100 bg-white p-3">
                  <p className="text-[9px] font-mono font-bold uppercase tracking-wide text-emerald-700">Order details for review</p>
                  <p className="mt-1 text-xs font-semibold leading-relaxed text-slate-800">20 cartons Ghee · Central Hub · Khata check requested</p>
                  <p className="mt-1 text-[10px] text-slate-500">Not billed · staff checks first</p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <div className="mt-20 grid items-center gap-8 lg:mt-24 lg:grid-cols-2 lg:gap-12">
          <div>
            <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-700">Before an order is posted</p>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Four steps from customer order to approved voucher.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              No bill is issued while stock and the customer balance are checked. A person decides when the order is ready.
            </p>

            <ol className="relative mt-7 space-y-5 before:absolute before:bottom-5 before:left-[15px] before:top-5 before:w-px before:bg-emerald-200">
              {approvalSteps.map((step) => (
                <li key={step.number} className="relative flex gap-4">
                  <span className="z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-emerald-200 bg-white text-[10px] font-mono font-bold text-emerald-800 shadow-sm">
                    {step.number}
                  </span>
                  <div className="pt-0.5">
                    <h3 className="text-sm font-bold text-slate-900">Step {step.number} · {step.title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <figure className="rounded-3xl border border-slate-200 bg-white p-2 shadow-xl shadow-slate-200/70 sm:p-3">
            <div className="flex aspect-[16/9] items-center justify-center rounded-2xl bg-slate-50 p-2 sm:p-4">
              <img src={orderWorkflow} alt="Order from customer request through staff-approved bill and balance update" className="h-full w-full object-contain" loading="lazy" />
            </div>
            <figcaption className="flex items-center justify-between gap-3 px-3 py-3 text-xs">
              <span className="font-semibold text-slate-900">From order to Udhaar Khata</span>
              <span className="inline-flex items-center gap-1 font-mono text-emerald-700"><ArrowRight className="h-3 w-3" /> Staff approval</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
};

export default ArrowedWorkflowSection;
