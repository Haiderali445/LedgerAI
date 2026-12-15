import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Printer, Trash2 } from 'lucide-react';
import { WorkbenchLayout } from '@/app/layouts/WorkbenchLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { StatusPill } from '@/components/feedback/StatusPill';
import { LoadingState } from '@/components/feedback/LoadingState';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { auditApi } from '@/core/api/endpoints/auditApi';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import {
  ACCOUNTING_TREATMENTS_ORDERED,
  ACCOUNT_TYPES_ORDERED,
  AccountType,
  AccountingTreatment,
  CHARGE_DIRECTIONS_ORDERED,
  ChargeDirection,
  INVOICE_TYPES_ORDERED,
  InvoiceType,
  ORDER_STATUSES_ORDERED,
  STOCK_MOVEMENT_TYPES_ORDERED,
  StockMovementType,
  normalizeEnumValue,
} from '@/types/enums';
import type {
  AccountDto,
  AuditLogDto,
  CreateInvoiceChargeDto,
  CreateInvoiceItemDto,
  InvoiceDto,
  LedgerEntryDto,
  OrderDto,
  ProductDto,
  StockBatchDto,
  StockMovementDto,
  UnitOfMeasureDto,
  WarehouseDto,
} from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';
import { enumToNumber } from '@/lib/enumSerialization';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';
import { InvoicePrintPreviewModal } from './InvoicePrintPreviewModal';

type CreateMode = 'from-order' | 'direct';

interface DraftInvoiceCharge {
  id: string;
  chargeType: string;
  chargeDirection: ChargeDirection;
  accountingTreatment: AccountingTreatment;
  amount: number;
  notes: string;
}

const INVOICE_CHARGE_PRESETS: ReadonlyArray<{
  label: string;
  chargeType: string;
  chargeDirection: ChargeDirection;
  accountingTreatment: AccountingTreatment;
}> = [
  { label: '+ Freight/Bilty', chargeType: 'FREIGHT_BILTY', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.FulfillmentExpense },
  { label: '+ Mazdoori', chargeType: 'LABOR_MAZDOORI', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.FulfillmentExpense },
  { label: '+ Delivery', chargeType: 'DELIVERY_OUTBOUND', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.FulfillmentExpense },
  { label: '+ WHT 236G', chargeType: 'WHT_236G', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.TaxPassThrough },
  { label: '+ WHT 236H', chargeType: 'WHT_236H', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.TaxPassThrough },
  { label: '+ Kanta', chargeType: 'WEIGHING_KANTA', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.FulfillmentExpense },
  { label: '- Kasar', chargeType: 'KASAR_WAIVER', chargeDirection: ChargeDirection.DeductFromBill, accountingTreatment: AccountingTreatment.DiscountWaiver },
  { label: '+ Other', chargeType: 'OTHER', chargeDirection: ChargeDirection.AddToBill, accountingTreatment: AccountingTreatment.FulfillmentExpense },
];

const invoiceError = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The invoice request failed. Please try again.';

const suggestInvoiceNumber = (type: InvoiceType, source: InvoiceDto[]) => {
  const series = type === InvoiceType.Purchase ? '00' : '01';
  const count =
    source.filter((invoice) => normalizeEnumValue(invoice.invoiceType, INVOICE_TYPES_ORDERED) === type).length + 1;
  return `${series}-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(count).padStart(4, '0')}`;
};

export const InvoicesWorkbenchPage: React.FC = () => {
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);
  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [units, setUnits] = useState<UnitOfMeasureDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [batches, setBatches] = useState<StockBatchDto[]>([]);
  const [cartItems, setCartItems] = useState<CreateInvoiceItemDto[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDto | null>(null);
  const [auditHistory, setAuditHistory] = useState<AuditLogDto[]>([]);
  const [invoiceLedgerEntries, setInvoiceLedgerEntries] = useState<LedgerEntryDto[]>([]);
  const [invoiceMovements, setInvoiceMovements] = useState<StockMovementDto[]>([]);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [sideTab, setSideTab] = useState<'details' | 'preview'>('details');
  const [sidePreviewFormat, setSidePreviewFormat] = useState<'thermal' | 'a4'>('thermal');
  const [mode, setMode] = useState<CreateMode>('from-order');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(InvoiceType.Sale);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [orderId, setOrderId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [lineUnitId, setLineUnitId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unitPrice, setUnitPrice] = useState(0);
  const [lineDiscountAmount, setLineDiscountAmount] = useState(0);
  const [lineTaxRate, setLineTaxRate] = useState(0);
  const [purchaseBatchCode, setPurchaseBatchCode] = useState('');
  const [manufacturedAt, setManufacturedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [initialPaymentAmount, setInitialPaymentAmount] = useState(0);
  const [dueDate, setDueDate] = useState('');
  const [transporterAccountId, setTransporterAccountId] = useState('');
  const [biltyNumber, setBiltyNumber] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [charges, setCharges] = useState<DraftInvoiceCharge[]>([]);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [returnQuantity, setReturnQuantity] = useState('');
  const [returnItemId, setReturnItemId] = useState('');
  const selectionVersion = useRef(0);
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
      const [nextInvoices, nextAccounts, nextOrders, nextProducts, nextWarehouses, nextUnits] = await Promise.all([
        invoicesApi.list(),
        accountsApi.list(),
        ordersApi.list(),
        catalogApi.listProducts(),
        inventoryApi.listWarehouses(),
        catalogApi.listUoms(),
      ]);
      setInvoices(nextInvoices);
      setAccounts(nextAccounts);
      setOrders(nextOrders);
      setProducts(nextProducts);
      setWarehouses(nextWarehouses);
      setUnits(nextUnits);
      const eligibleOrders = nextOrders.filter((order) => normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) === 'Validated');
      setOrderId((current) => eligibleOrders.some((order) => order.id === current) ? current : eligibleOrders[0]?.id || '');
      const wantedAccountType = invoiceType === InvoiceType.Sale ? AccountType.Customer : AccountType.Supplier;
      const eligibleAccounts = nextAccounts.filter((account) => normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === wantedAccountType);
      setAccountId((current) => eligibleAccounts.some((account) => account.id === current) ? current : eligibleAccounts[0]?.id || '');
      setProductId((current) => current || nextProducts[0]?.id || '');
      setLineUnitId((current) => current || nextProducts[0]?.baseUnitId || '');
      setWarehouseId((current) => current || nextWarehouses[0]?.id || '');
      setInvoiceNumber((current) => current || suggestInvoiceNumber(invoiceType, nextInvoices));
    } catch (loadError) {
      setError(invoiceError(loadError));
    } finally {
      setLoading(false);
    }
  }, [invoiceType]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!productId || !warehouseId) {
      setBatches([]);
      return;
    }
    let cancelled = false;
    inventoryApi
      .listBatches(productId, warehouseId)
      .then((result) => {
        if (!cancelled) {
          setBatches(result);
          setBatchId((current) => current || result[0]?.id || '');
        }
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(invoiceError(loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [productId, warehouseId]);

  const filteredInvoices = useMemo(
    () =>
      invoices.filter((invoice) =>
        `${invoice.invoiceNumber} ${invoice.voucherSeries} ${invoice.invoiceStatus} ${accounts.find((account) => account.id === invoice.accountId)?.name ?? ''}`
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
    [invoices, accounts, query],
  );

  const accountOptions = accounts.filter(
    (account) =>
      normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) ===
      (invoiceType === InvoiceType.Sale ? AccountType.Customer : AccountType.Supplier),
  );
  const transporterOptions = useMemo(
    () =>
      accounts.filter(
        (account) => normalizeEnumValue(account.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Transporter,
      ),
    [accounts],
  );

  const selectedStatus = selectedInvoice?.invoiceStatus.toLowerCase().replace(/[^a-z]/g, '') ?? '';
  const selectedInvoiceIsDraft = selectedStatus === 'draft';
  const selectedInvoiceIsVoided = selectedStatus === 'void' || selectedStatus === 'voided';
  const selectedInvoiceIsIssued = ['issued', 'partiallypaid', 'paid'].includes(selectedStatus);

  const selectedBatch = batches.find((batch) => batch.id === batchId);
  const cartTotal = cartItems.reduce((sum, item) => {
    const net = Math.max(0, item.quantity * item.unitPrice - item.discountAmount);
    return sum + net + net * (item.taxRate / 100);
  }, 0);
  const selectedSourceOrder = useMemo(
    () => orders.find((o) => o.id === orderId) ?? null,
    [orders, orderId],
  );
  const chargesNetDelta = useMemo(
    () =>
      charges.reduce((sum, ch) => {
        const amt = Math.max(0, Number(ch.amount) || 0);
        if (ch.chargeDirection === ChargeDirection.AddToBill) return sum + amt;
        if (ch.chargeDirection === ChargeDirection.DeductFromBill) return sum - amt;
        return sum;
      }, 0),
    [charges],
  );
  const previewSubtotal = mode === 'from-order' ? (selectedSourceOrder?.totalAmount ?? 0) : cartTotal;
  const previewNetTotal = Math.max(0, previewSubtotal - Math.max(0, discountAmount) + chargesNetDelta);
  const previewBalanceDue = Math.max(0, previewNetTotal - Math.max(0, initialPaymentAmount));

  const invoiceKpis = useMemo(() => {
    let saleCount = 0;
    let purchaseCount = 0;
    let billedTotal = 0;
    let totalDue = 0;
    for (const inv of invoices) {
      const t = normalizeEnumValue(inv.invoiceType, INVOICE_TYPES_ORDERED);
      if (t === InvoiceType.Purchase) purchaseCount += 1;
      else saleCount += 1;
      billedTotal += inv.grandTotal;
      totalDue += inv.balanceDue;
    }
    return { total: invoices.length, saleCount, purchaseCount, billedTotal, totalDue };
  }, [invoices]);

  const addInvoiceChargePreset = (preset: (typeof INVOICE_CHARGE_PRESETS)[number]) => {
    setCharges((curr) => [
      ...curr,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        chargeType: preset.chargeType,
        chargeDirection: preset.chargeDirection,
        accountingTreatment: preset.accountingTreatment,
        amount: 0,
        notes: '',
      },
    ]);
  };

  const updateInvoiceCharge = (id: string, patch: Partial<DraftInvoiceCharge>) => {
    setCharges((curr) => curr.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeInvoiceCharge = (id: string) => {
    setCharges((curr) => curr.filter((c) => c.id !== id));
  };

  const addDirectLine = () => {
    const product = products.find((item) => item.id === productId);
    if (!product || !warehouseId || quantity <= 0 || unitPrice < 0) {
      setError('Choose an active product and warehouse and enter a valid quantity and price.');
      return;
    }
    if (invoiceType === InvoiceType.Sale && (!selectedBatch || quantity > selectedBatch.quantityAvailable)) {
      setError('The selected batch does not have enough available stock.');
      return;
    }
    const batchSuggestion = nextCodeSuggestion(
      batches.map((batch) => batch.batchCode),
      'BATCH',
    );
    setCartItems((current) => [
      ...current,
      {
        productId,
        warehouseId,
        batchId: invoiceType === InvoiceType.Sale ? batchId : null,
        batchCode: invoiceType === InvoiceType.Purchase ? purchaseBatchCode.trim() || batchSuggestion : null,
        manufacturedAt: manufacturedAt || null,
        expiresAt: expiresAt || null,
        unitId: lineUnitId || product.baseUnitId,
        quantity,
        unitPrice,
        discountAmount: Math.max(0, lineDiscountAmount),
        taxRate: Math.max(0, lineTaxRate),
      },
    ]);
    setLineDiscountAmount(0);
    setLineTaxRate(0);
    setError(null);
  };

  const beginCreateInvoice = () => {
    setMode('from-order');
    setInvoiceType(InvoiceType.Sale);
    setInvoiceNumber(suggestInvoiceNumber(InvoiceType.Sale, invoices));
    setDiscountAmount(0);
    setInitialPaymentAmount(0);
    setDueDate('');
    setTransporterAccountId('');
    setBiltyNumber('');
    setInvoiceNotes('');
    setCharges([]);
    setCartItems([]);
    setError(null);
    setShowForm(true);
  };

  const getReturnableQuantity = (invoiceItemId: string) => {
    if (!selectedInvoice) return 0;
    const invoiceItem = selectedInvoice.items.find((item) => item.id === invoiceItemId);
    if (!invoiceItem) return 0;
    const product = products.find((item) => item.id === invoiceItem.productId);
    const conversionFactor = product && invoiceItem.unitId !== product.baseUnitId ? product.packSize : 1;
    const batchItems = selectedInvoice.items.filter((item) => item.batchId === invoiceItem.batchId);
    const invoicedBaseQuantity = batchItems.reduce((total, item) => {
      const lineProduct = products.find((productItem) => productItem.id === item.productId);
      const factor = lineProduct && item.unitId !== lineProduct.baseUnitId ? lineProduct.packSize : 1;
      return total + item.quantity * factor;
    }, 0);
    const returnedBaseQuantity = invoiceMovements
      .filter((movement) => {
        const type = normalizeEnumValue(movement.movementType, STOCK_MOVEMENT_TYPES_ORDERED);
        return (
          movement.batchId === invoiceItem.batchId &&
          (type === StockMovementType.SalesReturn || type === StockMovementType.PurchaseReturn)
        );
      })
      .reduce((total, movement) => total + Math.abs(movement.quantityDelta), 0);
    return Math.max(0, Math.min(invoiceItem.quantity, (invoicedBaseQuantity - returnedBaseQuantity) / conversionFactor));
  };

  const selectInvoice = async (invoice: InvoiceDto) => {
    const version = ++selectionVersion.current;
    setSelectedInvoice(invoice);
    setAuditHistory([]);
    setInvoiceLedgerEntries([]);
    setInvoiceMovements([]);
    setError(null);
    try {
      const [detail, audit, ledger, movements] = await Promise.all([
        invoicesApi.getById(invoice.id),
        auditApi.list({ search: invoice.id, limit: 200 }),
        accountsApi.getLedger(invoice.accountId),
        inventoryApi.listMovements(),
      ]);
      if (version !== selectionVersion.current) return;
      setSelectedInvoice(detail);
      setReturnItemId(detail.items[0]?.id ?? '');
      setDiscountAmount(detail.discountAmount);
      setDueDate(detail.dueDate?.slice(0, 10) ?? '');
      setAuditHistory(audit.filter((entry) => entry.entityId === invoice.id));
      setInvoiceLedgerEntries(ledger.filter((entry) => entry.invoiceId === invoice.id));
      setInvoiceMovements(movements.filter((item) => item.referenceId === invoice.id));
    } catch (loadError) {
      if (version === selectionVersion.current) setError(invoiceError(loadError));
    }
  };

  const refreshSelected = async (id: string) => {
    const selected = selectedInvoice;
    if (!selected || selected.id !== id) return;
    const version = ++selectionVersion.current;
    const [detail, list, audit, ledger, movements] = await Promise.all([
      invoicesApi.getById(id),
      invoicesApi.list(),
      auditApi.list({ search: id, limit: 200 }),
      accountsApi.getLedger(selected.accountId),
      inventoryApi.listMovements(),
    ]);
    if (version !== selectionVersion.current) return;
    setSelectedInvoice(detail);
    setInvoices(list);
    setReturnItemId(detail.items[0]?.id ?? '');
    setDiscountAmount(detail.discountAmount);
    setDueDate(detail.dueDate?.slice(0, 10) ?? '');
    setAuditHistory(audit.filter((entry) => entry.entityId === id));
    setInvoiceLedgerEntries(ledger.filter((entry) => entry.invoiceId === id));
    setInvoiceMovements(movements.filter((item) => item.referenceId === id));
  };

  const createInvoice = async (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'direct' && !cartItems.length) {
      setError('Add at least one product to the invoice before issuing it.');
      return;
    }
    if (mode === 'direct' && discountAmount > cartTotal) {
      setError('Invoice discount cannot exceed the current cart subtotal.');
      return;
    }
    if (mode === 'direct' && (initialPaymentAmount < 0 || initialPaymentAmount > cartTotal - discountAmount)) {
      setError('Initial payment cannot exceed the invoice total.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const apiCharges: CreateInvoiceChargeDto[] = charges
        .filter((ch) => ch.chargeType.trim() && Number(ch.amount) > 0)
        .map((ch) => ({
          chargeType: ch.chargeType.trim(),
          chargeDirection: enumToNumber(ch.chargeDirection, CHARGE_DIRECTIONS_ORDERED),
          accountingTreatment: enumToNumber(ch.accountingTreatment, ACCOUNTING_TREATMENTS_ORDERED),
          amount: Number(ch.amount),
          notes: ch.notes.trim() || null,
        }));
      let createdInvoice: InvoiceDto;
      if (mode === 'from-order') {
        const result = await invoicesApi.issueFromOrder(orderId, {
          invoiceNumber: invoiceNumber.trim() || null,
          transporterAccountId: transporterAccountId || null,
          biltyNumber: biltyNumber.trim() || null,
          discountAmount,
          paymentAmount: initialPaymentAmount,
          dueDate: dueDate || null,
          idempotencyKey: crypto.randomUUID(),
          notes: invoiceNotes.trim() || null,
          charges: apiCharges,
        });
        createdInvoice = result.invoice;
        setSelectedInvoice(result.invoice);
        setNotice(`Invoice ${result.invoice.invoiceNumber} issued from the order.`);
        toast.success(`Invoice ${result.invoice.invoiceNumber} issued.`);
      } else {
        const result = await invoicesApi.create({
          invoiceType: enumToNumber(invoiceType, INVOICE_TYPES_ORDERED),
          invoiceNumber: invoiceNumber.trim(),
          accountId,
          warehouseId,
          transporterAccountId: transporterAccountId || null,
          biltyNumber: biltyNumber.trim() || null,
          discountAmount,
          initialPaymentAmount,
          dueDate: dueDate || null,
          idempotencyKey: crypto.randomUUID(),
          notes: invoiceNotes.trim() || null,
          items: cartItems,
          charges: apiCharges,
        });
        createdInvoice = result.invoice;
        setSelectedInvoice(result.invoice);
        setNotice(`Invoice ${result.invoice.invoiceNumber} created.`);
        toast.success(`Invoice ${result.invoice.invoiceNumber} created.`);
      }
      setShowForm(false);
      setCartItems([]);
      setDiscountAmount(0);
      setInitialPaymentAmount(0);
      setDueDate('');
      setTransporterAccountId('');
      setBiltyNumber('');
      setInvoiceNotes('');
      setCharges([]);
      setInvoiceNumber(suggestInvoiceNumber(
        normalizeEnumValue(createdInvoice.invoiceType, INVOICE_TYPES_ORDERED) ?? invoiceType,
        [...invoices, createdInvoice],
      ));
      await loadData();
      await selectInvoice(createdInvoice);
    } catch (createError) {
      const msg = invoiceError(createError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const recordPayment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedInvoice) return;
    const payment = Number(paymentAmount);
    if (!selectedInvoiceIsIssued || payment <= 0 || payment > selectedInvoice.balanceDue) {
      setError('Payments are allowed only on issued invoices and cannot exceed the balance due.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await invoicesApi.recordPayment(selectedInvoice.id, { amount: payment });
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
    const maxReturn = getReturnableQuantity(returnItemId);
    if (!selectedInvoiceIsIssued || Number(returnQuantity) <= 0 || Number(returnQuantity) > maxReturn) {
      setError(`Return quantity must be greater than zero and no more than ${maxReturn}.`);
      return;
    }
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
    if (!selectedInvoice || !selectedInvoiceIsIssued || !window.confirm(`Void invoice ${selectedInvoice.invoiceNumber}?`)) {
      return;
    }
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
    if (discountAmount < 0 || discountAmount > selectedInvoice.subtotalAmount) {
      setError('Draft discount cannot exceed the invoice subtotal.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await invoicesApi.updateDraft(selectedInvoice.id, {
        discountAmount,
        dueDate: dueDate || null,
      });
      setSelectedInvoice(updated);
      setInvoices((current) => current.map((invoice) => (invoice.id === updated.id ? updated : invoice)));
      await refreshSelected(updated.id);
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
    <>
      <WorkbenchLayout
        entryStrip={
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Total Invoices</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{invoiceKpis.total}</p>
              </div>
              <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">01 Sale / 00 Purchase</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">
                  {invoiceKpis.saleCount} / {invoiceKpis.purchaseCount}
                </p>
              </div>
              <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Billed Total</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{formatCurrency(invoiceKpis.billedTotal)}</p>
              </div>
              <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
                <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Balance Due</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-brass">{formatCurrency(invoiceKpis.totalDue)}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search invoice number, account, or status..."
                aria-label="Search invoices"
              />
              <Button type="button" onClick={beginCreateInvoice}>
                + Issue Invoice
              </Button>
            </div>
          </div>
        }
        mainGrid={
          <div className="space-y-4">
            {error && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"
              >
                <span>{error}</span>
                <Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>
                  Retry
                </Button>
              </div>
            )}
            {notice && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
              >
                {notice}
              </p>
            )}

            <Modal isOpen={showForm} onClose={() => setShowForm(false)} title="Create invoice" maxWidth="4xl">
              <form onSubmit={createInvoice} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-7 space-y-3">
                  <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={mode === 'from-order' ? 'primary' : 'outline'}
                    aria-pressed={mode === 'from-order'}
                    onClick={() => {
                      setMode('from-order');
                      setInvoiceType(InvoiceType.Sale);
                      setInvoiceNumber(suggestInvoiceNumber(InvoiceType.Sale, invoices));
                    }}
                  >
                    From order
                  </Button>
                  <Button
                    type="button"
                    variant={mode === 'direct' ? 'primary' : 'outline'}
                    aria-pressed={mode === 'direct'}
                    onClick={() => {
                      setMode('direct');
                      setInvoiceNumber(suggestInvoiceNumber(invoiceType, invoices));
                    }}
                  >
                    Direct invoice
                  </Button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {mode === 'from-order' ? (
                    <label className="text-xs font-medium">
                      Validated order
                      <select
                        required
                        value={orderId}
                        onChange={(event) => setOrderId(event.target.value)}
                        className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select order</option>
                        {orders
                          .filter((order) => normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) === 'Validated')
                          .map((order) => (
                            <option key={order.id} value={order.id}>
                              {order.orderCode} ·{' '}
                              {accounts.find((account) => account.id === order.accountId)?.name ?? 'Unknown customer'}
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : (
                    <>
                      <label className="text-xs font-medium">
                        Invoice type
                        <select
                          value={invoiceType}
                          onChange={(event) => {
                            const type = event.target.value as InvoiceType;
                            setInvoiceType(type);
                            setAccountId('');
                            setInvoiceNumber(suggestInvoiceNumber(type, invoices));
                            setCartItems([]);
                          }}
                          className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value={InvoiceType.Purchase}>00 · Purchase</option>
                          <option value={InvoiceType.Sale}>01 · Sale</option>
                        </select>
                      </label>

                      <label className="text-xs font-medium">
                        Account
                        <select
                          required
                          value={accountId}
                          onChange={(event) => setAccountId(event.target.value)}
                          className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Select account</option>
                          {accountOptions.map((account) => (
                            <option key={account.id} value={account.id}>
                              {account.accountCode} · {account.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-medium">
                        Warehouse
                        <select
                          required
                          value={warehouseId}
                          onChange={(event) => {
                            setWarehouseId(event.target.value);
                            setBatchId('');
                          }}
                          className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Select warehouse</option>
                          {warehouses.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-xs font-medium">
                        Product
                        <select
                          required
                          value={productId}
                          onChange={(event) => {
                            const product = products.find((item) => item.id === event.target.value);
                            setProductId(event.target.value);
                            setLineUnitId(product?.baseUnitId ?? '');
                            setUnitPrice(
                              invoiceType === InvoiceType.Purchase
                                ? (product?.defaultPurchasePrice ?? 0)
                                : (product?.defaultSalesPrice ?? 0),
                            );
                            setBatchId('');
                          }}
                          className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="">Select product</option>
                          {products
                            .filter((item) => item.isActive)
                            .map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.productCode} · {item.name}
                              </option>
                            ))}
                        </select>
                      </label>

                      {invoiceType === InvoiceType.Sale ? (
                        <label className="text-xs font-medium">
                          Stock batch
                          <select
                            required
                            value={batchId}
                            onChange={(event) => setBatchId(event.target.value)}
                            className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="">Select batch</option>
                            {batches
                              .filter((batch) => batch.quantityAvailable > 0)
                              .map((batch) => (
                                <option key={batch.id} value={batch.id}>
                                  {batch.batchCode} · {batch.quantityAvailable} available
                                </option>
                              ))}
                          </select>
                        </label>
                      ) : (
                        <>
                          <Input
                            label="New batch code"
                            value={purchaseBatchCode}
                            placeholder={nextCodeSuggestion(
                              batches.map((batch) => batch.batchCode),
                              'BATCH',
                            )}
                            onChange={(event) => setPurchaseBatchCode(event.target.value)}
                          />
                          <Input
                            label="Manufactured at"
                            type="date"
                            value={manufacturedAt}
                            onChange={(event) => setManufacturedAt(event.target.value)}
                          />
                          <Input
                            label="Expires at"
                            type="date"
                            value={expiresAt}
                            onChange={(event) => setExpiresAt(event.target.value)}
                          />
                        </>
                      )}

                      <Input
                        label="Quantity"
                        type="number"
                        min="0.0001"
                        max={invoiceType === InvoiceType.Sale ? selectedBatch?.quantityAvailable : undefined}
                        step="0.0001"
                        required
                        value={quantity}
                        onChange={(event) => setQuantity(Number(event.target.value))}
                      />
                      <Input
                        label="Unit price"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={unitPrice}
                        onChange={(event) => setUnitPrice(Number(event.target.value))}
                      />
                      <label className="text-xs font-medium">
                        Unit
                        <select
                          value={lineUnitId}
                          onChange={(e) => setLineUnitId(e.target.value)}
                          className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          {units
                            .filter((u) => {
                              const p = products.find((item) => item.id === productId);
                              if (!p) return true;
                              return u.id === p.baseUnitId || u.id === p.secondaryUnitId;
                            })
                            .map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.unitCode} · {u.name}
                              </option>
                            ))}
                        </select>
                      </label>
                      <Input
                        label="Line discount"
                        type="number"
                        min="0"
                        step="0.01"
                        value={lineDiscountAmount}
                        onChange={(e) => setLineDiscountAmount(Math.max(0, Number(e.target.value)))}
                      />
                      <Input
                        label="Line tax %"
                        type="number"
                        min="0"
                        step="0.01"
                        value={lineTaxRate}
                        onChange={(e) => setLineTaxRate(Math.max(0, Number(e.target.value)))}
                      />
                    </>
                  )}

                  <Input
                    label="Invoice number (suggested; editable)"
                    value={invoiceNumber}
                    onChange={(event) => setInvoiceNumber(event.target.value)}
                  />
                  <Input
                    label="Discount"
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(event) => setDiscountAmount(Number(event.target.value))}
                  />
                  <Input
                    label={mode === 'from-order' || invoiceType === InvoiceType.Sale ? 'Initial payment (Payment In)' : 'Initial payment (Payment Out)'}
                    type="number"
                    min="0"
                    step="0.01"
                    value={initialPaymentAmount}
                    onChange={(event) => setInitialPaymentAmount(Number(event.target.value))}
                  />
                  <Input
                    label="Due date"
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                  <label className="text-xs font-medium">
                    Transporter
                    <select
                      value={transporterAccountId}
                      onChange={(event) => setTransporterAccountId(event.target.value)}
                      className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">None / Self</option>
                      {transporterOptions.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.accountCode} · {tr.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <Input
                    label="Bilty / Dispatch #"
                    value={biltyNumber}
                    onChange={(event) => setBiltyNumber(event.target.value)}
                    placeholder="Optional bilty #"
                  />
                  <Input
                    label="Invoice notes"
                    value={invoiceNotes}
                    onChange={(event) => setInvoiceNotes(event.target.value)}
                    placeholder="Optional remarks"
                  />
                </div>

                {/* Extra Charges Builder */}
                <div className="space-y-2 rounded-md border border-borderSubtle bg-elevated p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink-primary">Logistics & Extra Charges</span>
                    <div className="flex flex-wrap gap-1">
                      {INVOICE_CHARGE_PRESETS.map((preset) => (
                        <button
                          key={preset.chargeType}
                          type="button"
                          onClick={() => addInvoiceChargePreset(preset)}
                          className="rounded border border-borderStrong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink-primary hover:border-pine"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {charges.length > 0 && (
                    <div className="space-y-1.5">
                      {charges.map((ch) => (
                        <div key={ch.id} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                          <input
                            type="text"
                            value={ch.chargeType}
                            onChange={(e) => updateInvoiceCharge(ch.id, { chargeType: e.target.value })}
                            aria-label="Charge code"
                            className="col-span-4 rounded border border-borderStrong bg-surface px-2 py-1"
                          />
                          <select
                            value={ch.chargeDirection}
                            onChange={(e) => updateInvoiceCharge(ch.id, { chargeDirection: e.target.value as ChargeDirection })}
                            aria-label="Charge direction"
                            className="col-span-4 rounded border border-borderStrong bg-surface px-1.5 py-1"
                          >
                            <option value={ChargeDirection.AddToBill}>+ Add</option>
                            <option value={ChargeDirection.DeductFromBill}>- Deduct</option>
                            <option value={ChargeDirection.MemoOnly}>Memo</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={ch.amount}
                            onChange={(e) => updateInvoiceCharge(ch.id, { amount: Math.max(0, Number(e.target.value)) })}
                            aria-label="Charge amount"
                            className="col-span-3 rounded border border-borderStrong bg-surface px-2 py-1 text-right font-mono tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() => removeInvoiceCharge(ch.id)}
                            aria-label="Remove charge"
                            className="col-span-1 flex justify-center text-status-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {mode === 'direct' && (
                  <>
                    <div className="flex items-center justify-between gap-2 border-t border-stone-200 pt-3">
                      <h3 className="text-sm font-bold">Invoice cart</h3>
                      <Button type="button" variant="outline" onClick={addDirectLine}>
                        Add item
                      </Button>
                    </div>
                    {cartItems.length > 0 && (
                      <div className="space-y-2">
                        {cartItems.map((item, index) => (
                          <div
                            key={`${item.productId}-${index}`}
                            className="flex items-center justify-between gap-3 rounded-md bg-[#F7F6F2] p-2 text-xs"
                          >
                            <span>
                              {products.find((product) => product.id === item.productId)?.name ?? 'Unknown product'} ·{' '}
                              {item.batchCode || batches.find((batch) => batch.id === item.batchId)?.batchCode} ×{' '}
                              {item.quantity}
                            </span>
                            <span className="ml-auto font-semibold tabular-nums">
                              {formatCurrency(item.quantity * item.unitPrice)}
                            </span>
                            <button
                              type="button"
                              className="text-red-800 underline"
                              onClick={() =>
                                setCartItems((current) => current.filter((_, itemIndex) => itemIndex !== index))
                              }
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    <p className="text-right text-sm font-bold">Cart subtotal: {formatCurrency(cartTotal)}</p>
                  </>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" isLoading={saving}>
                    {mode === 'from-order' ? 'Issue sale invoice' : 'Create invoice'}
                  </Button>
                </div>
                </div>

                {/* Live Invoice Preview */}
                <aside className="lg:col-span-5 rounded-lg border border-borderStrong bg-elevated p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-borderSubtle pb-2">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-brass">Live Invoice Preview</p>
                      <p className="font-mono text-sm font-bold text-ink-primary">
                        {(mode === 'from-order' || invoiceType === InvoiceType.Sale) ? '01' : '00'} · {invoiceNumber || 'Auto'}
                      </p>
                    </div>
                    <StatusPill
                      label={(mode === 'from-order' || invoiceType === InvoiceType.Sale) ? '01 Sale' : '00 Purchase'}
                      tone="info"
                    />
                  </div>
                  <div className="space-y-1 text-ink-secondary">
                    <div className="flex justify-between">
                      <span>Party</span>
                      <span className="font-semibold text-ink-primary">
                        {mode === 'from-order'
                          ? (accounts.find((a) => a.id === selectedSourceOrder?.accountId)?.name ?? 'Select validated order')
                          : (accounts.find((a) => a.id === accountId)?.name ?? 'Select account')}
                      </span>
                    </div>
                    {transporterAccountId && (
                      <div className="flex justify-between">
                        <span>Transporter</span>
                        <span className="font-medium text-ink-primary">
                          {accounts.find((a) => a.id === transporterAccountId)?.name ?? 'Transporter'}
                        </span>
                      </div>
                    )}
                    {biltyNumber && (
                      <div className="flex justify-between">
                        <span>Bilty / Dispatch #</span>
                        <span className="font-mono text-ink-primary">{biltyNumber}</span>
                      </div>
                    )}
                  </div>
                  <div className="border-t border-borderSubtle pt-2">
                    <p className="mb-1.5 font-semibold text-ink-primary">Line Items</p>
                    {mode === 'from-order' ? (
                      selectedSourceOrder ? (
                        <ul className="space-y-1">
                          {selectedSourceOrder.items.map((it) => (
                            <li key={it.id} className="flex justify-between gap-2">
                              <span className="truncate">{products.find((p) => p.id === it.productId)?.name ?? 'Item'} × {it.orderedQuantity}</span>
                              <span className="font-mono tabular-nums">{formatCurrency(it.totalPrice)}</span>
                            </li>
                          ))}
                        </ul>
                      ) : <p className="text-ink-muted">No validated order selected.</p>
                    ) : cartItems.length > 0 ? (
                      <ul className="space-y-1">
                        {cartItems.map((it, idx) => (
                          <li key={idx} className="flex justify-between gap-2">
                            <span className="truncate">{products.find((p) => p.id === it.productId)?.name ?? 'Item'} × {it.quantity}</span>
                            <span className="font-mono tabular-nums">{formatCurrency(it.quantity * it.unitPrice)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="text-ink-muted">No items added to cart yet.</p>}
                  </div>
                  {charges.length > 0 && (
                    <div className="border-t border-borderSubtle pt-2 space-y-1">
                      <p className="font-semibold text-ink-primary">Extra Charges</p>
                      {charges.map((ch) => (
                        <div key={ch.id} className="flex justify-between text-ink-secondary">
                          <span>{ch.chargeType} ({ch.chargeDirection})</span>
                          <span className="font-mono tabular-nums">{formatCurrency(ch.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-borderSubtle pt-2 space-y-1">
                    <div className="flex justify-between"><span>Subtotal</span><span className="font-mono tabular-nums">{formatCurrency(previewSubtotal)}</span></div>
                    <div className="flex justify-between"><span>Discount</span><span className="font-mono tabular-nums">-{formatCurrency(discountAmount)}</span></div>
                    <div className="flex justify-between"><span>Charges Net</span><span className="font-mono tabular-nums">{chargesNetDelta >= 0 ? '+' : ''}{formatCurrency(chargesNetDelta)}</span></div>
                    <div className="flex justify-between border-t border-borderSubtle pt-1 text-sm font-bold text-ink-primary">
                      <span>Net Total</span><span className="font-mono tabular-nums">{formatCurrency(previewNetTotal)}</span>
                    </div>
                    <div className="flex justify-between"><span>Initial Payment</span><span className="font-mono tabular-nums text-status-success">{formatCurrency(initialPaymentAmount)}</span></div>
                    <div className="flex justify-between font-semibold text-brass"><span>Balance Due</span><span className="font-mono tabular-nums">{formatCurrency(previewBalanceDue)}</span></div>
                  </div>
                </aside>
              </form>
            </Modal>

            {loading ? (
              <LoadingState label="Loading invoices…" />
            ) : (
              <DataTableShell
                columns={[
                  { key: 'select', header: '' },
                  { key: 'invoiceNumber', header: 'Invoice #', mono: true },
                  { key: 'series', header: 'Series', mono: true },
                  { key: 'invoiceType', header: 'Type' },
                  { key: 'account', header: 'Account' },
                  { key: 'grandTotal', header: 'Total', align: 'right', mono: true },
                  { key: 'balanceDue', header: 'Due', align: 'right', mono: true },
                  { key: 'status', header: 'Status' },
                  { key: 'actions', header: 'Actions', align: 'right' },
                ]}
                emptyMessage="No invoices match the search."
              >
                {filteredInvoices.map((invoice) => {
                  const type = normalizeEnumValue(invoice.invoiceType, INVOICE_TYPES_ORDERED);
                  const isSelected = selectedInvoice?.id === invoice.id;
                  return (
                    <tr
                      key={invoice.id}
                      className={isSelected ? 'bg-elevated' : undefined}
                    >
                      <td className="px-3 py-2">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            if (isSelected) {
                              selectionVersion.current += 1;
                              setSelectedInvoice(null);
                            } else {
                              void selectInvoice(invoice);
                            }
                          }}
                          aria-label={`Select invoice ${invoice.invoiceNumber}`}
                          className="h-4 w-4 accent-pine"
                        />
                      </td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="font-mono font-semibold text-emerald-900 underline"
                          onClick={() => void selectInvoice(invoice)}
                        >
                          {invoice.invoiceNumber}
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <StatusPill
                          label={invoice.voucherSeries || (type === InvoiceType.Purchase ? '00' : '01')}
                          tone="info"
                        />
                      </td>
                      <td className="px-3 py-2">{type === InvoiceType.Purchase ? 'Purchase' : 'Sale'}</td>
                      <td className="px-3 py-2">
                        {accounts.find((account) => account.id === invoice.accountId)?.name ?? 'Unknown account'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(invoice.grandTotal)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(invoice.balanceDue)}</td>
                      <td className="px-3 py-2">
                        <StatusPill
                          label={invoice.invoiceStatus.replace(/_/g, ' ')}
                          tone={
                            invoice.invoiceStatus.toLowerCase().replace(/[^a-z]/g, '') === 'paid'
                              ? 'success'
                              : ['void', 'voided', 'cancelled'].includes(invoice.invoiceStatus.toLowerCase().replace(/[^a-z]/g, ''))
                                ? 'danger'
                                : 'neutral'
                          }
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            title="Inspect invoice"
                            aria-label={`Inspect ${invoice.invoiceNumber}`}
                            onClick={() => void selectInvoice(invoice)}
                            className="rounded p-1 text-ink-secondary hover:bg-elevated hover:text-ink-primary"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            title="Print / Thermal 80mm / A4 preview"
                            aria-label={`Print preview ${invoice.invoiceNumber}`}
                            onClick={() => {
                              void selectInvoice(invoice);
                              setShowPrintPreview(true);
                            }}
                            className="rounded p-1 text-brass hover:bg-elevated"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </DataTableShell>
            )}
          </div>
        }
        summaryPanel={
          <div className="space-y-3 max-h-[calc(100vh-8rem)] overflow-y-auto pr-1">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borderSubtle pb-3">
              <div className="flex items-center gap-1 rounded-md border border-borderSubtle bg-elevated p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSideTab('details')}
                  className={`rounded px-2.5 py-1 ${sideTab === 'details' ? 'bg-pine text-ink-inverse' : 'text-ink-secondary'}`}
                >
                  Details
                </button>
                <button
                  type="button"
                  onClick={() => setSideTab('preview')}
                  className={`rounded px-2.5 py-1 ${sideTab === 'preview' ? 'bg-pine text-ink-inverse' : 'text-ink-secondary'}`}
                >
                  80mm / A4
                </button>
              </div>
              <div className="flex items-center gap-2">
                <StatusPill label={selectedInvoice?.invoiceStatus.replace(/_/g, ' ') ?? 'Select invoice'} />
                {selectedInvoice && (
                  <Button type="button" size="sm" variant="outline" onClick={() => setShowPrintPreview(true)}>
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </Button>
                )}
              </div>
            </div>

            {selectedInvoice && sideTab === 'preview' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" variant={sidePreviewFormat === 'thermal' ? 'primary' : 'outline'} onClick={() => setSidePreviewFormat('thermal')}>
                      Thermal 80mm
                    </Button>
                    <Button type="button" size="sm" variant={sidePreviewFormat === 'a4' ? 'primary' : 'outline'} onClick={() => setSidePreviewFormat('a4')}>
                      A4
                    </Button>
                  </div>
                  <Button type="button" size="sm" variant="accent" onClick={() => setShowPrintPreview(true)}>
                    Full Print / PDF
                  </Button>
                </div>
                <div className={`mx-auto rounded border border-borderSubtle bg-white p-3 text-[#17231d] ${sidePreviewFormat === 'thermal' ? 'max-w-[76mm] text-[11px]' : 'text-xs'}`}>
                  <div className="border-b border-stone-200 pb-2 text-center">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-900">
                      {normalizeEnumValue(selectedInvoice.invoiceType, INVOICE_TYPES_ORDERED) === InvoiceType.Purchase ? 'Purchase Voucher' : 'Sales Invoice'}
                    </p>
                    <p className="font-bold text-sm">{selectedInvoice.voucherSeries} · {selectedInvoice.invoiceNumber}</p>
                    <p className="text-[10px] text-stone-600">{new Date(selectedInvoice.issuedAt).toLocaleDateString()}</p>
                  </div>
                  <p className="my-2 flex justify-between border-b border-stone-200 pb-1.5">
                    <span>Party</span>
                    <strong>{accounts.find((a) => a.id === selectedInvoice.accountId)?.name ?? 'Account'}</strong>
                  </p>
                  <div className="space-y-1 border-b border-stone-200 pb-2">
                    {selectedInvoice.items.map((it) => (
                      <div key={it.id} className="flex justify-between gap-2">
                        <span className="truncate">{products.find((p) => p.id === it.productId)?.name ?? 'Item'} × {it.quantity}</span>
                        <span className="font-mono tabular-nums">{formatCurrency(it.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2 space-y-1">
                    <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatCurrency(selectedInvoice.subtotalAmount)}</span></div>
                    <div className="flex justify-between"><span>Discount</span><span className="font-mono">-{formatCurrency(selectedInvoice.discountAmount)}</span></div>
                    <div className="flex justify-between font-bold border-t border-stone-300 pt-1"><span>Total</span><span className="font-mono">{formatCurrency(selectedInvoice.grandTotal)}</span></div>
                    <div className="flex justify-between"><span>Paid</span><span className="font-mono">{formatCurrency(selectedInvoice.amountPaid)}</span></div>
                    <div className="flex justify-between font-semibold"><span>Balance Due</span><span className="font-mono">{formatCurrency(selectedInvoice.balanceDue)}</span></div>
                  </div>
                </div>
              </div>
            ) : selectedInvoice ? (
              <>
                <p className="font-mono text-xs font-semibold">
                  {selectedInvoice.voucherSeries} · {selectedInvoice.invoiceNumber} ·{' '}
                  {normalizeEnumValue(selectedInvoice.invoiceType, INVOICE_TYPES_ORDERED) === InvoiceType.Purchase
                    ? 'Purchase'
                    : 'Sale'}
                </p>
                <p className="text-xs text-ink-muted">
                  {accounts.find((account) => account.id === selectedInvoice.accountId)?.name ?? 'Unknown account'}
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span>Total</span>
                    <strong>{formatCurrency(selectedInvoice.grandTotal)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Paid</span>
                    <span>{formatCurrency(selectedInvoice.amountPaid)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Balance due</span>
                    <strong>{formatCurrency(selectedInvoice.balanceDue)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Due date</span>
                    <span>{selectedInvoice.dueDate || '—'}</span>
                  </div>
                </div>

                <div className="border-t border-borderSubtle pt-3">
                  <h3 className="text-xs font-bold">Invoice lines</h3>
                  <ul className="mt-2 space-y-1 text-[10px]">
                    {selectedInvoice.items.map((item) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span>
                          {products.find((product) => product.id === item.productId)?.name ?? 'Unknown product'} ×{' '}
                          {item.quantity}
                        </span>
                        <span>{formatCurrency(item.lineTotal)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {selectedInvoice.balanceDue > 0 && selectedInvoiceIsIssued && !selectedInvoiceIsVoided && (
                  <form onSubmit={recordPayment} className="space-y-2 border-t border-borderSubtle pt-3">
                    <h3 className="text-xs font-bold">Record payment</h3>
                    <Input
                      label="Payment amount"
                      type="number"
                      min="0.01"
                      max={selectedInvoice.balanceDue}
                      step="0.01"
                      required
                      value={paymentAmount}
                      onChange={(event) => setPaymentAmount(event.target.value)}
                    />
                    <Button type="submit" size="sm" isLoading={saving}>
                      Record payment
                    </Button>
                  </form>
                )}

                {selectedInvoice.items.length > 0 && selectedInvoiceIsIssued && !selectedInvoiceIsVoided && (
                  <form onSubmit={recordReturn} className="space-y-2 border-t border-borderSubtle pt-3">
                    <h3 className="text-xs font-bold">Record return</h3>
                    {invoiceMovements.length >= 500 && (
                      <p role="alert" className="text-xs text-amber-800">
                        Return history is at the API limit; refresh or review the full movement history before returning.
                      </p>
                    )}
                    <label className="block text-xs font-medium">
                      Invoice line
                      <select
                        required
                        value={returnItemId}
                        onChange={(event) => {
                          setReturnItemId(event.target.value);
                          setReturnQuantity('');
                        }}
                        className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        {selectedInvoice.items.map((item) => (
                          <option key={item.id} value={item.id}>
                            {products.find((product) => product.id === item.productId)?.name ?? 'Unknown product'} · max{' '}
                            {getReturnableQuantity(item.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Input
                      label="Return quantity"
                      type="number"
                      min="0.0001"
                      max={getReturnableQuantity(returnItemId)}
                      step="0.0001"
                      required
                      value={returnQuantity}
                      onChange={(event) => setReturnQuantity(event.target.value)}
                    />
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={autoAllocateReturn}
                        onChange={(event) => setAutoAllocateReturn(event.target.checked)}
                      />
                      Apply refund to invoice balance
                    </label>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={getReturnableQuantity(returnItemId) <= 0 || invoiceMovements.length >= 500}
                      isLoading={saving}
                    >
                      Record return
                    </Button>
                  </form>
                )}

                {selectedInvoiceIsDraft && (
                  <form onSubmit={updateDraft} className="space-y-2 border-t border-borderSubtle pt-3">
                    <h3 className="text-xs font-bold">Update draft</h3>
                    <Input
                      label="Discount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountAmount}
                      onChange={(event) => setDiscountAmount(Number(event.target.value))}
                    />
                    <Input
                      label="Due date"
                      type="date"
                      value={dueDate}
                      onChange={(event) => setDueDate(event.target.value)}
                    />
                    <div className="flex gap-2">
                      <Button type="submit" size="sm" isLoading={saving}>
                        Save draft
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => void deleteDraft()}>
                        Delete draft
                      </Button>
                    </div>
                  </form>
                )}

                {!selectedInvoiceIsVoided && !selectedInvoiceIsDraft && selectedInvoiceIsIssued && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => void voidInvoice()}
                  >
                    Void invoice
                  </Button>
                )}
                <div className="border-t border-borderSubtle pt-3">
                  <h3 className="text-xs font-bold">Payments & ledger postings</h3>
                  {invoiceLedgerEntries.length ? (
                    <ul className="mt-2 space-y-1 text-[10px]">
                      {invoiceLedgerEntries.map((entry) => (
                        <li key={entry.id} className="flex justify-between gap-2">
                          <span>{entry.entryType} · {new Date(entry.createdAt).toLocaleDateString()}</span>
                          <span>{formatCurrency(entry.amount)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-[10px] text-ink-muted">No linked ledger postings found.</p>}
                </div>
                <div className="border-t border-borderSubtle pt-3">
                  <h3 className="text-xs font-bold">Audit trail</h3>
                  {auditHistory.length ? (
                    <ul className="mt-2 space-y-1 text-[10px]">
                      {auditHistory.map((entry) => (
                        <li key={entry.id} className="flex justify-between gap-2">
                          <span>{entry.actionTaken.replace(/_/g, ' ')}</span>
                          <span>{new Date(entry.createdAt).toLocaleString()}</span>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-[10px] text-ink-muted">No audit history found.</p>}
                </div>
              </>
            ) : (
              <p className="text-xs text-ink-muted">
                Select an invoice to record payments, returns, or lifecycle changes.
              </p>
            )}
          </div>
        }
      />

      {selectedInvoice && showPrintPreview && (
        <InvoicePrintPreviewModal
          onClose={() => setShowPrintPreview(false)}
          invoice={selectedInvoice}
          accountName={accounts.find((account) => account.id === selectedInvoice.accountId)?.name ?? 'Unknown account'}
          productNames={new Map(products.map((product) => [product.id, product.name]))}
          unitNames={new Map(units.map((u) => [u.id, u.unitCode]))}
        />
      )}
    </>
  );
};