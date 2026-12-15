import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Eye, Pencil } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/feedback/StatusPill';
import { LoadingState } from '@/components/feedback/LoadingState';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import type {
  CreateStockBatchDto,
  CreateUpdateWarehouseDto,
  ProductDto,
  RecordStockMovementDto,
  StockAdjustmentDto,
  StockBatchDto,
  StockItemDto,
  StockMovementDto,
  StockTransferDto,
  UpdateStockBatchDto,
  WarehouseDto,
} from '@/types/api.types';
import { StockMovementType, STOCK_MOVEMENT_TYPES_ORDERED, normalizeEnumValue } from '@/types/enums';
import { enumToNumber } from '@/lib/enumSerialization';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';

export type InventorySection = 'batches' | 'stock' | 'movements' | 'warehouses';
type InventoryAction = 'adjust' | 'transfer' | 'record';

const emptyWarehouse = (): CreateUpdateWarehouseDto => ({ warehouseCode: '', name: '', address: '', isActive: true });
const emptyBatch = (batchCode = ''): CreateStockBatchDto => ({
  warehouseId: '',
  productId: '',
  batchCode,
  unitCost: 0,
  quantityOnHand: 0,
});
const emptyMovement = (): RecordStockMovementDto => ({
  warehouseId: '',
  productId: '',
  batchId: '',
  movementType: StockMovementType.Adjustment,
  quantityDelta: 0,
  unitCost: 0,
  referenceType: 'MANUAL',
  referenceId: crypto.randomUUID(),
  notes: '',
});
const errorMessage = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The inventory request failed. Try again.';

export const InventoryPage: React.FC<{ section?: InventorySection }> = ({ section = 'stock' }) => {
  const activeTab = section;
  const [action, setAction] = useState<InventoryAction>('adjust');
  const [warehouses, setWarehouses] = useState<WarehouseDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [stock, setStock] = useState<StockItemDto[]>([]);
  const [batches, setBatches] = useState<StockBatchDto[]>([]);
  const [movements, setMovements] = useState<StockMovementDto[]>([]);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [warehouseForm, setWarehouseForm] = useState<CreateUpdateWarehouseDto>(emptyWarehouse());
  const [batchForm, setBatchForm] = useState<CreateStockBatchDto>(emptyBatch());
  const [adjustmentForm, setAdjustmentForm] = useState<StockAdjustmentDto>({
    warehouseId: '', productId: '', batchId: '', quantityDelta: 0, isDamageOrExpiry: false, notes: '',
  });
  const [transferForm, setTransferForm] = useState<StockTransferDto>({
    sourceWarehouseId: '', destinationWarehouseId: '', productId: '', sourceBatchId: '', quantity: 0, notes: '',
  });
  const [movementForm, setMovementForm] = useState<RecordStockMovementDto>(emptyMovement());
  const [batchUpdate, setBatchUpdate] = useState<UpdateStockBatchDto>({ unitCost: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<StockBatchDto | null>(null);
  const [selectedMovement, setSelectedMovement] = useState<StockMovementDto | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) =>
    setSelectedIds((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const batchRequestVersion = useRef(0);

  const refreshInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextWarehouses, nextProducts, nextStock, nextMovements] = await Promise.all([
        inventoryApi.listWarehouses(),
        catalogApi.listProducts(),
        inventoryApi.listStockItems(),
        inventoryApi.listMovements(),
      ]);
      setWarehouses(nextWarehouses);
      setProducts(nextProducts);
      setStock(nextStock);
      setMovements(nextMovements);
      setSelectedWarehouseId((current) => current || nextWarehouses[0]?.id || '');
      setSelectedProductId((current) => current || nextProducts[0]?.id || '');
    } catch (loadError) {
      setError(errorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadBatches = useCallback(async () => {
    const requestVersion = ++batchRequestVersion.current;
    if (!selectedProductId || !selectedWarehouseId) {
      setBatches([]);
      return;
    }
    try {
      const nextBatches = await inventoryApi.listBatches(selectedProductId, selectedWarehouseId);
      if (requestVersion === batchRequestVersion.current) setBatches(nextBatches);
    } catch (loadError) {
      if (requestVersion === batchRequestVersion.current) setError(errorMessage(loadError));
    }
  }, [selectedProductId, selectedWarehouseId]);

  useEffect(() => {
    void refreshInventory();
  }, [refreshInventory]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  useEffect(() => {
    setAdjustmentForm((current) => ({
      ...current,
      warehouseId: selectedWarehouseId,
      productId: selectedProductId,
      batchId: batches[0]?.id ?? '',
    }));
    setTransferForm((current) => ({
      ...current,
      sourceWarehouseId: selectedWarehouseId,
      productId: selectedProductId,
      sourceBatchId: batches[0]?.id ?? '',
    }));
    setMovementForm((current) => {
      const batch = batches.find((item) => item.id === current.batchId) ?? batches[0];
      return { ...current, batchId: batch?.id ?? '', unitCost: batch?.unitCost ?? 0 };
    });
    setBatchForm((current) => ({
      ...current,
      warehouseId: selectedWarehouseId,
      productId: selectedProductId,
    }));
  }, [selectedWarehouseId, selectedProductId, batches]);

  const filteredStock = useMemo(() => stock.filter((item) =>
    (!selectedWarehouseId || item.warehouseId === selectedWarehouseId) &&
    `${item.productCode ?? ''} ${item.productName ?? ''} ${item.warehouseName ?? ''}`.toLowerCase().includes(query.toLowerCase())
  ), [stock, selectedWarehouseId, query]);
  const filteredBatches = useMemo(() => batches.filter((item) =>
    `${item.batchCode} ${item.productId} ${item.warehouseId}`.toLowerCase().includes(query.toLowerCase())
  ), [batches, query]);
  const filteredMovements = useMemo(() => movements.filter((item) =>
    (!selectedWarehouseId || item.warehouseId === selectedWarehouseId) &&
    (!selectedProductId || item.productId === selectedProductId) &&
    `${item.movementType} ${item.referenceType} ${item.referenceId}`.toLowerCase().includes(query.toLowerCase())
  ), [movements, selectedWarehouseId, selectedProductId, query]);
  const filteredWarehouses = useMemo(() => warehouses.filter((item) =>
    `${item.warehouseCode} ${item.name} ${item.address ?? ''}`.toLowerCase().includes(query.toLowerCase())
  ), [warehouses, query]);

  const saveWarehouse = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const saved = editingId
        ? await inventoryApi.updateWarehouse(editingId, warehouseForm)
        : await inventoryApi.createWarehouse(warehouseForm);
      setWarehouses((current) => editingId
        ? current.map((item) => item.id === saved.id ? saved : item)
        : [...current, saved]);
      setShowForm(false);
      setNotice(`Warehouse ${saved.warehouseCode} saved.`);
      toast.success(`Warehouse ${saved.warehouseCode} saved.`);
      await refreshInventory();
    } catch (saveError) {
      const msg = errorMessage(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const saveBatch = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (editingId) {
        const updated = await inventoryApi.updateBatch(editingId, batchUpdate);
        setBatches((current) => current.map((item) => item.id === updated.id ? updated : item));
        setNotice(`Batch ${updated.batchCode} updated.`);
        toast.success(`Batch ${updated.batchCode} updated.`);
      } else {
        const created = await inventoryApi.createBatch(batchForm);
        setBatches((current) => [...current, created]);
        setNotice(`Batch ${created.batchCode} created.`);
        toast.success(`Batch ${created.batchCode} created.`);
      }
      setShowForm(false);
      await refreshInventory();
      await loadBatches();
    } catch (saveError) {
      const msg = errorMessage(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const saveAdjustment = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await inventoryApi.adjustStock(adjustmentForm);
      setNotice('Stock adjustment recorded.');
      await refreshInventory();
      await loadBatches();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const saveTransfer = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const result = await inventoryApi.transferStock(transferForm);
      setNotice(`Transferred ${result.quantityTransferred} units.`);
      await refreshInventory();
      await loadBatches();
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  };

  const saveMovement = async (event: React.FormEvent) => {
    event.preventDefault();
    const batch = batches.find((item) => item.id === movementForm.batchId);
    if (!batch) {
      setError('Select a batch from the currently loaded warehouse and product.');
      return;
    }
    if (movementForm.movementType === StockMovementType.DamageExpiry && movementForm.quantityDelta >= 0) {
      setError('Damage or expiry movements must reduce stock.');
      return;
    }
    if (!movementForm.notes?.trim()) {
      setError('A reason is required for a manual movement.');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await inventoryApi.recordMovement({
        ...movementForm,
        movementType: enumToNumber(movementForm.movementType, STOCK_MOVEMENT_TYPES_ORDERED),
        unitCost: batch.unitCost,
        referenceType: 'MANUAL',
      });
      setNotice('Manual stock movement recorded.');
      setShowForm(false);
      await refreshInventory();
      await loadBatches();
    } catch (movementError) {
      setError(errorMessage(movementError));
    } finally {
      setSaving(false);
    }
  };

  const deactivateWarehouse = async (warehouse: WarehouseDto) => {
    if (!window.confirm(`Deactivate warehouse ${warehouse.warehouseCode}?`)) return;
    try {
      const updated = await inventoryApi.deactivateWarehouse(warehouse.id);
      setWarehouses((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(`Warehouse ${warehouse.warehouseCode} deactivated.`);
      await refreshInventory();
    } catch (deactivateError) {
      setError(errorMessage(deactivateError));
    }
  };

  const beginWarehouseEdit = (warehouse: WarehouseDto) => {
    setEditingId(warehouse.id);
    setWarehouseForm({
      warehouseCode: warehouse.warehouseCode,
      name: warehouse.name,
      address: warehouse.address ?? '',
      isActive: warehouse.isActive,
    });
    setShowForm(true);
  };

  const beginBatchEdit = (batch: StockBatchDto) => {
    setEditingId(batch.id);
    setBatchUpdate({
      unitCost: batch.unitCost,
      manufacturedAt: batch.manufacturedAt ?? null,
      expiresAt: batch.expiresAt ?? null,
    });
    setShowForm(true);
  };

  return (
    <OverviewLayout
      summaryStrip={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Warehouses</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{warehouses.length}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">On-Hand Units</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{stock.reduce((sum, s) => sum + s.quantityOnHand, 0)}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Reserved Units</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-brass">{stock.reduce((sum, s) => sum + s.quantityReserved, 0)}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Stock Movements</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{movements.length}</p>
          </div>
        </div>
      }
      filterBar={
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap gap-3">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter codes, batches, products..." aria-label="Filter inventory" />
            {activeTab !== 'warehouses' && <label className="text-xs font-medium">Warehouse<select aria-label="Filter by warehouse" value={selectedWarehouseId} onChange={(event) => setSelectedWarehouseId(event.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">All warehouses</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.warehouseCode} · {item.name}</option>)}</select></label>}
            {(activeTab === 'batches' || activeTab === 'movements') && <label className="text-xs font-medium">Product<select aria-label="Filter by product" value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">All products</option>{products.map((item) => <option key={item.id} value={item.id}>{item.productCode} · {item.name}</option>)}</select></label>}
          </div>
          <div className="flex gap-2">
            {activeTab === 'warehouses' && <Button type="button" onClick={() => { setEditingId(null); setWarehouseForm({ ...emptyWarehouse(), warehouseCode: nextCodeSuggestion(warehouses.map((item) => item.warehouseCode), 'WH') }); setShowForm(true); }}>+ New Warehouse</Button>}
            {activeTab === 'batches' && <Button type="button" onClick={() => { setEditingId(null); setBatchForm({ ...emptyBatch(nextCodeSuggestion(batches.map((item) => item.batchCode), 'BATCH')), warehouseId: selectedWarehouseId, productId: selectedProductId }); setShowForm(true); }}>+ New Batch</Button>}
            {activeTab === 'movements' && <>
              <Button type="button" onClick={() => { setAction('record'); setMovementForm({ ...emptyMovement(), warehouseId: selectedWarehouseId, productId: selectedProductId, batchId: batches[0]?.id ?? '' }); setShowForm(true); }}>Record Movement</Button>
              <Button type="button" variant="outline" onClick={() => { setAction('adjust'); setShowForm(true); }}>Adjust Stock</Button>
              <Button type="button" variant="outline" onClick={() => { setAction('transfer'); setShowForm(true); }}>Transfer Stock</Button>
            </>}
          </div>
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void refreshInventory()}>Retry</Button></div>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          <Modal
            isOpen={showForm}
            onClose={() => setShowForm(false)}
            title={activeTab === 'warehouses' ? `${editingId ? 'Edit' : 'New'} warehouse` : activeTab === 'batches' ? `${editingId ? 'Edit' : 'New'} stock batch` : action === 'record' ? 'Record stock movement' : action === 'adjust' ? 'Adjust stock' : 'Transfer stock'}
            maxWidth="2xl"
          >
          {showForm && activeTab === 'warehouses' && (
            <form onSubmit={saveWarehouse} className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Warehouse code (suggested)" required value={warehouseForm.warehouseCode} onChange={(event) => setWarehouseForm({ ...warehouseForm, warehouseCode: event.target.value })} />
              <Input label="Name" required value={warehouseForm.name} onChange={(event) => setWarehouseForm({ ...warehouseForm, name: event.target.value })} />
              <Input label="Address" value={warehouseForm.address ?? ''} onChange={(event) => setWarehouseForm({ ...warehouseForm, address: event.target.value })} />
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={warehouseForm.isActive} onChange={(event) => setWarehouseForm({ ...warehouseForm, isActive: event.target.checked })} />Active</label>
              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" isLoading={saving}>{editingId ? 'Save changes' : 'Create warehouse'}</Button></div>
            </form>
          )}
          {showForm && activeTab === 'batches' && (
            <form onSubmit={saveBatch} className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              {!editingId && <>
                <label className="text-xs font-medium">Warehouse<select required value={batchForm.warehouseId} onChange={(event) => setBatchForm({ ...batchForm, warehouseId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="text-xs font-medium">Product<select required value={batchForm.productId} onChange={(event) => setBatchForm({ ...batchForm, productId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select</option>{products.map((item) => <option key={item.id} value={item.id}>{item.productCode} · {item.name}</option>)}</select></label>
                <Input label="Batch code (suggested)" required value={batchForm.batchCode} onChange={(event) => setBatchForm({ ...batchForm, batchCode: event.target.value })} />
                <Input label="Quantity on hand" type="number" min="0" step="0.0001" required value={batchForm.quantityOnHand} onChange={(event) => setBatchForm({ ...batchForm, quantityOnHand: Number(event.target.value) })} />
              </>}
              <Input label="Unit cost" type="number" min="0" step="0.01" required value={editingId ? batchUpdate.unitCost : batchForm.unitCost} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, unitCost: Number(event.target.value) }) : setBatchForm({ ...batchForm, unitCost: Number(event.target.value) })} />
              <Input label="Manufactured at" type="date" value={editingId ? batchUpdate.manufacturedAt?.slice(0, 10) ?? '' : batchForm.manufacturedAt?.slice(0, 10) ?? ''} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, manufacturedAt: event.target.value || null }) : setBatchForm({ ...batchForm, manufacturedAt: event.target.value || null })} />
              <Input label="Expires at" type="date" value={editingId ? batchUpdate.expiresAt?.slice(0, 10) ?? '' : batchForm.expiresAt?.slice(0, 10) ?? ''} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, expiresAt: event.target.value || null }) : setBatchForm({ ...batchForm, expiresAt: event.target.value || null })} />
              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" isLoading={saving}>{editingId ? 'Save batch' : 'Create batch'}</Button></div>
            </form>
          )}

          {showForm && activeTab === 'movements' && action !== 'record' && (
            <form onSubmit={action === 'adjust' ? saveAdjustment : saveTransfer} className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              {action === 'adjust' ? <>
                <label className="text-xs font-medium">Batch<select required value={adjustmentForm.batchId} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, batchId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.batchCode} · available {item.quantityAvailable}</option>)}</select></label>
                <Input label="Quantity change (+/-)" type="number" step="0.0001" required value={adjustmentForm.quantityDelta} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, quantityDelta: Number(event.target.value) })} />
                <Input label="Reason" required value={adjustmentForm.notes ?? ''} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, notes: event.target.value })} />
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={adjustmentForm.isDamageOrExpiry} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, isDamageOrExpiry: event.target.checked })} />Damage or expiry</label>
              </> : <>
                <label className="text-xs font-medium">Destination warehouse<select required value={transferForm.destinationWarehouseId} onChange={(event) => setTransferForm({ ...transferForm, destinationWarehouseId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select</option>{warehouses.filter((item) => item.id !== selectedWarehouseId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="text-xs font-medium">Source batch<select required value={transferForm.sourceBatchId} onChange={(event) => setTransferForm({ ...transferForm, sourceBatchId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.batchCode} · available {item.quantityAvailable}</option>)}</select></label>
                <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={transferForm.quantity} onChange={(event) => setTransferForm({ ...transferForm, quantity: Number(event.target.value) })} />
                <Input label="Reason" required value={transferForm.notes ?? ''} onChange={(event) => setTransferForm({ ...transferForm, notes: event.target.value })} />
              </>}
              <div className="flex justify-end sm:col-span-2 lg:col-span-4"><Button type="submit" isLoading={saving}>{action === 'adjust' ? 'Record adjustment' : 'Transfer stock'}</Button></div>
            </form>
          )}
          {showForm && activeTab === 'movements' && action === 'record' && (
            <form onSubmit={saveMovement} className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium">Warehouse<select required value={movementForm.warehouseId} onChange={(event) => { setMovementForm({ ...movementForm, warehouseId: event.target.value, batchId: '' }); setSelectedWarehouseId(event.target.value); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select warehouse</option>{warehouses.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.warehouseCode} · {item.name}</option>)}</select></label>
              <label className="text-xs font-medium">Product<select required value={movementForm.productId} onChange={(event) => { setMovementForm({ ...movementForm, productId: event.target.value, batchId: '' }); setSelectedProductId(event.target.value); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select product</option>{products.filter((item) => item.isActive).map((item) => <option key={item.id} value={item.id}>{item.productCode} · {item.name}</option>)}</select></label>
              <label className="text-xs font-medium">Batch<select required value={movementForm.batchId} onChange={(event) => { const selected = batches.find((item) => item.id === event.target.value); setMovementForm({ ...movementForm, batchId: event.target.value, unitCost: selected?.unitCost ?? 0 }); }} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.filter((item) => item.productId === movementForm.productId && item.warehouseId === movementForm.warehouseId).map((item) => <option key={item.id} value={item.id}>{item.batchCode} · {item.quantityAvailable} available</option>)}</select></label>
              <label className="text-xs font-medium">Movement type<select value={movementForm.movementType} onChange={(event) => setMovementForm({ ...movementForm, movementType: event.target.value as StockMovementType })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value={StockMovementType.Adjustment}>Adjustment</option><option value={StockMovementType.DamageExpiry}>Damage or expiry</option></select></label>
              <Input label="Quantity change (+/-)" type="number" step="0.0001" required value={movementForm.quantityDelta} onChange={(event) => setMovementForm({ ...movementForm, quantityDelta: Number(event.target.value) })} />
              <Input label="Unit cost (from batch)" type="number" min="0" step="0.0001" required value={batches.find((item) => item.id === movementForm.batchId)?.unitCost ?? movementForm.unitCost} disabled />
              <Input label="Reason (required)" required value={movementForm.notes ?? ''} onChange={(event) => setMovementForm({ ...movementForm, notes: event.target.value })} />
              <p className="self-end text-xs text-stone-600">Reference: MANUAL · {movementForm.referenceId.slice(0, 8).toUpperCase()}</p>
              <div className="flex justify-end gap-2 sm:col-span-2"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" isLoading={saving}>Record movement</Button></div>
            </form>
          )}
          </Modal>

          {loading ? <LoadingState label="Loading inventory…" /> : activeTab === 'warehouses' ? (
            <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'warehouseCode', header: 'Code', mono: true }, { key: 'name', header: 'Warehouse' }, { key: 'address', header: 'Address' }, { key: 'isActive', header: 'Status' }, { key: 'actions', header: 'Actions', align: 'right' }]} emptyMessage="No warehouses match the filter.">
              {filteredWarehouses.map((item) => <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select ${item.name}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">{item.warehouseCode}</td><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.address || '—'}</td><td className="px-3 py-2"><StatusPill label={item.isActive ? 'Active' : 'Inactive'} tone={item.isActive ? 'success' : 'neutral'} /></td><td className="px-3 py-2 text-right"><div className="inline-flex gap-1"><button type="button" title="Edit warehouse" aria-label={`Edit ${item.name}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => beginWarehouseEdit(item)}><Pencil className="h-4 w-4" /></button>{item.isActive && <button type="button" title="Deactivate warehouse" aria-label={`Deactivate ${item.name}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivateWarehouse(item)}><Ban className="h-4 w-4" /></button>}</div></td></tr>)}
            </DataTableShell>
          ) : activeTab === 'stock' ? (
            <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'productCode', header: 'Product', mono: true }, { key: 'productName', header: 'Name' }, { key: 'warehouseName', header: 'Warehouse' }, { key: 'quantityOnHand', header: 'On Hand', align: 'right', mono: true }, { key: 'quantityReserved', header: 'Reserved', align: 'right', mono: true }, { key: 'available', header: 'Available', align: 'right', mono: true }, { key: 'health', header: 'Status' }]} emptyMessage="No stock matches the selected warehouse and filter.">
              {filteredStock.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                const lowStock = Boolean(prod && prod.minimumStock > 0 && item.quantityOnHand <= prod.minimumStock);
                return (
                  <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}>
                    <td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select ${item.productName ?? item.id}`} className="h-4 w-4 accent-pine" /></td>
                    <td className="px-3 py-2 font-mono">{item.productCode}</td>
                    <td className="px-3 py-2">{item.productName}</td>
                    <td className="px-3 py-2">{item.warehouseName}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.quantityReserved}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand - item.quantityReserved}</td>
                    <td className="px-3 py-2"><StatusPill label={lowStock ? 'Low Stock' : 'Healthy'} tone={lowStock ? 'warning' : 'success'} /></td>
                  </tr>
                );
              })}
            </DataTableShell>
          ) : activeTab === 'batches' ? (
            <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'batchCode', header: 'Batch Code', mono: true }, { key: 'product', header: 'Product' }, { key: 'warehouse', header: 'Warehouse' }, { key: 'expiresAt', header: 'Expires' }, { key: 'quantityOnHand', header: 'On Hand', align: 'right', mono: true }, { key: 'quantityReserved', header: 'Reserved', align: 'right', mono: true }, { key: 'quantityAvailable', header: 'Available', align: 'right', mono: true }, { key: 'actions', header: 'Actions', align: 'right' }]} emptyMessage="Select a product and warehouse to view stock batches.">
              {filteredBatches.map((item) => <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select batch ${item.batchCode}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">{item.batchCode}</td><td className="px-3 py-2">{products.find((p) => p.id === item.productId)?.name ?? 'Unknown product'}</td><td className="px-3 py-2">{warehouses.find((w) => w.id === item.warehouseId)?.name ?? 'Unknown warehouse'}</td><td className="px-3 py-2">{item.expiresAt ? new Date(item.expiresAt).toLocaleDateString() : '—'}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityReserved}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityAvailable}</td><td className="px-3 py-2 text-right"><div className="inline-flex gap-1"><button type="button" title="Inspect batch" aria-label={`Inspect ${item.batchCode}`} className="rounded p-1 text-ink-secondary hover:bg-elevated" onClick={() => setSelectedBatch(item)}><Eye className="h-4 w-4" /></button><button type="button" title="Edit batch" aria-label={`Edit ${item.batchCode}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => beginBatchEdit(item)}><Pencil className="h-4 w-4" /></button></div></td></tr>)}
            </DataTableShell>
          ) : (
            <DataTableShell columns={[{ key: 'select', header: '' }, { key: 'movementCode', header: 'Movement', mono: true }, { key: 'createdAt', header: 'Date', mono: true }, { key: 'movementType', header: 'Type' }, { key: 'product', header: 'Product' }, { key: 'warehouse', header: 'Warehouse' }, { key: 'quantityDelta', header: 'Qty Delta', align: 'right', mono: true }, { key: 'referenceType', header: 'Reference' }, { key: 'actions', header: 'Details', align: 'right' }]} emptyMessage="No stock movements match the selected filters.">
              {filteredMovements.map((item) => <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select movement ${item.id}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">MOV-{item.id.slice(0, 8).toUpperCase()}</td><td className="px-3 py-2">{new Date(item.createdAt).toLocaleString()}</td><td className="px-3 py-2"><StatusPill label={normalizeEnumValue(item.movementType, STOCK_MOVEMENT_TYPES_ORDERED) ?? item.movementType} /></td><td className="px-3 py-2">{products.find((product) => product.id === item.productId)?.name ?? 'Unknown product'}</td><td className="px-3 py-2">{warehouses.find((warehouse) => warehouse.id === item.warehouseId)?.name ?? 'Unknown warehouse'}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityDelta}</td><td className="px-3 py-2">{item.referenceType}</td><td className="px-3 py-2 text-right"><button type="button" title="Inspect movement" aria-label={`Inspect movement ${item.id}`} className="rounded p-1 text-ink-secondary hover:bg-elevated" onClick={() => setSelectedMovement(item)}><Eye className="h-4 w-4" /></button></td></tr>)}
            </DataTableShell>
          )}
          {(selectedBatch || selectedMovement) && (
            <div className="fixed inset-0 z-40 flex justify-end bg-black/30" role="dialog" aria-modal="true" aria-label="Inventory record details">
              <button type="button" className="absolute inset-0 cursor-default" aria-label="Close details" onClick={() => { setSelectedBatch(null); setSelectedMovement(null); }} />
              <aside className="relative z-10 h-full w-full max-w-lg overflow-y-auto border-l border-stone-200 bg-[#FBFAF7] p-5 shadow-xl">
                <div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-wide text-emerald-900">Inventory details</p><h2 className="mt-1 text-lg font-bold">{selectedBatch?.batchCode ?? (selectedMovement ? `MOV-${selectedMovement.id.slice(0, 8).toUpperCase()}` : '')}</h2></div><Button type="button" variant="outline" size="sm" onClick={() => { setSelectedBatch(null); setSelectedMovement(null); }}>Close</Button></div>
                {selectedBatch && (
                  <>
                    <dl className="mt-6 grid grid-cols-2 gap-3 text-sm"><dt>Product</dt><dd>{products.find((item) => item.id === selectedBatch.productId)?.name ?? 'Unknown product'}</dd><dt>Warehouse</dt><dd>{warehouses.find((item) => item.id === selectedBatch.warehouseId)?.name ?? 'Unknown warehouse'}</dd><dt>On hand</dt><dd>{selectedBatch.quantityOnHand}</dd><dt>Reserved</dt><dd>{selectedBatch.quantityReserved}</dd><dt>Available</dt><dd>{selectedBatch.quantityAvailable}</dd><dt>Unit cost</dt><dd>{selectedBatch.unitCost}</dd><dt>Manufactured</dt><dd>{selectedBatch.manufacturedAt || '—'}</dd><dt>Expires</dt><dd>{selectedBatch.expiresAt || '—'}</dd></dl>
                    <p className="mt-4 rounded-md border border-borderSubtle bg-surface p-3 text-xs text-ink-muted">
                      Stock batches are protected by trigger-backed ledger invariants and cannot be deleted directly. To write off or adjust quantities, record a Damage/Expiry or Adjustment entry in Stock Movements.
                    </p>
                  </>
                )}
                {selectedMovement && <dl className="mt-6 grid grid-cols-2 gap-3 text-sm"><dt>Type</dt><dd>{normalizeEnumValue(selectedMovement.movementType, STOCK_MOVEMENT_TYPES_ORDERED) ?? selectedMovement.movementType}</dd><dt>Product</dt><dd>{products.find((item) => item.id === selectedMovement.productId)?.name ?? 'Unknown product'}</dd><dt>Warehouse</dt><dd>{warehouses.find((item) => item.id === selectedMovement.warehouseId)?.name ?? 'Unknown warehouse'}</dd><dt>Batch</dt><dd>{batches.find((item) => item.id === selectedMovement.batchId)?.batchCode ?? 'Outside current batch filter'}</dd><dt>Quantity delta</dt><dd>{selectedMovement.quantityDelta}</dd><dt>Unit cost</dt><dd>{selectedMovement.unitCost}</dd><dt>Reference type</dt><dd>{selectedMovement.referenceType}</dd></dl>}
              </aside>
            </div>
          )}
        </div>
      }
    />
  );
};
