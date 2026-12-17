import React from 'react';
import { BadgeCheck, Boxes, Check, FileText, ShieldCheck, Truck } from 'lucide-react';
import fefoWarehouse from '../../assets/img/FEFO Warehouse.jpeg';

const voucherCharges = [
  ['Bilty · Freight', '₨ 4,200'],
  ['Mazdoori · Labor', '₨ 2,000'],
  ['WHT Sec 236G/H · withholding tax', '₨ 2,677.50'],
  ['Kasar roundoff', '− ₨ 377.50'],
];

export const WarehouseDesktopSection: React.FC = () => (
  <section id="khata-stock" className="border-t border-slate-200 bg-slate-50 py-20 sm:py-24">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="mx-auto mb-10 max-w-3xl text-center">
        <p className="text-[11px] font-mono font-bold uppercase tracking-[0.2em] text-emerald-700">02 | Stock &amp; Delivery</p>
        <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          Stock control and billing, from godown to delivery.
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
          Set aside the batch that expires soonest, work out each bill clearly, and show the customer balance on the delivery slip.
        </p>
      </div>

      <div className="relative mx-auto max-w-6xl sm:pb-36">
        <div className="rounded-3xl border border-slate-200 bg-white p-3 shadow-2xl shadow-slate-300/50 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Boxes className="h-4 w-4" /></span>
              <div>
                <p className="text-xs font-bold text-slate-900">Stock at each godown</p>
                <p className="text-[10px] text-slate-500">3 godowns · stock can be set aside for orders</p>
              </div>
            </div>
            <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-mono font-semibold text-emerald-800">FEFO · EARLIEST EXPIRY FIRST</span>
          </div>

          <div className="grid gap-4 lg:grid-cols-[1.4fr_0.6fr]">
            <figure className="rounded-2xl border border-slate-200 bg-slate-50 p-2 sm:p-3">
              <div className="flex aspect-[16/10] items-center justify-center rounded-xl bg-white p-2 sm:p-3">
                <img
                  src={fefoWarehouse}
                  alt="LedgerAI stock screen showing batches ordered by earliest expiry across godowns"
                  className="h-full w-full object-contain"
                  loading="lazy"
                />
              </div>
              <figcaption className="flex flex-wrap items-center justify-between gap-2 px-2 pt-3 text-[10px] text-slate-600">
                <span className="font-semibold text-slate-800">Multi-warehouse stock &amp; batch visibility</span>
                <span className="font-mono text-emerald-700">WH-01 · WH-02 · WH-03</span>
              </figcaption>
            </figure>

            <aside className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono font-bold uppercase tracking-wide text-emerald-700">Stock set aside for an order</p>
                  <h3 className="mt-1 text-sm font-bold text-slate-900">Earliest-expiring batches first</h3>
                </div>
                <ShieldCheck className="h-5 w-5 text-emerald-700" />
              </div>
              <div className="mt-4 space-y-2">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <div className="flex items-center justify-between gap-2 text-[10px]">
                    <span className="font-mono font-bold text-emerald-900">#2026-A · Main Godown</span>
                    <span className="text-emerald-800">Earliest expiry</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <span className="text-slate-700">Sugar Grade-A · 50 bags</span>
                    <span className="font-semibold text-emerald-800">Reserved</span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[10px]">
                  <div className="flex items-center justify-between"><span className="text-slate-600">WH-02 · North Depot</span><span className="font-mono text-slate-800">420 bags</span></div>
                  <div className="mt-2 flex items-center justify-between"><span className="text-slate-600">WH-03 · Central Hub</span><span className="font-mono text-slate-800">240 bags</span></div>
                </div>
              </div>
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-mono font-bold uppercase text-slate-600">Purchase and sale bill charges</p>
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-[9px] font-mono text-slate-700">00 Purchase · goods bought / 01 Sale · goods sold</span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {voucherCharges.map(([label, amount]) => (
                    <li key={label} className="flex justify-between gap-3 text-[10px]">
                      <span className="text-slate-600">{label}</span>
                      <span className="shrink-0 font-mono font-medium text-slate-800">{amount}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-[10px] text-slate-600">
            <span className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-emerald-700" /> Stock set aside before picking</span>
            <span className="inline-flex items-center gap-1.5"><FileText className="h-3.5 w-3.5 text-emerald-700" /> Bill charges shown one by one</span>
          </div>
        </div>

        <aside aria-label="Mobile delivery slip and Khata confirmation" className="relative z-10 mx-auto mt-5 w-[min(100%,260px)] rounded-[2.2rem] border-[7px] border-slate-900 bg-slate-900 p-2 shadow-2xl shadow-slate-900/30 sm:absolute sm:bottom-0 sm:right-2 sm:mt-0">
          <div className="overflow-hidden rounded-[1.65rem] bg-white">
            <div className="flex h-7 items-center justify-center"><span className="h-1.5 w-14 rounded-full bg-slate-300" /></div>
            <div className="border-y border-slate-100 px-3 py-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-[9px] font-mono font-bold uppercase tracking-wide text-emerald-700">Delivery slip</p>
                  <p className="mt-1 text-xs font-bold text-slate-900">01 Sale · #INV-1084</p>
                </div>
                <Truck className="h-4 w-4 text-emerald-700" />
              </div>
            </div>
            <div className="space-y-3 bg-slate-50 p-3">
              <div className="rounded-xl border border-slate-200 bg-white p-3">
                <p className="text-[10px] font-semibold text-slate-900">50 bags · Sugar Grade-A</p>
                <p className="mt-1 text-[9px] text-slate-500">Main Godown · Batch #2026-A</p>
                <div className="mt-2 flex items-center gap-1.5 text-[9px] font-semibold text-emerald-700"><BadgeCheck className="h-3.5 w-3.5" /> Earliest-expiring stock set aside</div>
              </div>
              <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                <div className="flex items-center justify-between text-[9px]">
                  <span className="font-mono uppercase tracking-wide text-emerald-800">Udhaar Khata · customer ledger</span>
                  <span className="font-semibold text-emerald-800">DR · amount due</span>
                </div>
                <p className="mt-1 text-sm font-bold tabular-nums text-slate-900">₨ 1,240,000</p>
                <p className="mt-1 text-[9px] text-slate-600">Credit limit checked · within limit</p>
              </div>
              <div className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-2 py-2 text-[9px] font-semibold text-white">
                <Check className="h-3 w-3" /> Delivery and balance confirmed
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  </section>
);

export default WarehouseDesktopSection;
