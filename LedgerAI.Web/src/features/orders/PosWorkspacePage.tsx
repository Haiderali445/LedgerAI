import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePrimaryFocus } from '@/core/keyboard/usePrimaryFocus';
import {
  ArrowUpRight,
  Check,
  Eye,
  FileText,
  Minus,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  XCircle,
} from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/feedback/StatusPill';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import { invoicesApi } from '@/core/api/endpoints/invoicesApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/core/auth/authStore';
import { toast } from '@/core/feedback/toastStore';
import { enumToNumber } from '@/lib/enumSerialization';
import { formatCurrency } from '@/lib/formatCurrency';
import { InvoicePrintPreviewModal } from '@/features/invoicing/InvoicePrintPreviewModal';
import { QuickAccountModal } from '@/features/accounts/QuickAccountModal';
import type {
  AccountDto,
  CreateInvoiceChargeDto,
  CreateOrderItemDto,
  InvoiceDto,
  OrderDto,
  ProductDto,
  StockReservationDto,
  WarehouseDto,
} from '@/types/api.types';
import {
  ACCOUNT_TYPES_ORDERED,
  ACCOUNTING_TREATMENTS_ORDERED,
  AccountType,
  AccountingTreatment,
  CHARGE_DIRECTIONS_ORDERED,
  ChargeDirection,
  ORDER_STATUSES_ORDERED,
  OrderStatus,
  PAYMENT_TERMS_ORDERED,
  PaymentTerms,
  normalizeEnumValue,
} from '@/types/enums';

interface PosDraftLine extends CreateOrderItemDto {
  lineDiscount: number;
}

interface PosDraftCharge {
  id: string;
  chargeType: string;
  chargeDirection: ChargeDirection;
  accountingTreatment: AccountingTreatment;
  amount: number;
  notes: string;
}

const CHARGE_PRESETS: ReadonlyArray<{
  label: string;
  chargeType: string;
  chargeDirection: ChargeDirection;
  accountingTreatment: AccountingTreatment;
}> = [
  {
    label: '+ Freight/Bilty',
    chargeType: 'FREIGHT_BILTY',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.FulfillmentExpense,
  },
  {
    label: '+ Mazdoori',
    chargeType: 'LABOR_MAZDOORI',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.FulfillmentExpense,
  },
  {
    label: '+ Delivery',
    chargeType: 'DELIVERY_OUTBOUND',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.FulfillmentExpense,
  },
  {
    label: '+ WHT 236G',
    chargeType: 'WHT_236G',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.TaxPassThrough,
  },
  {
    label: '+ WHT 236H',
    chargeType: 'WHT_236H',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.TaxPassThrough,
  },
  {
    label: '+ Kanta',
    chargeType: 'WEIGHING_KANTA',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.FulfillmentExpense,
  },
  {
    label: '- Kasar',
    chargeType: 'KASAR_WAIVER',
    chargeDirection: ChargeDirection.DeductFromBill,
    accountingTreatment: AccountingTreatment.DiscountWaiver,
  },
  {
    label: '+ Other',
    chargeType: 'OTHER',
    chargeDirection: ChargeDirection.AddToBill,
    accountingTreatment: AccountingTreatment.FulfillmentExpense,
  },
];

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The POS request failed. Please try again.';

const statusTone = (status?: OrderStatus): 'success' | 'warning' | 'danger' | 'neutral' => {
  if (status === OrderStatus.Committed || status === OrderStatus.Validated) return 'success';
  if (status === OrderStatus.Rejected || status === OrderStatus.Cancelled) return 'danger';
  return 'warning';
};

export const PosWorkspacePage: React.FC = () => {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedOrderId = searchParams.get('orderId');
  const productSearchRef = useRef<HTMLInputElement>(null);
  usePrimaryFocus(productSearchRef);

  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [invoices, setInvoices] = useState<InvoiceDto[]>([]);

  const [selectedOrder, setSelectedOrder] = useState<OrderDto | null>(null);
  const [reservations, setReservations] = useState<StockReservationDto[]>([]);
  const [reservationTick, setReservationTick] = useState(0);

  const [accountId, setAccountId] = useState('');
  const [defaultWarehouseId, setDefaultWarehouseId] = useState('');
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>(PaymentTerms.Cash);
  const [upfrontPaidAmount, setUpfrontPaidAmount] = useState(0);
  const [lines, setLines] = useState<PosDraftLine[]>([]);

  const [invoiceSeries, setInvoiceSeries] = useState<'01' | '00'>('01');
  const [invoiceDiscount, setInvoiceDiscount] = useState(0);
  const [transporterAccountId, setTransporterAccountId] = useState('');
  const [biltyNumber, setBiltyNumber] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [charges, setCharges] = useState<PosDraftCharge[]>([]);

  const [catalogSearch, setCatalogSearch] = useState('');
  const [queueSearch, setQueueSearch] = useState('');

  const [inspectOrder, setInspectOrder] = useState<OrderDto | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceDto | null>(null);
  const [quickAccountOpen, setQuickAccountOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const productNameMap = useMemo(() => new Map(products.map((p) => [p.id, p.name])), [products]);
  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const customerAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => normalizeEnumValue(a.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Customer
      ),
    [accounts]
  );
  const transporterAccounts = useMemo(
    () =>
      accounts.filter(
        (a) => normalizeEnumValue(a.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Transporter
      ),
    [accounts]
  );
  const invoiceByOrderId = useMemo(() => {
    const map = new Map<string, InvoiceDto>();
    for (const inv of invoices) {
      if (inv.orderId && inv.invoiceStatus.toLowerCase() !== 'voided') {
        map.set(inv.orderId, inv);
      }
    }
    return map;
  }, [invoices]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [accountsRes, productsRes, warehousesRes, ordersRes, invoicesRes] = await Promise.allSettled([
      accountsApi.list(),
      catalogApi.listProducts(),
      inventoryApi.listWarehouses(),
      ordersApi.list(),
      invoicesApi.list(),
    ]);

    const failures: string[] = [];
    if (accountsRes.status === 'fulfilled') {
      const nextAccounts = accountsRes.value;
      setAccounts(nextAccounts);
      const firstCustomer = nextAccounts.find(
        (a) => normalizeEnumValue(a.accountType, ACCOUNT_TYPES_ORDERED) === AccountType.Customer
      );
      setAccountId((curr) => curr || firstCustomer?.id || nextAccounts[0]?.id || '');
    } else {
      failures.push('accounts');
    }

    if (productsRes.status === 'fulfilled') setProducts(productsRes.value);
    else failures.push('catalog');

    if (warehousesRes.status === 'fulfilled') {
      const nextWarehouses = warehousesRes.value;
      setWarehouses(nextWarehouses);
      setDefaultWarehouseId((curr) => curr || nextWarehouses.find((w) => w.isActive)?.id || nextWarehouses[0]?.id || '');
    } else {
      failures.push('warehouses');
    }

    if (ordersRes.status === 'fulfilled') setOrders(ordersRes.value);
    else failures.push('orders');

    if (invoicesRes.status === 'fulfilled') setInvoices(invoicesRes.value);
    else failures.push('invoices');

    if (failures.length > 0) {
      const msg = `Partial load: unable to fetch ${failures.join(', ')}.`;
      setError(msg);
      toast.warning(msg);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedOrder) {
      setReservations([]);
      return;
    }
    let cancelled = false;
    ordersApi
      .getReservations(selectedOrder.id)
      .then((items) => {
        if (!cancelled) setReservations(items);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) setError(errorText(loadError));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedOrder?.id, reservationTick]);

  const refreshOrdersAndInvoices = useCallback(async () => {
    const [nextOrders, nextInvoices] = await Promise.all([ordersApi.list(), invoicesApi.list()]);
    setOrders(nextOrders);
    setInvoices(nextInvoices);
  }, []);

  const startNewDraft = useCallback(() => {
    setSelectedOrder(null);
    setReservations([]);
    setAccountId(customerAccounts[0]?.id ?? accounts[0]?.id ?? '');
    setPaymentTerms(PaymentTerms.Cash);
    setUpfrontPaidAmount(0);
    setLines([]);
    setInvoiceDiscount(0);
    setTransporterAccountId('');
    setBiltyNumber('');
    setInvoiceNotes('');
    setCharges([]);
    setError(null);
    setNotice(null);
    if (searchParams.has('orderId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('orderId');
      setSearchParams(next, { replace: true });
    }
  }, [customerAccounts, accounts, searchParams, setSearchParams]);

  const selectOrderFromQueue = useCallback(async (order: OrderDto) => {
    setSelectedOrder(order);
    setReservationTick((tick) => tick + 1);
    setAccountId(order.accountId);
    setPaymentTerms(normalizeEnumValue(order.paymentTerms, PAYMENT_TERMS_ORDERED) ?? PaymentTerms.Credit);
    setUpfrontPaidAmount(order.upfrontPaidAmount);
    setLines(
      order.items.map((item) => ({
        productId: item.productId,
        warehouseId: item.warehouseId,
        batchId: item.batchId ?? null,
        orderedUnitId: item.orderedUnitId,
        orderedQuantity: item.orderedQuantity,
        orderedUnitPrice: item.orderedUnitPrice,
        lineDiscount: 0,
      }))
    );
    setInvoiceDiscount(0);
    setError(null);
    setSearchParams({ orderId: order.id }, { replace: true });
    try {
      const fresh = await ordersApi.getById(order.id);
      setSelectedOrder(fresh);
    } catch {
      // Keep the selected row if background refresh fails
    }
  }, [setSearchParams]);

  useEffect(() => {
    if (!requestedOrderId || orders.length === 0) return;
    if (selectedOrder?.id === requestedOrderId) return;
    const match = orders.find((o) => o.id === requestedOrderId);
    if (match) {
      void selectOrderFromQueue(match);
    }
  }, [requestedOrderId, orders, selectedOrder?.id, selectOrderFromQueue]);

  const quickAddProduct = (product: ProductDto) => {
    const whId = defaultWarehouseId || warehouses.find((w) => w.isActive)?.id || warehouses[0]?.id || '';
    if (!whId) {
      setError('No active warehouse is available for adding items.');
      return;
    }
    const defaultPrice =
      invoiceSeries === '00' ? product.defaultPurchasePrice : product.defaultSalesPrice;
    setLines((curr) => {
      const existingIndex = curr.findIndex(
        (line) => line.productId === product.id && line.warehouseId === whId
      );
      if (existingIndex >= 0) {
        return curr.map((line, idx) =>
          idx === existingIndex
            ? { ...line, orderedQuantity: Number((line.orderedQuantity + 1).toFixed(4)) }
            : line
        );
      }
      return [
        ...curr,
        {
          productId: product.id,
          warehouseId: whId,
          batchId: null,
          orderedUnitId: product.baseUnitId,
          orderedQuantity: 1,
          orderedUnitPrice: defaultPrice,
          lineDiscount: 0,
        },
      ];
    });
    setError(null);
  };

  const updateLine = (index: number, patch: Partial<PosDraftLine>) => {
    setLines((curr) => curr.map((line, idx) => (idx === index ? { ...line, ...patch } : line)));
  };

  const removeLine = (index: number) => {
    setLines((curr) => curr.filter((_, idx) => idx !== index));
  };

  const addChargePreset = (preset: (typeof CHARGE_PRESETS)[number]) => {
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

  const updateCharge = (id: string, patch: Partial<PosDraftCharge>) => {
    setCharges((curr) => curr.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const removeCharge = (id: string) => {
    setCharges((curr) => curr.filter((c) => c.id !== id));
  };

  const activeProducts = useMemo(() => {
    const term = catalogSearch.trim().toLowerCase();
    return products
      .filter((p) => p.isActive)
      .filter(
        (p) =>
          !term ||
          `${p.productCode} ${p.name} ${p.barcode ?? ''}`.toLowerCase().includes(term)
      );
  }, [products, catalogSearch]);

  const filteredQueueOrders = useMemo(() => {
    const term = queueSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (!term) return true;
      const acct = accountMap.get(order.accountId);
      const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) ?? '';
      return `${order.orderCode} ${acct?.name ?? ''} ${acct?.accountCode ?? ''} ${status} ${order.totalAmount} ${formatCurrency(order.totalAmount)}`
        .toLowerCase()
        .includes(term);
    });
  }, [orders, queueSearch, accountMap]);

  const grossSubtotal = useMemo(
    () => lines.reduce((sum, l) => sum + l.orderedQuantity * l.orderedUnitPrice, 0),
    [lines]
  );

  const lineDiscountTotal = useMemo(
    () => lines.reduce((sum, l) => sum + Math.max(0, l.lineDiscount || 0), 0),
    [lines]
  );

  const totalDiscount = lineDiscountTotal + Math.max(0, invoiceDiscount || 0);

  const chargesNetDelta = useMemo(
    () =>
      charges.reduce((sum, ch) => {
        const amt = Math.max(0, Number(ch.amount) || 0);
        if (ch.chargeDirection === ChargeDirection.AddToBill) return sum + amt;
        if (ch.chargeDirection === ChargeDirection.DeductFromBill) return sum - amt;
        return sum;
      }, 0),
    [charges]
  );

  const netInvoiceTotal = Math.max(0, grossSubtotal - totalDiscount + chargesNetDelta);
  const effectiveUpfront = Math.max(0, upfrontPaidAmount);
  const balanceDue = Math.max(0, netInvoiceTotal - effectiveUpfront);

  const selectedStatus = selectedOrder
    ? normalizeEnumValue(selectedOrder.orderStatus, ORDER_STATUSES_ORDERED)
    : undefined;
  const isEditingPending = Boolean(selectedOrder && selectedStatus === OrderStatus.PendingApproval);
  const canEditLines = !selectedOrder || isEditingPending;
  const linkedInvoice = selectedOrder ? invoiceByOrderId.get(selectedOrder.id) ?? null : null;
  const selectedAccount = accountMap.get(accountId);

  const saveOrder = async () => {
    if (!accountId) {
      setError('Select a customer account before saving the order.');
      return;
    }
    if (lines.length === 0) {
      setError('Add at least one product line from the catalog.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    const payloadItems: CreateOrderItemDto[] = lines.map((l) => ({
      productId: l.productId,
      warehouseId: l.warehouseId,
      batchId: l.batchId ?? null,
      orderedUnitId: l.orderedUnitId,
      orderedQuantity: l.orderedQuantity,
      orderedUnitPrice: l.orderedUnitPrice,
    }));
    const serializedTerms = enumToNumber(paymentTerms, PAYMENT_TERMS_ORDERED);
    try {
      if (selectedOrder && isEditingPending) {
        const result = await ordersApi.updatePending(selectedOrder.id, {
          paymentTerms: serializedTerms,
          upfrontPaidAmount: effectiveUpfront,
          items: payloadItems,
        });
        setSelectedOrder(result.order);
        setReservationTick((tick) => tick + 1);
        const msg = `Pending order ${result.order.orderCode} updated.`;
        setNotice(msg);
        toast.success(msg);
      } else {
        const result = await ordersApi.create({
          accountId,
          paymentTerms: serializedTerms,
          upfrontPaidAmount: effectiveUpfront,
          idempotencyKey: crypto.randomUUID(),
          items: payloadItems,
        });
        setSelectedOrder(result.order);
        setReservationTick((tick) => tick + 1);
        const msg = `Order ${result.order.orderCode} created.`;
        setNotice(msg);
        toast.success(msg);
      }
      await refreshOrdersAndInvoices();
    } catch (saveError) {
      const msg = errorText(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const runLifecycle = async (
    order: OrderDto,
    action: 'approve' | 'reject' | 'cancel' | 'delete'
  ) => {
    const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED);
    if (action === 'approve' && status !== OrderStatus.PendingApproval) return;
    if (action === 'reject' && status !== OrderStatus.PendingApproval) return;
    if (
      action === 'cancel' &&
      status !== OrderStatus.PendingApproval &&
      status !== OrderStatus.Validated
    ) {
      return;
    }
    if (action === 'delete' && status !== OrderStatus.PendingApproval) return;

    const actionLabel = action[0].toUpperCase() + action.slice(1);
    if (!window.confirm(`${actionLabel} order ${order.orderCode}?`)) return;

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (action === 'approve') await ordersApi.approve(order.id);
      else if (action === 'reject') {
        await ordersApi.reject(order.id, { reason: 'Rejected from POS counter.' });
      } else if (action === 'cancel') {
        await ordersApi.cancel(order.id, { reason: 'Cancelled from POS counter.' });
      } else {
        await ordersApi.remove(order.id);
      }

      const past =
        action === 'approve'
          ? 'approved'
          : action === 'reject'
            ? 'rejected'
            : action === 'cancel'
              ? 'cancelled'
              : 'deleted';
      setNotice(`Order ${order.orderCode} ${past}.`);

      if (action === 'delete') {
        if (selectedOrder?.id === order.id) {
          startNewDraft();
        }
      } else {
        const updated = await ordersApi.getById(order.id);
        if (selectedOrder?.id === order.id) {
          setSelectedOrder(updated);
          setReservationTick((tick) => tick + 1);
        }
        if (inspectOrder?.id === order.id) {
          setInspectOrder(updated);
        }
      }
      await refreshOrdersAndInvoices();
    } catch (lifecycleError) {
      const msg = errorText(lifecycleError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const issueInvoiceFromActiveOrder = async () => {
    if (!selectedOrder) return;
    if (linkedInvoice) {
      setPreviewInvoice(linkedInvoice);
      return;
    }
    if (
      selectedStatus !== OrderStatus.Validated &&
      selectedStatus !== OrderStatus.Committed
    ) {
      setError('Approve or validate the order before issuing its invoice.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const apiCharges: CreateInvoiceChargeDto[] = charges
        .filter((c) => c.chargeType.trim() && Number(c.amount) > 0)
        .map((c) => ({
          chargeType: c.chargeType.trim(),
          chargeDirection: enumToNumber(c.chargeDirection, CHARGE_DIRECTIONS_ORDERED),
          accountingTreatment: enumToNumber(c.accountingTreatment, ACCOUNTING_TREATMENTS_ORDERED),
          amount: Number(c.amount),
          notes: c.notes.trim() || null,
        }));
      const result = await invoicesApi.issueFromOrder(selectedOrder.id, {
        transporterAccountId: transporterAccountId || null,
        biltyNumber: biltyNumber.trim() || null,
        discountAmount: totalDiscount,
        paymentAmount: effectiveUpfront,
        idempotencyKey: crypto.randomUUID(),
        notes: invoiceNotes.trim() || null,
        charges: apiCharges,
      });
      const [nextAccounts] = await Promise.all([
        accountsApi.list(),
        refreshOrdersAndInvoices(),
      ]);
      setAccounts(nextAccounts);
      const updatedOrder = await ordersApi.getById(selectedOrder.id);
      setSelectedOrder(updatedOrder);
      setReservationTick((tick) => tick + 1);
      const msg = `Invoice ${result.invoice.voucherSeries} · ${result.invoice.invoiceNumber} issued.`;
      setNotice(msg);
      toast.success(msg);
      setPreviewInvoice(result.invoice);
    } catch (issueError) {
      const msg = errorText(issueError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Active Lines</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{lines.length}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Net Invoice Total</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-pine">{formatCurrency(netInvoiceTotal)}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Queue Orders</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{orders.length}</p>
        </div>
        <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
          <p className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">Invoiced Orders</p>
          <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-brass">{invoiceByOrderId.size}</p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-status-danger/30 bg-status-danger/10 px-3 py-2 text-sm text-status-danger"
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
          className="rounded-md border border-status-success/30 bg-status-success/10 px-3 py-2 text-sm text-status-success"
        >
          {notice}
        </p>
      )}

      {/* Main Split POS Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT PANE: Active POS Order Header + Horizontal Order Lines */}
        <section className="xl:col-span-7 min-w-0 space-y-4">
          <div className="rounded-lg border border-borderSubtle bg-surface p-4 shadow-card space-y-4">
            {/* POS Header Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borderSubtle pb-3">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="h-4 w-4 text-pine" />
                <div>
                  <h2 className="text-sm font-bold text-ink-primary">
                    {selectedOrder ? `Order ${selectedOrder.orderCode}` : 'New Counter POS Order'}
                  </h2>
                  <p className="text-xs text-ink-muted">
                    {selectedOrder
                      ? `Created ${new Date(selectedOrder.createdAt).toLocaleString()}`
                      : 'Add products from the catalog on the right to build the order.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {selectedOrder && selectedStatus && (
                  <StatusPill label={selectedStatus} tone={statusTone(selectedStatus)} />
                )}
                {selectedOrder && (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`${ROUTES.APP.ORDERS}?orderId=${selectedOrder.id}`)}
                      title="Open this order in Orders management"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Open in Orders
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setReservationTick((tick) => tick + 1);
                        setInspectOrder(selectedOrder);
                      }}
                      title="Inspect order metadata & reservations"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Inspect
                    </Button>
                  </>
                )}
                <Button type="button" variant="outline" size="sm" onClick={startNewDraft}>
                  {selectedOrder ? 'Deselect / New Draft' : '+ New Draft'}
                </Button>
              </div>
            </div>

            {/* Product Quick-Select (Default Focus, Above Customer Account) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-8">
                <label className="block text-xs font-medium text-ink-secondary">
                  Product Search / Quick Add (Enter to add)
                  <div className="relative mt-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                    <input
                      ref={productSearchRef}
                      type="search"
                      list="pos-product-options"
                      disabled={!canEditLines}
                      value={catalogSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCatalogSearch(val);
                        const exact = products.find(
                          (p) => p.isActive && (`${p.productCode} · ${p.name}` === val || p.productCode === val || p.barcode === val)
                        );
                        if (exact && canEditLines) {
                          quickAddProduct(exact);
                          setCatalogSearch('');
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && activeProducts.length > 0 && canEditLines) {
                          e.preventDefault();
                          quickAddProduct(activeProducts[0]);
                          setCatalogSearch('');
                        }
                      }}
                      placeholder="Type SKU, product name, or scan barcode and press Enter..."
                      aria-label="Quick add product"
                      className="w-full rounded-md border border-borderStrong bg-surface py-2 pl-9 pr-3 text-sm text-ink-primary placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-pine/20 disabled:bg-elevated"
                    />
                    <datalist id="pos-product-options">
                      {products.filter((p) => p.isActive).map((p) => (
                        <option key={p.id} value={`${p.productCode} · ${p.name}`} />
                      ))}
                    </datalist>
                  </div>
                </label>
              </div>
              <label className="md:col-span-4 block text-xs font-medium text-ink-secondary">
                Default Warehouse
                <select
                  value={defaultWarehouseId}
                  onChange={(e) => setDefaultWarehouseId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary"
                >
                  {warehouses.filter((w) => w.isActive).map((wh) => (
                    <option key={wh.id} value={wh.id}>{wh.name}</option>
                  ))}
                </select>
              </label>
            </div>

            {/* Customer + Payment Terms Strip */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-ink-secondary">Customer Account</span>
                  <button
                    type="button"
                    disabled={Boolean(selectedOrder && !isEditingPending)}
                    onClick={() => setQuickAccountOpen(true)}
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-pine hover:underline disabled:opacity-50"
                  >
                    <Plus className="h-3 w-3" /> Quick Customer
                  </button>
                </div>
                <select
                  value={accountId}
                  disabled={Boolean(selectedOrder && !isEditingPending)}
                  onChange={(e) => setAccountId(e.target.value)}
                  aria-label="Customer Account"
                  className="block w-full rounded-md border border-borderStrong bg-surface px-3 py-2 text-sm text-ink-primary disabled:bg-elevated"
                >
                  <option value="">Select customer</option>
                  {customerAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.accountCode} · {account.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-4 space-y-1">
                <span className="block text-xs font-medium text-ink-secondary">Payment Terms</span>
                <div className="flex gap-1.5">
                  {PAYMENT_TERMS_ORDERED.map((term) => (
                    <button
                      key={term}
                      type="button"
                      disabled={!canEditLines}
                      aria-pressed={paymentTerms === term}
                      onClick={() => {
                        setPaymentTerms(term);
                        if (term === PaymentTerms.Cash && upfrontPaidAmount === 0 && netInvoiceTotal > 0) {
                          setUpfrontPaidAmount(netInvoiceTotal);
                        }
                      }}
                      className={`flex-1 rounded-md border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        paymentTerms === term
                          ? 'border-pine bg-pine text-ink-inverse'
                          : 'border-borderStrong bg-surface text-ink-secondary hover:bg-elevated'
                      } disabled:opacity-60`}
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-ink-primary">
                    {invoiceSeries === '00' ? 'Payment Out (Upfront)' : 'Payment In (Upfront Paid)'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setUpfrontPaidAmount(Number(netInvoiceTotal.toFixed(2)))}
                    className="text-[11px] font-semibold text-pine hover:underline"
                  >
                    Fill Full
                  </button>
                </div>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={upfrontPaidAmount}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => setUpfrontPaidAmount(Math.max(0, Number(e.target.value)))}
                  aria-label="Upfront Paid"
                  className="block w-full rounded-md border-2 border-pine/50 bg-elevated/40 px-3 py-2 text-right font-mono text-base font-bold tabular-nums text-ink-primary focus:border-pine focus:outline-none focus:ring-2 focus:ring-pine/20"
                />
              </div>
            </div>

            {/* Selected Order Metadata & Guarded Lifecycle Actions */}
            {selectedOrder && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-borderSubtle bg-elevated px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-3 text-ink-secondary">
                  <span>
                    Order Total:{' '}
                    <strong className="font-mono text-ink-primary tabular-nums">
                      {formatCurrency(selectedOrder.totalAmount)}
                    </strong>
                  </span>
                  {selectedOrder.aiConfidenceScore != null && (
                    <span>
                      AI Score:{' '}
                      <strong className="font-mono text-ink-primary">
                        {Math.round(selectedOrder.aiConfidenceScore * 100)}%
                      </strong>
                    </span>
                  )}
                  {selectedOrder.requiresApproval && (
                    <span className="text-status-warning font-medium">
                      Approval required{selectedOrder.approvalReason ? `: ${selectedOrder.approvalReason}` : ''}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedStatus === OrderStatus.PendingApproval &&
                    hasPermission(APP_PERMISSIONS.ORDERS_APPROVE) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="primary"
                        disabled={saving}
                        onClick={() => void runLifecycle(selectedOrder, 'approve')}
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </Button>
                    )}
                  {selectedStatus === OrderStatus.PendingApproval &&
                    hasPermission(APP_PERMISSIONS.ORDERS_REJECT) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => void runLifecycle(selectedOrder, 'reject')}
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </Button>
                    )}
                  {(selectedStatus === OrderStatus.PendingApproval ||
                    selectedStatus === OrderStatus.Validated) &&
                    hasPermission(APP_PERMISSIONS.ORDERS_CANCEL) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={saving}
                        onClick={() => void runLifecycle(selectedOrder, 'cancel')}
                      >
                        Cancel
                      </Button>
                    )}
                  {selectedStatus === OrderStatus.PendingApproval &&
                    hasPermission(APP_PERMISSIONS.ORDERS_DELETE) && (
                      <Button
                        type="button"
                        size="sm"
                        variant="danger"
                        disabled={saving}
                        onClick={() => void runLifecycle(selectedOrder, 'delete')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    )}
                </div>
              </div>
            )}

            {/* HORIZONTAL ORDER LINES TABLE */}
            <div className="overflow-x-auto rounded-md border border-borderSubtle">
              <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                <thead className="border-b border-borderSubtle bg-elevated text-ink-secondary uppercase tracking-wider text-[11px]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Product</th>
                    <th className="px-3 py-2 font-semibold">Warehouse</th>
                    <th className="px-3 py-2 font-semibold text-center">Qty</th>
                    <th className="px-3 py-2 font-semibold text-right">Unit Price</th>
                    <th className="px-3 py-2 font-semibold text-right">Discount</th>
                    <th className="px-3 py-2 font-semibold text-right">Line Total</th>
                    <th className="px-3 py-2 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borderSubtle bg-surface">
                  {lines.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-ink-muted">
                        No items in the active order yet. Use the Product Catalog Quick-Add on the right.
                      </td>
                    </tr>
                  ) : (
                    lines.map((line, index) => {
                      const product = productMap.get(line.productId);
                      const lineGross = line.orderedQuantity * line.orderedUnitPrice;
                      const lineNet = Math.max(0, lineGross - (line.lineDiscount || 0));
                      return (
                        <tr key={`${line.productId}-${index}`} className="hover:bg-elevated/50">
                          <td className="px-3 py-2">
                            <p className="font-medium text-ink-primary">
                              {product ? `${product.productCode} · ${product.name}` : 'Select product'}
                            </p>
                          </td>
                          <td className="px-3 py-2">
                            <select
                              disabled={!canEditLines}
                              value={line.warehouseId}
                              onChange={(e) => updateLine(index, { warehouseId: e.target.value })}
                              aria-label="Line warehouse"
                              className="rounded border border-borderStrong bg-surface px-2 py-1 text-xs text-ink-primary disabled:bg-elevated"
                            >
                              {warehouses
                                .filter((w) => w.isActive)
                                .map((wh) => (
                                  <option key={wh.id} value={wh.id}>
                                    {wh.name}
                                  </option>
                                ))}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                type="button"
                                disabled={!canEditLines || line.orderedQuantity <= 1}
                                onClick={() =>
                                  updateLine(index, {
                                    orderedQuantity: Math.max(1, Number((line.orderedQuantity - 1).toFixed(4))),
                                  })
                                }
                                className="rounded border border-borderStrong p-1 text-ink-secondary hover:bg-elevated disabled:opacity-40"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <input
                                type="number"
                                min="0.0001"
                                step="0.0001"
                                disabled={!canEditLines}
                                value={line.orderedQuantity}
                                onFocus={(e) => e.currentTarget.select()}
                                onChange={(e) =>
                                  updateLine(index, { orderedQuantity: Math.max(0.0001, Number(e.target.value)) })
                                }
                                aria-label="Order line quantity"
                                className="w-16 rounded border border-borderStrong bg-surface px-2 py-1 text-center font-mono tabular-nums text-ink-primary disabled:bg-elevated"
                              />
                              <button
                                type="button"
                                disabled={!canEditLines}
                                onClick={() =>
                                  updateLine(index, {
                                    orderedQuantity: Number((line.orderedQuantity + 1).toFixed(4)),
                                  })
                                }
                                className="rounded border border-borderStrong p-1 text-ink-secondary hover:bg-elevated disabled:opacity-40"
                                aria-label="Increase quantity"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!canEditLines}
                              value={line.orderedUnitPrice}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) =>
                                updateLine(index, { orderedUnitPrice: Math.max(0, Number(e.target.value)) })
                              }
                              aria-label="Order line unit price"
                              className="w-24 rounded border border-borderStrong bg-surface px-2 py-1 text-right font-mono tabular-nums text-ink-primary disabled:bg-elevated"
                            />
                          </td>
                          <td className="px-3 py-2 text-right">
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              disabled={!canEditLines}
                              value={line.lineDiscount}
                              onFocus={(e) => e.currentTarget.select()}
                              onChange={(e) =>
                                updateLine(index, { lineDiscount: Math.max(0, Number(e.target.value)) })
                              }
                              aria-label="Order line discount"
                              className="w-20 rounded border border-borderStrong bg-surface px-2 py-1 text-right font-mono tabular-nums text-ink-primary disabled:bg-elevated"
                            />
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-semibold tabular-nums text-ink-primary">
                            {formatCurrency(lineNet)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              disabled={!canEditLines}
                              onClick={() => removeLine(index)}
                              className="rounded p-1 text-status-danger hover:bg-status-danger/10 disabled:opacity-40"
                              aria-label="Remove order line"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Save / Update Order Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-ink-muted">
                {reservations.length > 0 ? (
                  <span>
                    Active stock reservations: <strong className="text-ink-primary">{reservations.length}</strong>
                  </span>
                ) : selectedOrder ? (
                  <span>No open stock reservations on this order.</span>
                ) : (
                  <span>Lines save into a new order with live stock checks.</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {selectedOrder && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setReservationTick((tick) => tick + 1)}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Refresh Reservations
                  </Button>
                )}
                {canEditLines && (
                  <Button
                    type="button"
                    variant="primary"
                    isLoading={saving}
                    onClick={() => void saveOrder()}
                  >
                    {isEditingPending ? 'Update Pending Order' : 'Save POS Order'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT SPLIT PANE: Product Catalog Quick-Add (Top) + Invoice Getting Ready (Bottom) */}
        <aside className="xl:col-span-5 space-y-4">
          {/* 1. Product Catalog Quick-Add */}
          <div className="rounded-lg border border-borderSubtle bg-surface p-4 shadow-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borderSubtle pb-2.5">
              <div>
                <h2 className="text-sm font-bold text-ink-primary">Product Catalog Quick-Add</h2>
                <p className="text-[11px] text-ink-muted">Filtered by the top search &amp; warehouse bar. Click to add.</p>
              </div>
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  className="text-[11px] font-medium text-pine hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>

            <div className="max-h-64 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2 pr-1">
              {loading ? (
                <p className="col-span-full py-4 text-center text-xs text-ink-muted">Loading catalog…</p>
              ) : activeProducts.length === 0 ? (
                <p className="col-span-full py-4 text-center text-xs text-ink-muted">
                  No active products match your search.
                </p>
              ) : (
                activeProducts.slice(0, 24).map((product) => {
                  const unitRate =
                    invoiceSeries === '00' ? product.defaultPurchasePrice : product.defaultSalesPrice;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={!canEditLines}
                      onClick={() => quickAddProduct(product)}
                      className="flex items-center justify-between gap-2 rounded-md border border-borderSubtle bg-elevated/60 px-3 py-2 text-left transition-colors hover:border-pine hover:bg-elevated disabled:opacity-50"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-ink-primary">{product.name}</p>
                        <p className="truncate font-mono text-[11px] text-ink-muted">
                          {product.productCode} · {formatCurrency(unitRate)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded bg-pine px-2 py-1 text-[11px] font-semibold text-ink-inverse">
                        + Add
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* 2. Invoice Getting Ready (Directly Below Product Catalog) */}
          <div className="rounded-lg border border-borderStrong bg-surface p-4 shadow-card space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borderSubtle pb-2.5">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-brass" />
                <h2 className="text-sm font-bold text-ink-primary">Invoice Getting Ready</h2>
              </div>
              <div className="flex items-center gap-1 rounded-md border border-borderSubtle bg-elevated p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setInvoiceSeries('01')}
                  className={`rounded px-2 py-0.5 ${
                    invoiceSeries === '01' ? 'bg-pine text-ink-inverse' : 'text-ink-secondary'
                  }`}
                >
                  01 Sale
                </button>
                <button
                  type="button"
                  onClick={() => setInvoiceSeries('00')}
                  className={`rounded px-2 py-0.5 ${
                    invoiceSeries === '00' ? 'bg-pine text-ink-inverse' : 'text-ink-secondary'
                  }`}
                >
                  00 Purchase
                </button>
              </div>
            </div>

            {/* Account & Terms Context */}
            <div className="rounded-md bg-elevated px-3 py-2 text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Account</span>
                <span className="font-semibold text-ink-primary">
                  {selectedAccount ? `${selectedAccount.accountCode} · ${selectedAccount.name}` : 'Not selected'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">Payment Terms</span>
                <span className="font-medium text-ink-primary">{paymentTerms}</span>
              </div>
              {selectedAccount && (
                <div className="flex items-center justify-between">
                  <span className="text-ink-muted">Credit Exposure / Limit</span>
                  <span className="font-mono tabular-nums text-ink-secondary">
                    {formatCurrency(selectedAccount.currentBalance)} / {formatCurrency(selectedAccount.creditLimit)}
                  </span>
                </div>
              )}
            </div>

            {/* Transporter, Bilty & Invoice Discount */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="block text-xs font-medium text-ink-secondary">
                Transporter
                <select
                  value={transporterAccountId}
                  onChange={(e) => setTransporterAccountId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-borderStrong bg-surface px-2.5 py-2 text-xs text-ink-primary"
                >
                  <option value="">None / Self</option>
                  {transporterAccounts.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.accountCode} · {tr.name}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Bilty / Dispatch #"
                value={biltyNumber}
                onChange={(e) => setBiltyNumber(e.target.value)}
                placeholder="Optional bilty #"
              />
              <Input
                label="Extra Discount"
                type="number"
                min="0"
                step="0.01"
                value={invoiceDiscount}
                onChange={(e) => setInvoiceDiscount(Math.max(0, Number(e.target.value)))}
              />
            </div>

            {/* Extra Charges (Bilty / Mazdoori / WHT / Kasar) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-secondary">Extra Charges</span>
                <div className="flex flex-wrap gap-1">
                  {CHARGE_PRESETS.map((preset) => (
                    <button
                      key={preset.chargeType}
                      type="button"
                      onClick={() => addChargePreset(preset)}
                      className="rounded border border-borderStrong bg-elevated px-2 py-0.5 text-[11px] font-medium text-ink-primary hover:border-pine"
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
                        onChange={(e) => updateCharge(ch.id, { chargeType: e.target.value })}
                        placeholder="Charge"
                        aria-label="Charge type"
                        className="col-span-4 rounded border border-borderStrong bg-surface px-2 py-1 text-ink-primary"
                      />
                      <select
                        value={ch.chargeDirection}
                        onChange={(e) =>
                          updateCharge(ch.id, { chargeDirection: e.target.value as ChargeDirection })
                        }
                        aria-label="Charge direction"
                        className="col-span-4 rounded border border-borderStrong bg-surface px-1.5 py-1 text-ink-primary"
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
                        onChange={(e) => updateCharge(ch.id, { amount: Math.max(0, Number(e.target.value)) })}
                        aria-label="Charge amount"
                        className="col-span-3 rounded border border-borderStrong bg-surface px-2 py-1 text-right font-mono tabular-nums text-ink-primary"
                      />
                      <button
                        type="button"
                        onClick={() => removeCharge(ch.id)}
                        aria-label="Remove charge"
                        className="col-span-1 flex justify-center text-status-danger hover:opacity-80"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <Input
              label="Invoice Notes"
              value={invoiceNotes}
              onChange={(e) => setInvoiceNotes(e.target.value)}
              placeholder="Counter remarks or dispatch note"
            />

            {/* Live Totals */}
            <div className="space-y-1.5 border-t border-borderSubtle pt-3 text-xs">
              <div className="flex justify-between text-ink-secondary">
                <span>Gross Subtotal</span>
                <span className="font-mono tabular-nums">{formatCurrency(grossSubtotal)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>Discount</span>
                <span className="font-mono tabular-nums">-{formatCurrency(totalDiscount)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>Charges Net</span>
                <span className="font-mono tabular-nums">
                  {chargesNetDelta >= 0 ? '+' : ''}
                  {formatCurrency(chargesNetDelta)}
                </span>
              </div>
              <div className="flex justify-between border-t border-borderSubtle pt-1.5 text-sm font-bold text-ink-primary">
                <span>Net Invoice Total</span>
                <span className="font-mono tabular-nums">{formatCurrency(netInvoiceTotal)}</span>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>{invoiceSeries === '00' ? 'Payment Out (Upfront)' : 'Payment In (Upfront Paid)'}</span>
                <span className="font-mono tabular-nums text-status-success">
                  {formatCurrency(effectiveUpfront)}
                </span>
              </div>
              <div className="flex justify-between font-semibold text-ink-primary">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums text-brass">{formatCurrency(balanceDue)}</span>
              </div>
            </div>

            {/* Issue / Open Linked Invoice Action */}
            <div className="pt-1">
              {linkedInvoice ? (
                <Button
                  type="button"
                  variant="brand"
                  className="w-full"
                  onClick={() => setPreviewInvoice(linkedInvoice)}
                >
                  <Printer className="h-4 w-4" />
                  Open Linked Invoice ({linkedInvoice.voucherSeries} · {linkedInvoice.invoiceNumber})
                </Button>
              ) : selectedOrder &&
                (selectedStatus === OrderStatus.Validated ||
                  selectedStatus === OrderStatus.Committed) ? (
                <Button
                  type="button"
                  variant="accent"
                  className="w-full"
                  isLoading={saving}
                  onClick={() => void issueInvoiceFromActiveOrder()}
                >
                  <FileText className="h-4 w-4" />
                  Issue Invoice ({invoiceSeries})
                </Button>
              ) : (
                <p className="rounded-md border border-borderSubtle bg-elevated px-3 py-2 text-center text-[11px] text-ink-muted">
                  {selectedOrder
                    ? 'Approve this pending order to unlock direct invoice issuance.'
                    : 'Save the POS order first, then issue or open its invoice.'}
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* HORIZONTAL ORDERS QUEUE BELOW */}
      <section className="rounded-lg border border-borderSubtle bg-surface p-4 shadow-card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-ink-primary">Orders Queue</h2>
            <p className="text-xs text-ink-muted">
              Scan and click any order horizontally to load its lines, reservations, and linked invoice.
            </p>
          </div>
          <div className="w-full sm:w-72">
            <Input
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder="Filter queue by order code, customer, status..."
              aria-label="Filter orders queue"
            />
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-ink-muted">Loading orders queue…</p>
        ) : filteredQueueOrders.length === 0 ? (
          <p className="py-6 text-center text-xs text-ink-muted">No orders match the current filter.</p>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-2">
            {filteredQueueOrders.map((order) => {
              const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED);
              const isSelected = selectedOrder?.id === order.id;
              const orderInvoice = invoiceByOrderId.get(order.id);
              const customer = accountMap.get(order.accountId);
              return (
                <div
                  key={order.id}
                  onClick={() => void selectOrderFromQueue(order)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      void selectOrderFromQueue(order);
                    }
                  }}
                  className={`w-72 shrink-0 cursor-pointer rounded-md border p-3 transition-colors space-y-2 ${
                    isSelected
                      ? 'border-pine bg-elevated ring-1 ring-pine/30'
                      : 'border-borderSubtle bg-surface hover:border-borderStrong hover:bg-elevated/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-ink-primary">{order.orderCode}</span>
                    <StatusPill label={status ?? 'Unknown'} tone={statusTone(status)} />
                  </div>
                  <div className="text-xs">
                    <p className="truncate font-medium text-ink-primary">
                      {customer?.name ?? 'Unknown customer'}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {order.items.length} line{order.items.length === 1 ? '' : 's'} ·{' '}
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center justify-between border-t border-borderSubtle pt-2 text-xs">
                    <span className="font-mono font-bold tabular-nums text-ink-primary">
                      {formatCurrency(order.totalAmount)}
                    </span>
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="Inspect order"
                        aria-label={`Inspect ${order.orderCode}`}
                        onClick={() => {
                          void selectOrderFromQueue(order);
                          setInspectOrder(order);
                        }}
                        className="rounded p-1 text-ink-secondary hover:bg-surface hover:text-ink-primary"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {orderInvoice && (
                        <button
                          type="button"
                          title={`Open invoice ${orderInvoice.invoiceNumber}`}
                          aria-label={`Preview invoice ${orderInvoice.invoiceNumber}`}
                          onClick={() => setPreviewInvoice(orderInvoice)}
                          className="rounded p-1 text-brass hover:bg-surface"
                        >
                          <Printer className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {status === OrderStatus.PendingApproval &&
                        hasPermission(APP_PERMISSIONS.ORDERS_APPROVE) && (
                          <button
                            type="button"
                            title="Approve order"
                            aria-label={`Approve ${order.orderCode}`}
                            disabled={saving}
                            onClick={() => void runLifecycle(order, 'approve')}
                            className="rounded p-1 text-status-success hover:bg-surface disabled:opacity-40"
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                        )}
                      {status === OrderStatus.PendingApproval &&
                        hasPermission(APP_PERMISSIONS.ORDERS_DELETE) && (
                          <button
                            type="button"
                            title="Delete order"
                            aria-label={`Delete ${order.orderCode}`}
                            disabled={saving}
                            onClick={() => void runLifecycle(order, 'delete')}
                            className="rounded p-1 text-status-danger hover:bg-surface disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Order Inspection Modal */}
      <Modal
        isOpen={Boolean(inspectOrder)}
        onClose={() => setInspectOrder(null)}
        title={inspectOrder ? `Order ${inspectOrder.orderCode}` : 'Order inspection'}
        description="Order metadata, line items, and stock reservations."
        maxWidth="lg"
      >
        {inspectOrder && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 rounded-md bg-elevated p-3">
              <div>
                <span className="text-ink-muted">Customer</span>
                <p className="font-semibold text-ink-primary">
                  {accountMap.get(inspectOrder.accountId)?.name ?? 'Unknown customer'}
                </p>
              </div>
              <div>
                <span className="text-ink-muted">Status</span>
                <p className="font-semibold text-ink-primary">
                  {normalizeEnumValue(inspectOrder.orderStatus, ORDER_STATUSES_ORDERED) ?? 'Unknown'}
                </p>
              </div>
              <div>
                <span className="text-ink-muted">Payment Terms</span>
                <p className="font-semibold text-ink-primary">
                  {normalizeEnumValue(inspectOrder.paymentTerms, PAYMENT_TERMS_ORDERED) ??
                    inspectOrder.paymentTerms}
                </p>
              </div>
              <div>
                <span className="text-ink-muted">Total / Upfront</span>
                <p className="font-mono font-semibold tabular-nums text-ink-primary">
                  {formatCurrency(inspectOrder.totalAmount)} /{' '}
                  {formatCurrency(inspectOrder.upfrontPaidAmount)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-bold text-ink-primary">Order Lines</h4>
              <ul className="divide-y divide-borderSubtle rounded-md border border-borderSubtle">
                {inspectOrder.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between px-3 py-2">
                    <span>
                      {productMap.get(item.productId)?.name ?? 'Unknown product'} ×{' '}
                      {item.orderedQuantity}
                    </span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(item.totalPrice)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="mb-2 font-bold text-ink-primary">Stock Reservations</h4>
              {reservations.length === 0 ? (
                <p className="text-ink-muted">No stock reservations recorded for this order.</p>
              ) : (
                <ul className="divide-y divide-borderSubtle rounded-md border border-borderSubtle">
                  {reservations.map((res) => (
                    <li key={res.id} className="flex items-center justify-between px-3 py-2">
                      <span>
                        {res.status.replace(/_/g, ' ')} · {res.openReservedQuantity} open
                      </span>
                      <span className="font-mono tabular-nums">{res.reservedQuantity} reserved</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Linked Invoice Preview Modal (Thermal 80mm / A4) */}
      <InvoicePrintPreviewModal
        invoice={previewInvoice}
        accountName={
          (previewInvoice ? accountMap.get(previewInvoice.accountId)?.name : undefined) ??
          'Customer'
        }
        productNames={productNameMap}
        onClose={() => setPreviewInvoice(null)}
      />

      {/* Quick Inline Customer / Seller Modal */}
      <QuickAccountModal
        isOpen={quickAccountOpen}
        onClose={() => setQuickAccountOpen(false)}
        existingAccounts={accounts}
        defaultType={invoiceSeries === '00' ? AccountType.Supplier : AccountType.Customer}
        onCreated={(created) => {
          setAccounts((curr) => [created, ...curr]);
          setAccountId(created.id);
        }}
      />
    </div>
  );
};
