import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Ban, Check, Eye, Pencil, Plus, Trash2, XCircle } from 'lucide-react';
import { ROUTES } from '@/constants/routes';
import { toast } from '@/core/feedback/toastStore';
import { QuickAccountModal } from '@/features/accounts/QuickAccountModal';
import { WorkbenchLayout } from '@/app/layouts/WorkbenchLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { StatusPill } from '@/components/feedback/StatusPill';
import { LoadingState } from '@/components/feedback/LoadingState';
import { ApiClientError } from '@/core/api/apiClient';
import { accountsApi } from '@/core/api/endpoints/accountsApi';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { ACCOUNT_TYPES_ORDERED, AccountType, ORDER_STATUSES_ORDERED, OrderStatus, PAYMENT_TERMS_ORDERED, PaymentTerms, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, CreateOrderItemDto, OrderDto, ProductDto, StockReservationDto, WarehouseDto } from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';
import { enumToNumber } from '@/lib/enumSerialization';
import { APP_PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/core/auth/authStore';

const errorText = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The order request failed. Please try again.';
const makeLine = (product?: ProductDto, warehouseId = ''): CreateOrderItemDto => ({
  productId: product?.id ?? '',
  warehouseId,
  batchId: null,
  orderedUnitId: product?.baseUnitId ?? '',
  orderedQuantity: 1,
  orderedUnitPrice: product?.defaultSalesPrice ?? 0,
});

export const OrdersWorkbenchPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedOrderId = searchParams.get('orderId');

  const [accounts, setAccounts] = useState<AccountDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [orders, setOrders] = useState<OrderDto[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderDto | null>(null);
  const [reservations, setReservations] = useState<StockReservationDto[]>([]);
  const [accountId, setAccountId] = useState('');
  const [paymentTerms, setPaymentTerms] = useState<PaymentTerms>(PaymentTerms.Credit);
  const [upfrontPaidAmount, setUpfrontPaidAmount] = useState(0);
  const [items, setItems] = useState<CreateOrderItemDto[]>([]);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reservationRefresh, setReservationRefresh] = useState(0);
  const [quickAccountOpen, setQuickAccountOpen] = useState(false);
  const { hasPermission } = useAuth();

  const refreshOrders = useCallback(async () => {
    setOrders(await ordersApi.list());
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextAccounts, nextProducts, nextWarehouses, nextOrders] = await Promise.all([
        accountsApi.list({ accountType: enumToNumber(AccountType.Customer, ACCOUNT_TYPES_ORDERED) }),
        catalogApi.listProducts(),
        inventoryApi.listWarehouses(),
        ordersApi.list(),
      ]);
      setAccounts(nextAccounts);
      setProducts(nextProducts);
      setWarehouses(nextWarehouses);
      setOrders(nextOrders);
      setAccountId((current) => current || nextAccounts[0]?.id || '');
      setItems((current) => current.length ? current : [makeLine(nextProducts[0], nextWarehouses[0]?.id)]);
    } catch (loadError) {
      setError(errorText(loadError));
    } finally {
      setLoading(false);
    }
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
    ordersApi.getReservations(selectedOrder.id)
      .then((items) => { if (!cancelled) setReservations(items); })
      .catch((loadError: unknown) => { if (!cancelled) setError(errorText(loadError)); });
    return () => { cancelled = true; };
  }, [selectedOrder?.id, reservationRefresh]);

  const selectOrder = useCallback((order: OrderDto | null) => {
    setSelectedOrder(order);
    if (order) {
      setReservationRefresh((value) => value + 1);
      setSearchParams({ orderId: order.id }, { replace: true });
    } else if (searchParams.has('orderId')) {
      const next = new URLSearchParams(searchParams);
      next.delete('orderId');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!requestedOrderId || orders.length === 0) return;
    if (selectedOrder?.id === requestedOrderId) return;
    const match = orders.find((o) => o.id === requestedOrderId);
    if (match) {
      setSelectedOrder(match);
      setReservationRefresh((value) => value + 1);
    }
  }, [requestedOrderId, orders, selectedOrder?.id]);

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const account = accounts.find((item) => item.id === order.accountId);
    return `${order.orderCode} ${account?.name ?? ''} ${normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) ?? order.orderStatus}`
      .toLowerCase().includes(query.toLowerCase());
  }), [orders, accounts, query]);

  const orderKpis = useMemo(() => {
    let pending = 0;
    let validated = 0;
    let grossValue = 0;
    for (const order of orders) {
      const st = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED);
      if (st === OrderStatus.PendingApproval) pending += 1;
      if (st === OrderStatus.Validated) validated += 1;
      grossValue += order.totalAmount;
    }
    return { total: orders.length, pending, validated, grossValue };
  }, [orders]);
  const totalAmount = items.reduce((total, item) => total + item.orderedQuantity * item.orderedUnitPrice, 0);

  const beginCreate = () => {
    setEditingId(null);
    setSelectedOrder(null);
    setAccountId(accounts[0]?.id ?? '');
    setPaymentTerms(PaymentTerms.Credit);
    setUpfrontPaidAmount(0);
    setItems([makeLine(products[0], warehouses[0]?.id)]);
    setShowForm(true);
    setError(null);
  };

  const beginEdit = (order: OrderDto) => {
    setSelectedOrder(order);
    setEditingId(order.id);
    setPaymentTerms(normalizeEnumValue(order.paymentTerms, Object.values(PaymentTerms)) ?? PaymentTerms.Credit);
    setUpfrontPaidAmount(order.upfrontPaidAmount);
    setItems(order.items.map((item) => ({
      productId: item.productId,
      warehouseId: item.warehouseId,
      batchId: item.batchId ?? null,
      orderedUnitId: item.orderedUnitId,
      orderedQuantity: item.orderedQuantity,
      orderedUnitPrice: item.orderedUnitPrice,
    })));
    setShowForm(true);
  };

  const saveOrder = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        const result = await ordersApi.updatePending(editingId, { paymentTerms: enumToNumber(paymentTerms, PAYMENT_TERMS_ORDERED), upfrontPaidAmount, items });
        setSelectedOrder(result.order);
        setNotice('Pending order updated.');
        toast.success('Pending order updated.');
        setReservationRefresh((value) => value + 1);
      } else {
        const result = await ordersApi.create({ accountId, paymentTerms: enumToNumber(paymentTerms, PAYMENT_TERMS_ORDERED), upfrontPaidAmount, items });
        setSelectedOrder(result.order);
        const msg = `Order ${result.order.orderCode} created.`;
        setNotice(msg);
        toast.success(msg);
      }
      await refreshOrders();
      setShowForm(false);
    } catch (saveError) {
      const msg = errorText(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const runLifecycle = async (order: OrderDto, action: 'approve' | 'reject' | 'cancel' | 'delete') => {
    const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED);
    if (action === 'approve' && status !== 'PendingApproval') return;
    if (action === 'reject' && status !== 'PendingApproval') return;
    if (action === 'cancel' && status !== 'PendingApproval' && status !== 'Validated') return;
    if (action === 'delete' && status !== 'PendingApproval') return;
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} order ${order.orderCode}?`)) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (action === 'approve') await ordersApi.approve(order.id);
      else if (action === 'reject') await ordersApi.reject(order.id, { reason: 'Rejected from order workbench.' });
      else if (action === 'cancel') await ordersApi.cancel(order.id, { reason: 'Cancelled from order workbench.' });
      else await ordersApi.remove(order.id);
      const completedAction = action === 'approve' ? 'approved' :
        action === 'reject' ? 'rejected' :
          action === 'cancel' ? 'cancelled' : 'deleted';
      const msg = `Order ${order.orderCode} ${completedAction}.`;
      setNotice(msg);
      toast.success(msg);
      if (action === 'delete') setSelectedOrder(null);
      else {
        const updated = await ordersApi.getById(order.id);
        setSelectedOrder(updated);
        setReservationRefresh((value) => value + 1);
      }
      await refreshOrders();
    } catch (lifecycleError) {
      const msg = errorText(lifecycleError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const updateLine = (index: number, patch: Partial<CreateOrderItemDto>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  };

  return (
    <>
      <WorkbenchLayout
      entryStrip={
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Total Orders</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{orderKpis.total}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Pending Approval</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-brass">{orderKpis.pending}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Ready to Invoice</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-status-success">{orderKpis.validated}</p>
            </div>
            <div className="rounded-md border border-borderSubtle bg-elevated px-3 py-2">
              <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Gross Value</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{formatCurrency(orderKpis.grossValue)}</p>
            </div>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order code or customer..." aria-label="Search orders" />
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={() => navigate(selectedOrder ? `${ROUTES.APP.POS}?orderId=${selectedOrder.id}` : ROUTES.APP.POS)}>
                <ArrowUpRight className="h-4 w-4" />
                Open in POS
              </Button>
              <Button type="button" onClick={() => (showForm && !editingId ? setShowForm(false) : beginCreate())}>
                {showForm && !editingId ? 'Close Form' : '+ Create Order'}
              </Button>
            </div>
          </div>
        </div>
      }
      mainGrid={
        <div className="space-y-4">
          {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void loadData()}>Retry</Button></div>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {showForm && (
            <form onSubmit={saveOrder} className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between"><h2 className="text-sm font-bold">{editingId ? 'Edit pending order' : 'Create order'}</h2><Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>Close</Button></div>
              {!editingId && (
                <div className="max-w-md space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">Customer account</span>
                    <button
                      type="button"
                      onClick={() => setQuickAccountOpen(true)}
                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-pine hover:underline"
                    >
                      <Plus className="h-3 w-3" /> Quick Customer
                    </button>
                  </div>
                  <select required value={accountId} onChange={(event) => setAccountId(event.target.value)} className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select customer</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.accountCode} · {account.name}</option>)}</select>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {Object.values(PaymentTerms).map((term) => <button key={term} type="button" aria-pressed={paymentTerms === term} onClick={() => setPaymentTerms(term)} className={`rounded-md border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] ${paymentTerms === term ? 'border-[#113829] bg-[#113829] text-white' : 'border-stone-300 bg-white text-stone-700'}`}>{term}</button>)}
                <Input label="Upfront paid" type="number" min="0" step="0.01" value={upfrontPaidAmount} onChange={(event) => setUpfrontPaidAmount(Number(event.target.value))} className="max-w-40" />
              </div>
              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={index} className="grid gap-3 rounded-md bg-[#F7F6F2] p-3 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="text-xs font-medium">Product<select required value={item.productId} onChange={(event) => { const product = products.find((candidate) => candidate.id === event.target.value); updateLine(index, { productId: event.target.value, orderedUnitId: product?.baseUnitId ?? '', orderedUnitPrice: product?.defaultSalesPrice ?? 0 }); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"><option value="">Select</option>                    {products.filter((product) => product.isActive).map((product) => <option key={product.id} value={product.id}>{product.productCode} · {product.name}</option>)}</select></label>
                    <label className="text-xs font-medium">Warehouse<select required value={item.warehouseId} onChange={(event) => updateLine(index, { warehouseId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"><option value="">Select</option>{warehouses.filter((warehouse) => warehouse.isActive).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
                    <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={item.orderedQuantity} onChange={(event) => updateLine(index, { orderedQuantity: Number(event.target.value) })} />
                    <Input label="Unit price" type="number" min="0" step="0.01" required value={item.orderedUnitPrice} onChange={(event) => updateLine(index, { orderedUnitPrice: Number(event.target.value) })} />
                    <div className="flex items-end justify-between gap-2"><span className="pb-2 text-xs font-semibold tabular-nums">{formatCurrency(item.orderedQuantity * item.orderedUnitPrice)}</span><button type="button" title="Remove line" aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="mb-1 rounded p-1.5 text-status-danger hover:bg-status-danger/10 disabled:opacity-40"><Trash2 className="h-4 w-4" /></button></div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setItems((current) => {
                      const usedIds = new Set(current.map((line) => line.productId));
                      const nextProduct = products.find((p) => p.isActive && !usedIds.has(p.id));
                      return [...current, makeLine(nextProduct, warehouses[0]?.id)];
                    })
                  }
                >
                  Add line
                </Button>
                <div className="flex items-center gap-4"><span className="text-sm font-semibold">Total {formatCurrency(totalAmount)}</span><Button type="submit" isLoading={saving}>{editingId ? 'Save order' : 'Create order'}</Button></div>
              </div>
            </form>
          )}
          {loading ? <LoadingState label="Loading orders…" /> : (
            <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'orderCode', header: 'Order', mono: true }, { key: 'account', header: 'Customer' }, { key: 'createdAt', header: 'Created' }, { key: 'orderStatus', header: 'Status' }, { key: 'totalAmount', header: 'Total', align: 'right', mono: true }, { key: 'actions', header: 'Actions', align: 'right' }]} emptyMessage="No orders match the search.">
              {filteredOrders.map((order) => {
                const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) ?? 'Unknown status';
                const selected = selectedOrder?.id === order.id;
                return <tr key={order.id} className={selected ? 'bg-elevated' : undefined}>
                  <td className="px-3 py-2"><input type="checkbox" checked={selected} onChange={() => selectOrder(selected ? null : order)} aria-label={`Select order ${order.orderCode}`} className="h-4 w-4 accent-pine" /></td>
                  <td className="px-3 py-2"><button type="button" className="font-mono font-semibold text-emerald-900 underline" onClick={() => selectOrder(order)}>{order.orderCode}</button></td>
                  <td className="px-3 py-2">{accounts.find((account) => account.id === order.accountId)?.name ?? 'Unknown customer'}</td>
                  <td className="px-3 py-2">{new Date(order.createdAt).toLocaleString()}</td>
                  <td className="px-3 py-2"><StatusPill label={status} tone={status === 'Committed' ? 'success' : status === 'Rejected' || status === 'Cancelled' ? 'warning' : 'neutral'} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(order.totalAmount)}</td>
                  <td className="px-3 py-2 text-right"><div className="inline-flex items-center gap-1">
                    <button type="button" title="Inspect order" aria-label={`Inspect ${order.orderCode}`} className="rounded p-1 text-ink-secondary hover:bg-elevated hover:text-ink-primary" onClick={() => selectOrder(order)}><Eye className="h-4 w-4" /></button>
                    {status === 'PendingApproval' && hasPermission(APP_PERMISSIONS.ORDERS_APPROVE) && <button type="button" title="Approve order" aria-label={`Approve ${order.orderCode}`} className="rounded p-1 text-status-success hover:bg-elevated disabled:opacity-40" disabled={saving} onClick={() => void runLifecycle(order, 'approve')}><Check className="h-4 w-4" /></button>}
                    {status === 'PendingApproval' && hasPermission(APP_PERMISSIONS.ORDERS_REJECT) && <button type="button" title="Reject order" aria-label={`Reject ${order.orderCode}`} className="rounded p-1 text-brass hover:bg-elevated disabled:opacity-40" disabled={saving} onClick={() => void runLifecycle(order, 'reject')}><XCircle className="h-4 w-4" /></button>}
                    {(status === 'PendingApproval' || status === 'Validated') && hasPermission(APP_PERMISSIONS.ORDERS_CANCEL) && <button type="button" title="Cancel order" aria-label={`Cancel ${order.orderCode}`} className="rounded p-1 text-status-danger hover:bg-elevated disabled:opacity-40" disabled={saving} onClick={() => void runLifecycle(order, 'cancel')}><Ban className="h-4 w-4" /></button>}
                    {status === 'PendingApproval' && <button type="button" title="Edit order" aria-label={`Edit ${order.orderCode}`} className="rounded p-1 text-pine hover:bg-elevated disabled:opacity-40" disabled={saving} onClick={() => beginEdit(order)}><Pencil className="h-4 w-4" /></button>}
                    {status === 'PendingApproval' && hasPermission(APP_PERMISSIONS.ORDERS_DELETE) && <button type="button" title="Delete order" aria-label={`Delete ${order.orderCode}`} className="rounded p-1 text-status-danger hover:bg-elevated disabled:opacity-40" disabled={saving} onClick={() => void runLifecycle(order, 'delete')}><Trash2 className="h-4 w-4" /></button>}
                  </div></td>
                </tr>;
              })}
            </DataTableShell>
          )}
        </div>
      }
      summaryPanel={
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-borderSubtle pb-3">
            <h2 className="text-sm font-bold text-ink-primary">Order detail</h2>
            <div className="flex items-center gap-2">
              <StatusPill label={selectedOrder ? normalizeEnumValue(selectedOrder.orderStatus, ORDER_STATUSES_ORDERED) ?? 'Unknown status' : 'Select an order'} />
              {selectedOrder && (
                <button type="button" onClick={() => selectOrder(null)} className="text-[11px] font-medium text-ink-muted underline hover:text-ink-primary">
                  Clear
                </button>
              )}
            </div>
          </div>
          {!selectedOrder ? <p className="text-xs text-ink-muted">Choose an order to inspect lines, metadata, and stock reservations.</p> : <>
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-xs font-semibold">{selectedOrder.orderCode}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => navigate(`${ROUTES.APP.POS}?orderId=${selectedOrder.id}`)}>
                <ArrowUpRight className="h-3.5 w-3.5" />
                Open in POS
              </Button>
            </div>
            <p className="text-xs text-ink-muted">{accounts.find((account) => account.id === selectedOrder.accountId)?.name ?? 'Unknown customer'}</p>
            <div className="grid grid-cols-2 gap-2 rounded-md bg-elevated p-2.5 text-xs">
              <div><span className="text-ink-muted">Created</span><p className="font-medium">{new Date(selectedOrder.createdAt).toLocaleString()}</p></div>
              <div><span className="text-ink-muted">Terms</span><p className="font-medium">{normalizeEnumValue(selectedOrder.paymentTerms, PAYMENT_TERMS_ORDERED) ?? selectedOrder.paymentTerms}</p></div>
              <div><span className="text-ink-muted">Total</span><p className="font-mono font-semibold tabular-nums">{formatCurrency(selectedOrder.totalAmount)}</p></div>
              <div><span className="text-ink-muted">Upfront Paid</span><p className="font-mono font-semibold tabular-nums">{formatCurrency(selectedOrder.upfrontPaidAmount)}</p></div>
              {selectedOrder.aiConfidenceScore != null && (
                <div><span className="text-ink-muted">AI Confidence</span><p className="font-mono font-semibold">{Math.round(selectedOrder.aiConfidenceScore * 100)}%</p></div>
              )}
              {selectedOrder.requiresApproval && (
                <div className="col-span-2 text-status-warning">Approval required{selectedOrder.approvalReason ? `: ${selectedOrder.approvalReason}` : ''}</div>
              )}
            </div>
            <div className="border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Order lines</h3><ul className="mt-2 space-y-2 text-[10px]">{selectedOrder.items.map((item) => <li key={item.id} className="flex justify-between gap-2"><span>{products.find((product) => product.id === item.productId)?.name ?? 'Unknown product'} × {item.orderedQuantity}</span><span className="font-mono tabular-nums">{formatCurrency(item.totalPrice)}</span></li>)}</ul></div>
            <div className="border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Stock reservations</h3>{reservations.length ? <ul className="mt-2 space-y-2 text-[10px]">{reservations.map((reservation) => <li key={reservation.id} className="flex justify-between gap-2"><span>{reservation.status.replace(/_/g, ' ')} · {reservation.openReservedQuantity} open</span><span className="font-mono tabular-nums">{reservation.reservedQuantity} reserved</span></li>)}</ul> : <p className="mt-2 text-[10px] text-ink-muted">No stock reservations.</p>}</div>
          </>}
        </div>
      }
    />
      <QuickAccountModal
        isOpen={quickAccountOpen}
        onClose={() => setQuickAccountOpen(false)}
        existingAccounts={accounts}
        onCreated={(created) => {
          setAccounts((curr) => [created, ...curr]);
          setAccountId(created.id);
        }}
      />
    </>
  );
};
