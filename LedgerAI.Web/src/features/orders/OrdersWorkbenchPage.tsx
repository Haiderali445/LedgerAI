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
import { ordersApi } from '@/core/api/endpoints/ordersApi';
import { AccountType, ORDER_STATUSES_ORDERED, PaymentTerms, normalizeEnumValue } from '@/types/enums';
import type { AccountDto, CreateOrderItemDto, OrderDto, ProductDto, StockReservationDto, WarehouseDto } from '@/types/api.types';
import { formatCurrency } from '@/lib/formatCurrency';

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

  const refreshOrders = useCallback(async () => {
    setOrders(await ordersApi.list());
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextAccounts, nextProducts, nextWarehouses, nextOrders] = await Promise.all([
        accountsApi.list({ accountType: AccountType.Customer }),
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
  }, [selectedOrder?.id]);

  const filteredOrders = useMemo(() => orders.filter((order) => {
    const account = accounts.find((item) => item.id === order.accountId);
    return `${order.orderCode} ${account?.name ?? ''} ${normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) ?? order.orderStatus}`
      .toLowerCase().includes(query.toLowerCase());
  }), [orders, accounts, query]);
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
        await ordersApi.updatePending(editingId, { paymentTerms, upfrontPaidAmount, items });
        setNotice('Pending order updated.');
      } else {
        const result = await ordersApi.create({ accountId, paymentTerms, upfrontPaidAmount, items });
        setSelectedOrder(result.order);
        setNotice(`Order ${result.order.orderCode} created.`);
      }
      await refreshOrders();
      setShowForm(false);
    } catch (saveError) {
      setError(errorText(saveError));
    } finally {
      setSaving(false);
    }
  };

  const runLifecycle = async (order: OrderDto, action: 'approve' | 'reject' | 'cancel' | 'delete') => {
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
      setNotice(`Order ${order.orderCode} ${completedAction}.`);
      if (action === 'delete') setSelectedOrder(null);
      else {
        const updated = await ordersApi.getById(order.id);
        setSelectedOrder(updated);
      }
      await refreshOrders();
    } catch (lifecycleError) {
      setError(errorText(lifecycleError));
    } finally {
      setSaving(false);
    }
  };

  const updateLine = (index: number, patch: Partial<CreateOrderItemDto>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  };

  return (
    <WorkbenchLayout
      entryStrip={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search order code or customer..." aria-label="Search orders" />
          <Button type="button" onClick={beginCreate}>+ Create Order</Button>
        </div>
      }
      mainGrid={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {showForm && (
            <form onSubmit={saveOrder} className="space-y-4 rounded-lg border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between"><h2 className="text-sm font-bold">{editingId ? 'Edit pending order' : 'Create order'}</h2><Button type="button" variant="outline" size="sm" onClick={() => setShowForm(false)}>Close</Button></div>
              {!editingId && <label className="block max-w-md text-xs font-medium">Customer account<select required value={accountId} onChange={(event) => setAccountId(event.target.value)} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select customer</option>{accounts.map((account) => <option key={account.id} value={account.id}>{account.accountCode} · {account.name}</option>)}</select></label>}
              <div className="flex flex-wrap gap-2">
                {Object.values(PaymentTerms).map((term) => <button key={term} type="button" aria-pressed={paymentTerms === term} onClick={() => setPaymentTerms(term)} className={`rounded-md border px-3 py-1.5 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#113829] ${paymentTerms === term ? 'border-[#113829] bg-[#113829] text-white' : 'border-stone-300 bg-white text-stone-700'}`}>{term}</button>)}
                <Input label="Upfront paid" type="number" min="0" step="0.01" value={upfrontPaidAmount} onChange={(event) => setUpfrontPaidAmount(Number(event.target.value))} className="max-w-40" />
              </div>
              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={index} className="grid gap-3 rounded-md bg-[#F7F6F2] p-3 sm:grid-cols-2 lg:grid-cols-5">
                    <label className="text-xs font-medium">Product<select required value={item.productId} onChange={(event) => { const product = products.find((candidate) => candidate.id === event.target.value); updateLine(index, { productId: event.target.value, orderedUnitId: product?.baseUnitId ?? '', orderedUnitPrice: product?.defaultSalesPrice ?? 0 }); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"><option value="">Select</option>{products.filter((product) => product.isActive).map((product) => <option key={product.id} value={product.id}>{product.productCode} · {product.name}</option>)}</select></label>
                    <label className="text-xs font-medium">Warehouse<select required value={item.warehouseId} onChange={(event) => updateLine(index, { warehouseId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-2 py-2 text-sm"><option value="">Select</option>{warehouses.filter((warehouse) => warehouse.isActive).map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select></label>
                    <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={item.orderedQuantity} onChange={(event) => updateLine(index, { orderedQuantity: Number(event.target.value) })} />
                    <Input label="Unit price" type="number" min="0" step="0.01" required value={item.orderedUnitPrice} onChange={(event) => updateLine(index, { orderedUnitPrice: Number(event.target.value) })} />
                    <div className="flex items-end justify-end"><Button type="button" variant="outline" disabled={items.length === 1} onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove line</Button></div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button type="button" variant="outline" onClick={() => setItems((current) => [...current, makeLine(products[0], warehouses[0]?.id)])}>Add line</Button>
                <div className="flex items-center gap-4"><span className="text-sm font-semibold">Total {formatCurrency(totalAmount)}</span><Button type="submit" isLoading={saving}>{editingId ? 'Save order' : 'Create order'}</Button></div>
              </div>
            </form>
          )}
          {loading ? <p role="status" className="py-8 text-center text-sm text-stone-600">Loading orders…</p> : (
            <DataTableShell columns={[{ key: 'orderCode', header: 'Order', mono: true }, { key: 'account', header: 'Customer' }, { key: 'createdAt', header: 'Created' }, { key: 'orderStatus', header: 'Status' }, { key: 'totalAmount', header: 'Total', align: 'right', mono: true }, { key: 'actions', header: 'Actions' }]} emptyMessage="No orders match the search.">
              {filteredOrders.map((order) => {
                const status = normalizeEnumValue(order.orderStatus, ORDER_STATUSES_ORDERED) ?? String(order.orderStatus);
                const selected = selectedOrder?.id === order.id;
                return <tr key={order.id} className={selected ? 'bg-emerald-50' : undefined}>
                  <td className="px-3 py-2"><button type="button" className="font-mono font-semibold text-emerald-900 underline" onClick={() => setSelectedOrder(order)}>{order.orderCode}</button></td>
                  <td className="px-3 py-2">{accounts.find((account) => account.id === order.accountId)?.name ?? order.accountId}</td>
                  <td className="px-3 py-2">{new Date(order.createdAt).toLocaleString()}</td>
                  <td className="px-3 py-2"><StatusPill label={status} tone={status === 'Committed' ? 'success' : status === 'Rejected' || status === 'Cancelled' ? 'warning' : 'neutral'} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(order.totalAmount)}</td>
                  <td className="px-3 py-2"><div className="flex flex-wrap gap-2">
                    {(status === 'PendingApproval' || status === 'Validated') && <button type="button" className="text-emerald-900 underline" disabled={saving} onClick={() => void runLifecycle(order, 'approve')}>Approve</button>}
                    {status === 'PendingApproval' && <button type="button" className="text-amber-900 underline" disabled={saving} onClick={() => void runLifecycle(order, 'reject')}>Reject</button>}
                    {(status === 'PendingApproval' || status === 'Validated') && <button type="button" className="text-red-800 underline" disabled={saving} onClick={() => void runLifecycle(order, 'cancel')}>Cancel</button>}
                    {status === 'PendingApproval' && <button type="button" className="text-blue-900 underline" onClick={() => beginEdit(order)}>Edit</button>}
                    {status === 'PendingApproval' && <button type="button" className="text-red-800 underline" disabled={saving} onClick={() => void runLifecycle(order, 'delete')}>Delete</button>}
                  </div></td>
                </tr>;
              })}
            </DataTableShell>
          )}
        </div>
      }
      summaryPanel={
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-borderSubtle pb-3"><h2 className="text-sm font-bold text-ink-primary">Order detail</h2><StatusPill label={selectedOrder ? normalizeEnumValue(selectedOrder.orderStatus, ORDER_STATUSES_ORDERED) ?? String(selectedOrder.orderStatus) : 'Select an order'} /></div>
          {!selectedOrder ? <p className="text-xs text-ink-muted">Choose an order to inspect lines and stock reservations.</p> : <>
            <p className="font-mono text-xs font-semibold">{selectedOrder.orderCode}</p>
            <p className="text-xs text-ink-muted">{accounts.find((account) => account.id === selectedOrder.accountId)?.name ?? selectedOrder.accountId}</p>
            <p className="text-xs">Payment terms: <strong>{normalizeEnumValue(selectedOrder.paymentTerms, Object.values(PaymentTerms)) ?? selectedOrder.paymentTerms}</strong></p>
            <p className="text-xs">Total: <strong>{formatCurrency(selectedOrder.totalAmount)}</strong></p>
            <div className="border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Order lines</h3><ul className="mt-2 space-y-2 text-[10px]">{selectedOrder.items.map((item) => <li key={item.id} className="flex justify-between gap-2"><span>{products.find((product) => product.id === item.productId)?.name ?? item.productId} × {item.orderedQuantity}</span><span>{formatCurrency(item.totalPrice)}</span></li>)}</ul></div>
            <div className="border-t border-borderSubtle pt-3"><h3 className="text-xs font-bold">Stock reservations</h3>{reservations.length ? <ul className="mt-2 space-y-2 text-[10px]">{reservations.map((reservation) => <li key={reservation.id} className="flex justify-between gap-2"><span>{reservation.status} · {reservation.openReservedQuantity} open</span><span className="font-mono">{reservation.batchId.slice(0, 8)}</span></li>)}</ul> : <p className="mt-2 text-[10px] text-ink-muted">No stock reservations.</p>}</div>
          </>}
        </div>
      }
    />
  );
};
