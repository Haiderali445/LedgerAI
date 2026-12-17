import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Mail,
  ShieldCheck,
  Boxes,
  BookOpenCheck,
  ReceiptText,
  PhoneCall,
  Bot,
  AlertCircle,
  Check,
  TrendingUp,
  ShoppingBag,
} from 'lucide-react';
import aiMascot from '../../assets/img/ledger-icon-ai.jpg';
import operationsDesk from '../../assets/img/Operations Desk.jpeg';
import fifoLedger from '../../assets/img/FIFO Ledger.jpeg';
import billingCounter from '../../assets/img/Billing Counter.jpeg';

interface WaitlistModule {
  id: string;
  name: string;
  icon: React.ElementType;
  benefit: string;
}

const operationalPreviews = [
  {
    id: 'operations',
    title: 'Operations Desk',
    image: operationsDesk,
    alt: 'LedgerAI operations desk managing warehouse, billing, and Khata workflows',
    detail: 'Warehouse stock, billing, and customer balances at a glance.',
  },
  {
    id: 'billing',
    title: 'Billing Counter',
    image: billingCounter,
    alt: 'LedgerAI counter billing and invoice screen',
    detail: 'Bills for goods bought (00 Purchase) and goods sold (01 Sale).',
  },
  {
    id: 'khata',
    title: 'FIFO Ledger',
    image: fifoLedger,
    alt: 'LedgerAI customer ledger showing payments applied to oldest unpaid bills',
    detail: 'FIFO means payments go to the oldest unpaid bills first; see each customer balance.',
  },
];

export const SoonToComePage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [activePreviewId, setActivePreviewId] = useState(operationalPreviews[0].id);

  const modules: WaitlistModule[] = [
    {
      id: 'sales',
      name: 'Sales & Orders',
      icon: ShoppingBag,
      benefit: 'Put incoming orders in a list for staff to check, convert pack quantities, and check the customer’s credit limit.',
    },
    {
      id: 'purchase',
      name: 'Purchase & Billing',
      icon: ReceiptText,
      benefit: 'Make 00 Purchase (goods bought) and 01 Sale (goods sold) vouchers with Bilty (freight), Mazdoori (labor), WHT Sec 236G/H (withholding tax), and Kasar (rounding adjustment).',
    },
    {
      id: 'stock',
      name: 'Warehouse Stock',
      icon: Boxes,
      benefit: 'Set aside stock across godowns, using the batch that expires soonest first (FEFO).',
    },
    {
      id: 'khata',
      name: 'Udhaar Khata',
      icon: BookOpenCheck,
      benefit: 'See live Udhaar Khata balances—what a customer owes (DR) or has in credit (CR)—check the credit limit, and apply payments to the oldest unpaid bills first (FIFO).',
    },
    {
      id: 'channels',
      name: 'WhatsApp & Email',
      icon: PhoneCall,
      benefit: 'Receive WhatsApp voice notes and Roman Urdu orders, then send printable delivery slips.',
    },
    {
      id: 'ai',
      name: 'Order Message Helper',
      icon: Bot,
      benefit: 'Turn voice notes and typed orders into details for staff to check before anything is posted.',
    },
  ];

  const [activeModuleId, setActiveModuleId] = useState<string>(modules[0].id);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter your work or business email address.');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      setError('Please provide a valid business email address.');
      return;
    }

    // Save to local storage for persistence
    try {
      const existing = JSON.parse(localStorage.getItem('ledgerai_waitlist') || '[]');
      if (!existing.includes(trimmed)) {
        existing.push(trimmed);
        localStorage.setItem('ledgerai_waitlist', JSON.stringify(existing));
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }

    setSubmittedEmail(trimmed);
    setError(null);
    setEmail('');
  };

  const selectedModule = modules.find((m) => m.id === activeModuleId) || modules[0];
  const SelectedIcon = selectedModule.icon;
  const activePreview = operationalPreviews.find((preview) => preview.id === activePreviewId) || operationalPreviews[0];

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col justify-between relative overflow-hidden py-8 sm:py-12 px-4 sm:px-6 lg:px-8 selection:bg-emerald-200 selection:text-slate-900">

      {/* 1. Top Bar */}
      <header className="max-w-6xl mx-auto w-full flex items-center justify-between mb-8 sm:mb-12">
        <Link to="/" className="flex items-center gap-2.5 group">
          <img
            src={aiMascot}
            alt="LedgerAI Emblem"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl object-cover border border-slate-200 shadow-md shadow-slate-200 group-hover:border-emerald-300 transition-all"
          />
          <span className="font-extrabold text-lg sm:text-xl tracking-tight text-slate-900 font-sans">
            Ledger<span className="text-emerald-600">AI</span>
          </span>
        </Link>

        <Link
          to="/"
          className="px-4 py-2 rounded-full bg-white hover:bg-slate-50 border border-slate-200 hover:border-emerald-300 text-xs font-semibold text-slate-700 hover:text-slate-900 flex items-center gap-1.5 transition-all shadow-sm active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Home</span>
        </Link>
      </header>

      {/* 2. Waitlist Hero Card (rounded-3xl) */}
      <main className="max-w-6xl mx-auto w-full my-auto space-y-8">
        <section aria-labelledby="portal-access-title" className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7 shadow-xl shadow-slate-200/70">
          <div className="mb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-emerald-700">LedgerAI portals</span>
              <h2 id="portal-access-title" className="mt-1 text-2xl sm:text-3xl font-extrabold text-slate-900">Open a LedgerAI portal</h2>
            </div>
            <p className="max-w-md text-xs leading-relaxed text-slate-600">Choose a portal to open the LedgerAI tools you use.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { title: 'Counter POS', href: '/pos', badge: 'F1 Live', icon: ShoppingBag },
              { title: 'Staff & Operator Login', href: '/staff-login', badge: 'Operational', icon: ShieldCheck },
              { title: 'Company Dashboard', href: '/dashboard', badge: 'Management', icon: TrendingUp },
              { title: 'Platform Control', href: '/platform', badge: 'Platform Owner', icon: Boxes },
            ].map((portal) => {
              const Icon = portal.icon;
              return (
                <Link key={portal.href} to={portal.href} className="group flex min-h-32 flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50 p-4 transition-all hover:-translate-y-1 hover:border-emerald-300 hover:bg-white hover:shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transform-none motion-reduce:transition-none">
                  <div className="flex items-start justify-between gap-3">
                    <Icon className="h-5 w-5 text-emerald-700" />
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-mono text-emerald-800">{portal.badge}</span>
                  </div>
                  <span className="mt-4 text-sm font-bold leading-snug text-slate-900 group-hover:text-emerald-800">{portal.title}</span>
                </Link>
              );
            })}
          </div>
          <div className="mt-5 grid items-center gap-4 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="text-[10px] font-mono font-bold uppercase tracking-[0.16em] text-emerald-700">Preview screens</p>
              <div role="group" aria-label="Choose a screen preview" className="mt-3 flex flex-wrap gap-2">
                {operationalPreviews.map((preview) => (
                  <button
                    key={preview.id}
                    type="button"
                    aria-pressed={activePreviewId === preview.id}
                    onClick={() => setActivePreviewId(preview.id)}
                    className={`rounded-full border px-3 py-2 text-[10px] font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none ${
                      activePreviewId === preview.id
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-emerald-800'
                    }`}
                  >
                    {preview.title}
                  </button>
                ))}
              </div>
              <p key={activePreview.id} className="mt-3 text-xs leading-relaxed text-slate-600 animate-fadeIn motion-reduce:animate-none">
                {activePreview.detail}
              </p>
            </div>
            <figure className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
              <div className="flex aspect-[16/9] items-center justify-center rounded-xl bg-white p-2 sm:p-4">
                <img
                  key={activePreview.id}
                  src={activePreview.image}
                  alt={activePreview.alt}
                  className="h-full w-full object-contain animate-fadeIn motion-reduce:animate-none"
                  loading="lazy"
                />
              </div>
              <figcaption className="flex items-center justify-between gap-2 px-2 pt-2 text-[10px]">
                <span className="font-semibold text-slate-800">{activePreview.title}</span>
                <span className="font-mono text-emerald-700">Screen preview</span>
              </figcaption>
            </figure>
          </div>
        </section>

        <div className="rounded-3xl bg-slate-50 border border-slate-200 shadow-xl shadow-slate-200/70 p-6 sm:p-12 relative overflow-hidden">
          {/* Subtle top edge highlight */}
          <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-emerald-400/40 to-transparent" />

          {/* Eyebrow Label with AI Mascot Pill */}
          <div className="flex items-center justify-between mb-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 border border-emerald-100 text-xs font-mono text-emerald-700">
              <Sparkles className="w-3.5 h-3.5" />
              <span>EARLY ACCESS WAITLIST</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200">
              <img src={aiMascot} alt="LedgerAI icon" className="w-5 h-5 rounded-full object-cover" />
              <span className="text-[11px] font-mono text-slate-700">Order review ready</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left: Pitch & Quick Checkmarks */}
            <div className="lg:col-span-7 text-left">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900 font-sans leading-[1.15]">
                Wholesale orders, stock &amp; Khata—{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-700 via-emerald-600 to-emerald-500">
                  clear at every step.
                </span>
              </h1>

              <p className="mt-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                Get updates as LedgerAI opens to wholesalers, distributors, godowns, and Mandi traders. Check WhatsApp
                orders, use earliest-expiring stock first, and track customer balances—with manual entry whenever you need it.
              </p>

              {/* 3 Quick Checkmarks */}
              <div className="mt-6 space-y-2.5 font-sans">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span>Bring WhatsApp and email orders into one list</span>
                </div>

                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span>Find stock by godown; use earliest-expiring batches first</span>
                </div>

                <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
                  <div className="w-5 h-5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <Check className="w-3 h-3" />
                  </div>
                  <span>Manual entry whenever you need it</span>
                </div>
              </div>
            </div>

            {/* Right: Interactive Email Capture Box */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm text-left">
                {!submittedEmail ? (
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="email" className="block text-xs font-semibold text-slate-800 mb-1.5 font-sans">
                        Work or business email
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (error) setError(null);
                          }}
                          placeholder="name@company.com"
                          className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-xs sm:text-sm text-slate-900 placeholder-slate-400 transition-all font-mono outline-none"
                        />
                      </div>
                      {error && (
                        <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-700 font-sans">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{error}</span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      className="w-full py-3 px-4 rounded-full text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 border border-emerald-700/20 shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-95 motion-reduce:transform-none motion-reduce:transition-none"
                    >
                      <span>Join the Waitlist</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>

                    <p className="text-[11px] text-slate-600 text-center font-mono">
                      We’ll contact you as early access opens.
                    </p>
                  </form>
                ) : (
                  <div className="text-center py-4 space-y-4 animate-fadeIn" role="status" aria-live="polite">
                    <div className="relative mx-auto w-16 h-16">
                      <img
                        src={aiMascot}
                        alt="LedgerAI icon"
                        className="w-16 h-16 rounded-2xl object-cover border border-emerald-500/30 shadow-lg shadow-emerald-500/10"
                      />
                      <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-600 border-2 border-white text-white flex items-center justify-center shadow">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-slate-900 font-sans">You’re on the early-access list!</h3>
                      <p className="mt-1 text-xs text-emerald-700 font-mono break-all">{submittedEmail}</p>
                      <p className="mt-2 text-xs text-slate-600 leading-relaxed">
                        We’ll email you when a place opens and send the setup details to this address.
                      </p>
                    </div>

                    <button
                      onClick={() => setSubmittedEmail(null)}
                      className="text-xs text-slate-600 hover:text-slate-900 underline decoration-slate-400 transition-colors pt-2 font-mono"
                    >
                      Add another email
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 3 Mini Snapshot Cards with tabular-nums */}
          <div className="mt-8 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-left font-mono">
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200">
              <span className="text-[10px] text-slate-600 uppercase tracking-wider block">WhatsApp Orders</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">Review</span>
              <span className="text-[10px] text-slate-600 block mt-0.5 font-sans">Staff checks before a bill</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200">
              <span className="text-[10px] text-slate-600 uppercase tracking-wider block">Manual Entry</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">Anytime</span>
              <span className="text-[10px] text-slate-600 block mt-0.5 font-sans">Keep billing without online tools</span>
            </div>
            <div className="p-3.5 rounded-2xl bg-white border border-slate-200">
              <span className="text-[10px] text-slate-600 uppercase tracking-wider block">Stock Rotation</span>
              <span className="text-lg font-bold text-emerald-700 tabular-nums">FEFO</span>
              <span className="text-[10px] text-slate-600 block mt-0.5 font-sans">Use earliest-expiring stock first</span>
            </div>
          </div>

          {/* 3. Interactive Module Pills (No Truncation) */}
          <div className="mt-8 pt-6 border-t border-slate-200 text-left">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] uppercase tracking-wider text-slate-600 font-mono font-bold">
                Choose a module to learn more:
              </p>
              <span className="text-[10px] text-emerald-700 font-mono hidden sm:inline">
                ● Selected: {selectedModule.name}
              </span>
            </div>

            {/* Clickable Module Pills - Clean Wrap, No Truncation */}
            <div className="flex flex-wrap gap-2.5">
              {modules.map((mod) => {
                const Icon = mod.icon;
                const isSelected = mod.id === activeModuleId;

                return (
                  <button
                    key={mod.id}
                    aria-pressed={isSelected}
                    onClick={() => setActiveModuleId(mod.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-medium flex items-center gap-2 transition-all border focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 motion-reduce:transition-none ${
                      isSelected
                        ? 'bg-emerald-600 border-emerald-700 text-white shadow-md shadow-emerald-600/20'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:text-slate-900'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-slate-500'}`} />
                    <span className="font-sans whitespace-nowrap">{mod.name}</span>
                  </button>
                );
              })}
            </div>

            {/* Dynamic 1-Line Business Benefit Box */}
            <div key={selectedModule.id} className="mt-4 p-4 rounded-2xl bg-white border border-emerald-200 flex items-start gap-3 animate-fadeIn motion-reduce:animate-none">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                <SelectedIcon className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <p className="font-bold text-slate-900 font-sans mb-0.5">{selectedModule.name}</p>
                <p className="text-slate-700 leading-relaxed font-sans">{selectedModule.benefit}</p>
              </div>
            </div>
          </div>
        </div>

        {/* 4. Who It's For + 01 / 02 / 03 Rollout Steps */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          {/* Who It's For */}
          <div className="p-6 sm:p-7 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 font-bold block mb-2">
              WHO IT'S FOR
            </span>
            <h3 className="text-lg font-bold text-slate-900 font-sans mb-4">Built for wholesale distribution</h3>
            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-slate-900 mb-0.5">Wholesale Distributors &amp; Godowns</p>
                <p className="text-slate-600 leading-relaxed">
                  Packaged goods, edible oil, grain, textiles, and chemicals moving cartons, bags, and pallets.
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="font-bold text-slate-900 mb-0.5">Mandi &amp; Commercial Market Traders</p>
                <p className="text-slate-600 leading-relaxed">
                  Businesses handling daily orders, changing prices, and traditional Udhaar Khata books.
                </p>
              </div>
            </div>
          </div>

          {/* 01 / 02 / 03 Rollout Steps */}
          <div className="p-6 sm:p-7 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between">
            <div>
              <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-700 font-bold block mb-2">
                HOW TO JOIN
              </span>
              <h3 className="text-lg font-bold text-slate-900 font-sans mb-4">Get started in three steps</h3>
              <div className="space-y-3 text-xs">
                <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 font-mono font-bold flex items-center justify-center shrink-0 text-xs">
                    01
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">Enter Your Business Email</p>
                    <p className="text-slate-600">Join the early-access list.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 font-mono font-bold flex items-center justify-center shrink-0 text-xs">
                    02
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">Set Up Your Items &amp; Godowns</p>
                    <p className="text-slate-600">Add your items, warehouses, and opening customer balances.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  <span className="w-6 h-6 rounded-lg bg-emerald-50 text-emerald-700 font-mono font-bold flex items-center justify-center shrink-0 text-xs">
                    03
                  </span>
                  <div>
                    <p className="font-bold text-slate-900">Connect WhatsApp &amp; Start Billing</p>
                    <p className="text-slate-600">Check order details, then issue a 00 Purchase or 01 Sale voucher.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* 5. Footer */}
      <footer className="max-w-5xl mx-auto w-full text-center text-xs text-slate-500 font-mono mt-8 sm:mt-12">
        <p>© 2026 LedgerAI · Department of Software Engineering, University of Gujrat</p>
      </footer>
    </div>
  );
};

export default SoonToComePage;
