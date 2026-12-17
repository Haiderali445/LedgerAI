import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/core/auth/authStore';
import { useTenant } from '@/core/tenant/tenantStore';
import { companyApi } from '@/core/api/endpoints/companyApi';
import type { CompanyProfileDto, InvoiceDto } from '@/types/api.types';
import { InvoiceType, INVOICE_TYPES_ORDERED, normalizeEnumValue } from '@/types/enums';
import { formatCurrency } from '@/lib/formatCurrency';
import './invoicePrint.css';

interface InvoicePrintPreviewModalProps {
  invoice: InvoiceDto | null;
  accountName: string;
  productNames: ReadonlyMap<string, string>;
  unitNames?: ReadonlyMap<string, string>;
  biltyNumber?: string | null;
  transporterName?: string | null;
  charges?: ReadonlyArray<{ chargeType: string; chargeDirection: string; amount: number }>;
  onClose: () => void;
}

export const InvoicePrintPreviewModal: React.FC<InvoicePrintPreviewModalProps> = ({
  invoice,
  accountName,
  productNames,
  unitNames,
  biltyNumber,
  transporterName,
  charges,
  onClose,
}) => {
  const { tenantCode } = useAuth();
  const tenant = useTenant();
  const [format, setFormat] = useState<'thermal' | 'a4'>('a4');
  const [companyProfile, setCompanyProfile] = useState<CompanyProfileDto | null>(null);

  useEffect(() => {
    if (!invoice || companyProfile) return;
    let cancelled = false;
    companyApi.getProfile().then((prof) => {
      if (!cancelled) setCompanyProfile(prof);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [invoice, companyProfile]);

  if (!invoice) return null;

  const type = normalizeEnumValue(invoice.invoiceType, INVOICE_TYPES_ORDERED);
  const series = invoice.voucherSeries || (type === InvoiceType.Purchase ? '00' : '01');
  const companyTitle = companyProfile?.businessName || tenant.companyName || tenantCode || 'LedgerAI';

  const downloadReceiptHtml = () => {
    const el = document.getElementById('invoice-print-document');
    if (!el) return;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${series}-${invoice.invoiceNumber}</title><style>body{font-family:system-ui,sans-serif;padding:24px;max-width:${format === 'thermal' ? '80mm' : '210mm'};margin:0 auto}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;font-size:12px}</style></head><body>${el.innerHTML}</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `invoice-${series}-${invoice.invoiceNumber}.html`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Modal isOpen={Boolean(invoice)} onClose={onClose} title="Invoice print preview" maxWidth="2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex gap-2" aria-label="Print format">
          <Button type="button" variant={format === 'thermal' ? 'primary' : 'outline'} onClick={() => setFormat('thermal')}>Thermal 80mm</Button>
          <Button type="button" variant={format === 'a4' ? 'primary' : 'outline'} onClick={() => setFormat('a4')}>A4 Invoice</Button>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={downloadReceiptHtml}>
            <Download className="h-4 w-4" />
            Download
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </Button>
        </div>
      </div>
      <article id="invoice-print-document" className={`invoice-print-document invoice-print-${format}`}>
        <header className="invoice-print-header">
          <p className="invoice-print-eyebrow">{type === InvoiceType.Purchase ? 'Purchase Voucher' : 'Sales Invoice'}</p>
          <h1>{companyTitle}</h1>
          {(companyProfile?.ntnNo || companyProfile?.strnNo) && (
            <p className="text-xs opacity-80">
              {companyProfile.ntnNo ? `NTN: ${companyProfile.ntnNo}` : ''}
              {companyProfile.ntnNo && companyProfile.strnNo ? ' · ' : ''}
              {companyProfile.strnNo ? `STRN: ${companyProfile.strnNo}` : ''}
            </p>
          )}
          {tenantCode && <p className="text-xs opacity-75">Workspace: {tenantCode}</p>}
          <p>{series} · {invoice.invoiceNumber}</p>
          <p>
            Issued: {new Date(invoice.issuedAt).toLocaleDateString()}
            {invoice.dueDate ? ` · Due: ${new Date(invoice.dueDate).toLocaleDateString()}` : ''}
          </p>
        </header>
        <section className="invoice-print-party">
          <strong>{type === InvoiceType.Purchase ? 'Supplier (Payment Out)' : 'Customer (Payment In)'}</strong>
          <span>{accountName}</span>
          <span>Status: {invoice.invoiceStatus}</span>
          {transporterName && <span>Transporter: {transporterName}</span>}
          {biltyNumber && <span>Bilty #: {biltyNumber}</span>}
        </section>
        <table className="invoice-print-lines">
          <thead><tr><th>Item</th><th>Qty / Unit</th><th>Rate</th><th>Amount</th></tr></thead>
          <tbody>{invoice.items.map((item) => (
            <tr key={item.id}>
              <td>{productNames.get(item.productId) ?? 'Product'}</td>
              <td>{item.quantity} {unitNames?.get(item.unitId) ?? ''}</td>
              <td>{formatCurrency(item.unitPrice)}</td>
              <td>{formatCurrency(item.lineTotal)}</td>
            </tr>
          ))}</tbody>
        </table>
        {charges && charges.length > 0 && (
          <section className="invoice-print-totals">
            {charges.map((ch, idx) => (
              <p key={idx}>
                <span>{ch.chargeType} ({ch.chargeDirection})</span>
                <strong>{formatCurrency(ch.amount)}</strong>
              </p>
            ))}
          </section>
        )}
        <section className="invoice-print-totals">
          <p><span>Subtotal</span><strong>{formatCurrency(invoice.subtotalAmount)}</strong></p>
          <p><span>Discount</span><strong>{formatCurrency(invoice.discountAmount)}</strong></p>
          <p><span>Tax</span><strong>{formatCurrency(invoice.taxAmount)}</strong></p>
          <p className="invoice-print-grand-total"><span>Total</span><strong>{formatCurrency(invoice.grandTotal)}</strong></p>
          <p><span>{type === InvoiceType.Purchase ? 'Payment Out / Paid' : 'Payment In / Paid'}</span><strong>{formatCurrency(invoice.amountPaid)}</strong></p>
          <p><span>Balance due</span><strong>{formatCurrency(invoice.balanceDue)}</strong></p>
        </section>
        <footer className="invoice-print-footer">Thank you.</footer>
      </article>
    </Modal>
  );
};
