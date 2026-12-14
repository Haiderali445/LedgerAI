import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { WorkbenchLayout } from '@/app/layouts/WorkbenchLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { ACCOUNT_TYPES_ORDERED, AccountType, InvoiceType, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, InvoiceDto, OrderDto, ProductDto, StockBatchDto, WarehouseDto } from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';

type CreateMode = 'from-order' | 'direct';
const invoiceError = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The invoice request failed. Please try again.';

export const InvoicesWorkbenchPage: React.FC = () => {
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [batches, setBatches] = useState<StockBatchDto[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDto | null>(null);
  const [mode, setMode] = useState<CreateMode>('from-order');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(InvoiceType.Sale);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [orderId, setOrderId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [initialPaymentAmount, setInitialPaymentAmount] = useState(0);
  const [dueDate, setDueDate] = useState('');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [returnQuantity, setReturnQuantity] = useState('');
  const [returnItemId, setReturnItemId] = useState('');
  const [autoAllocateReturn, setAutoAllocateReturn] = useState(true);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextInvoices, nextAccounts, nextOrders, nextProducts, nextWarehouses] = await Promise.all([
        invoicesApi.list(),
        accountsApi.list(),
        ordersApi.list(),
        catalogApi.listProducts(),
        inventoryApi.listWarehouses(),
      ]);
      setInvoices(nextInvoices);
      setAccounts(nextAccounts);
      setOrders(nextOrders);
      setProducts(nextProducts);
      setWarehouses(nextWarehouses);
      setOrderId((current) => current || nextOrders[0]?.id || '');
      setAccountId((current) => current || nextAccounts[0]?.id || '');
      setProductId((current) => current || nextProducts[0]?.id || '');
      setWarehouseId((current) => current || nextWarehouses[0]?.id || '');
    } catch (loadError) {
      setError(invoiceError(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!productId || !warehouseId) {
      setBatches([]);
      return;
    }
    let cancelled = false;
    inventoryApi.listBatches(productId, warehouseId)
      .then((result) => { if (!cancelled) { setBatches(result); setBatchId((current) => current || result[0]?.id || ''); } })
      .catch((loadError: unknown) => { if (!cancelled) setError(invoiceError(loadError)); });
    return () => { cancelled = true; };
  }, [productId, warehouseId]);

  const filteredInvoices = useMemo(() => invoices.filter((invoice) =>
    `${invoice.invoiceNumber} ${invoice.voucherSeries} ${invoice.invoiceStatus} ${accounts.find((account) => account.id === invoice.accountId)?.name ?? ''}`
      .toLowerCase().includes(query.toLowerCase())
  ), [invoices, accounts, query]);
  const accountOptions = accounts.filter((account) =>
    normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ===
    (invoiceType === InvoiceType.Sale ? AccountType.Customer : AccountType.Supplier)
  );
  const selectedStatus = selectedInvoice?.invoiceStatus.toLowerCase() ?? '';
  const selectedInvoiceIsDraft = selectedStatus === 'draft';
  const selectedInvoiceIsVoided = selectedStatus === 'void' || selectedStatus === 'voided';

  const selectInvoice = async (invoice: InvoiceDto) => {
    setSelectedInvoice(invoice);
    setError(null);
    try {
      const detail = await invoicesApi.getById(invoice.id);
      setSelectedInvoice(detail);
      setReturnItemId(detail.items[0]?.id ?? '');
    } catch (loadError) {
      setError(invoiceError(loadError));
    }
  };

  const refreshSelected = async (id: string) => {
    const [detail, list] = await Promise.all([invoicesApi.getById(id), invoicesApi.list()]);
    setSelectedInvoice(detail);
    setInvoices(list);
  };

  const createInvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === 'from-order') {
        const result = await invoicesApi.issueFromOrder(orderId, {
          invoiceNumber: invoiceNumber.trim() || null,
          discountAmount,
          paymentAmount: initialPaymentAmount,
          dueDate: dueDate || null,
          charges: [],
        });
        setSelectedInvoice(result.invoice);
        setNotice(`Invoice ${result.invoice.invoiceNumber} issued from the order.`);
      } else {
        const product = products.find((item) => item.id === productId);
        const result = await invoicesApi.create({
          invoiceType,
          invoiceNumber: invoiceNumber.trim(),
          accountId,
          warehouseId,
          discountAmount,
          initialPaymentAmount,
          dueDate: dueDate || null,
          items: [{
            productId,
            warehouseId,
            batchId,
            unitId: product?.baseUnitId ?? '',
            quantity,
            unitPrice,
            discountAmount: 0,
            taxRate: 0,
          }],
          charges: [],
        });
        setSelectedInvoice(result.invoice);
        setNotice(`Invoice ${result.invoice.invoiceNumber} created.`);
      }
      setShowForm(false);
      setInvoiceNumber('');
      await loadData();
    } catch (createError) {
      setError(invoiceError(createError));
    } finally {
      setSaving(false);
    }
  };

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedInvoice) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await invoicesApi.recordPayment(selectedInvoice.id, { amount: Number(paymentAmount) });
      setPaymentAmount('');
      await refreshSelected(selectedInvoice.id);
      setNotice('Invoice payment recorded.');
    } catch (paymentError) {
      setError(invoiceError(paymentError));
    } finally {
      setSaving(false);
    }
  };

  const recordReturn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedInvoice || !returnItemId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await invoicesApi.recordReturn(selectedInvoice.id, {
        autoAllocateToInvoice: autoAllocateReturn,
        items: [{ invoiceItemId: returnItemId, quantity: Number(returnQuantity) }],
      });
      setReturnQuantity('');
      await refreshSelected(selectedInvoice.id);
      setNotice('Invoice return recorded.');
    } catch (returnError) {
      setError(invoiceError(returnError));
    } finally {
      setSaving(false);
    }
  };

  const voidInvoice = async () => {
    if (!selectedInvoice || !window.confirm(`Void invoice ${selectedInvoice.invoiceNumber}?`)) return;
    setSaving(true);
    setError(null);
    try {
      await invoicesApi.voidInvoice(selectedInvoice.id, { reason: 'Voided from invoice workbench.' });
      await refreshSelected(selectedInvoice.id);
      setNotice(`Invoice ${selectedInvoice.invoiceNumber} voided.`);
    } catch (voidError) {
      setError(invoiceError(voidError));
    } finally {
      setSaving(false);
    }
  };

  const updateDraft = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedInvoice) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await invoicesApi.updateDraft(selectedInvoice.id, { discountAmount, dueDate: dueDate || null });
      setSelectedInvoice(updated);
      setInvoices((current) => current.map((invoice) => invoice.id === updated.id ? updated : invoice));
      setNotice('Draft invoice updated.');
    } catch (updateError) {
      setError(invoiceError(updateError));
    } finally {
      setSaving(false);
    }
  };

  const deleteDraft = async () => {
    if (!selectedInvoice || !window.confirm(`Delete draft invoice ${selectedInvoice.invoiceNumber}?`)) return;
    setSaving(true);
    setError(null);
    try {
      await invoicesApi.deleteDraft(selectedInvoice.id);
      setInvoices((current) => current.filter((invoice) => invoice.id !== selectedInvoice.id));
      setSelectedInvoice(null);
      setNotice('Draft invoice deleted.');
    } catch (deleteError) {
      setError(invoiceError(deleteError));
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkbenchLayout
      entryStrip={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search invoice number, account, or status..." aria-label="Search invoices" />
          <Button type="button" onClick={() => setShowForm((open) => !open)}>{showForm ? 'Close issue form' : '+ Issue Invoice'}</Button>
        </div>
      }
      mainGrid={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {showForm && (
            <form onSubmit={createInvoice} className="space-y-3 rounded-lg border border-stone-200 bg-white p-4">
              <div className="flex flex-wrap gap-2"><button type="button" aria-pressed={mode === 'from-order'} onClick={() => setMode('from-order')} className={`rounded-md border px-3 py-1.5 text-xs ${mode === 'from-order' ? 'bg-[#113829] text-white' : 'bg-white text-stone-700'}`}>From order</button><button type="button" aria-pressed={mode === 'direct'} onClick={() => setMode('direct')} className={`rounded-md border px-3 py-1.5 text-xs ${mode === 'direct' ? 'bg-[#113829] text-white' : 'bg-white text-stone-700'}`}>Direct invoice</button></div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {mode === 'from-order' ? <label className="text-xs font-medium">Validated/committed order<select required value={orderId} onChange={(event) => setOrderId(event.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select order</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.orderCode} · {accounts.find((account) => account.id === order.accountId)?.name ?? order.accountId}</option>)}</select></label> : <>
                  <label className="text-xs font-medium">Invoice type<select value={invoiceType} onChange={(event) => { setInvoiceType(event.target.value as InvoiceType); setAccountId(''); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">{Object.values(InvoiceType).map((type) => <option key={type} value={type}>{type}</option>)}</select></label>
                  <label className="text-xs font-medium">Account<select required value={accountId} onChange={(event) => setAccountId(event.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select account</option>{accountOptions.map((account) => <option key={account.id} value={account.id}>{account.accountCode} · {account.name}</option>)}</select></label>
                  <label className="text-xs font-medium">Warehouse<select required value={warehouseId} onChange={(event) => { setWarehouseId(event.target.value); setBatchId(''); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select warehouse</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-xs font-medium">Product<select required value={productId} onChange={(event) => { const product = products.find((item) => item.id === event.target.value); setProductId(event.target.value); setUnitPrice(product?.defaultSalesPrice ?? 0); setBatchId(''); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select product</option>{products.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.productCode} · {item.name}</option>)}</select></label>
                  <label className="text-xs font-medium">Stock batch<select required value={batchId} onChange={(event) => setBatchId(event.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.filter((batch) => batch.quantityAvailable > 0).map((batch) => <option key={batch.id} value={batch.id}>{batch.batchCode} · {batch.quantityAvailable} available</option>)}</select></label>
                  <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={quantity} onChange={(event) => setQuantity(Number(event.target.value))} />
                  <Input label="Unit price" type="number" min="0" step="0.01" required value={unitPrice} onChange={(event) => setUnitPrice(Number(event.target.value))} />
                </>}
                <Input label="Invoice number (optional for order)" required={mode === 'direct'} value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} />
                <Input label="Discount" type="number" min="0" step="0.01" value={discountAmount} onChange={(event) => setDiscountAmount(Number(event.target.value))} />
                <Input label="Initial payment" type="number" min="0" step="0.01" value={initialPaymentAmount} onChange={(event) => setInitialPaymentAmount(Number(event.target.value))} />
                <Input label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
              </div>
              <div className="flex justify-end"><Button type="submit" isLoading={saving}>Issue invoice</Button></div>
            </form>
          )}
          {loading ? <p role="status" className="py-8 text-center text-sm text-stone-600">Loading invoices…</p> : (
            <DataTableShell columns={[{ key: 'invoiceNumber', header: 'Invoice #', mono: true }, { key: 'series', header: 'Series', mono: true }, { key: 'invoiceType', header: 'Type' }, { key: 'account', header: 'Account' }, { key: 'grandTotal', header: 'Total', align: 'right', mono: true }, { key: 'balanceDue', header: 'Due', align: 'right', mono: true }, { key: 'status', header: 'Status' }]} emptyMessage="No invoices match the search.">
              {filteredInvoices.map((invoice) => <tr key={invoice.id} className={selectedInvoice?.id === invoice.id ? 'bg-emerald-50' : undefined}><td className="px-3 py-2"><button type="button" className="font-mono font-semibold text-emerald-900 underline" onClick={() => void selectInvoice(invoice)}>{invoice.invoiceNumber}</button></td><td className="px-3 py-2 font-mono">{invoice.voucherSeries}</td><td className="px-3 py-2">{invoice.invoiceType}</td><td className="px-3 py-2">{accounts.find((account) => account.id === invoice.accountId)?.name ?? invoice.accountId}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(invoice.grandTotal)}</td><td className="px-3 py-2 text-right tabular-nums">{formatCurrency(invoice.balanceDue)}</td><td className="px-3 py-2"><StatusPill label={invoice.invoiceStatus} /></td></tr>)}
            </DataTableShell>
          )}
        </div>
      }
      summaryPanel={
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-borderSubtle pb-3"><h2 className="text-sm font-bold text-ink-primary">Invoice details</h2><StatusPill label={selectedInvoice?.invoiceStatus ?? 'Select invoice'} /></div>
          {selectedInvoice ? <>
            <p className="font-mono text-xs font-semibold">{selectedInvoice.voucherSeries} · {selectedInvoice.invoiceNumber}</p>
            <p className="text-xs text-ink-muted">{accounts.find((account) => account.id === selectedInvoice.accountId)?.name ?? selectedInvoice.accountId}</p>
            <div className="space-y-1.5 text-xs"><div className="flex justify-between"><span>Total</span><strong>{formatCurrency(selectedInvoice.grandTotal)}</strong></div><div className="flex justify-between"><span>Paid</span><span>{formatCurrency(selectedInvoice.amountPaid)}</span></div><div className="flex justify-between"><span>Balance due</span><strong>{formatCurrency(selectedInvoice.balanceDue)}</strong></div><div className="flex justify-between"><span>Due date</span><span>{selectedInvoice.dueDate || '—'}</span></div></div>
            <div className="border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Invoice lines</h3><ul className="mt-2 space-y-1 text-[10px]">{selectedInvoice.items.map((item) => <li key={item.id} className="flex justify-between gap-2"><span>{products.find((product) => product.id === item.productId)?.name ?? item.productId} × {item.quantity}</span><span>{formatCurrency(item.lineTotal)}</span></li>)}</ul></div>
            {selectedInvoice.balanceDue > 0 && !selectedInvoiceIsVoided && <form onSubmit={recordPayment} className="space-y-2 border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Record payment</h3><Input label="Payment amount" type="number" min="0.01" max={selectedInvoice.balanceDue} step="0.01" required value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} /><Button type="submit" size="sm" isLoading={saving}>Record payment</Button></form>}
            {selectedInvoice.items.length > 0 && !selectedInvoiceIsVoided && <form onSubmit={recordReturn} className="space-y-2 border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Record return</h3><label className="block text-xs font-medium">Invoice line<select required value={returnItemId} onChange={(event) => setReturnItemId(event.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm">{selectedInvoice.items.map((item) => <option key={item.id} value={item.id}>{products.find((product) => product.id === item.productId)?.name ?? item.productId} · qty {item.quantity}</option>)}</select></label><Input label="Return quantity" type="number" min="0.0001" step="0.0001" required value={returnQuantity} onChange={(event) => setReturnQuantity(event.target.value)} /><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={autoAllocateReturn} onChange={(event) => setAutoAllocateReturn(event.target.checked)} />Apply refund to invoice balance</label><Button type="submit" size="sm" isLoading={saving}>Record return</Button></form>}
            {selectedInvoiceIsDraft && <form onSubmit={updateDraft} className="space-y-2 border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Update draft</h3><Input label="Discount" type="number" min="0" step="0.01" value={discountAmount} onChange={(event) => setDiscountAmount(Number(event.target.value))} /><Input label="Due date" type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} /><div className="flex gap-2"><Button type="submit" size="sm" isLoading={saving}>Save draft</Button><Button type="button" size="sm" variant="outline" onClick={() => void deleteDraft()}>Delete draft</Button></div></form>}
            {!selectedInvoiceIsVoided && !selectedInvoiceIsDraft && <Button type="button" variant="outline" size="sm" disabled={saving} onClick={() => void voidInvoice()}>Void invoice</Button>}
          </> : <p className="text-xs text-ink-muted">Select an invoice to record payments, returns, or lifecycle changes.</p>}
        </div>
      }
    />
  );
};
