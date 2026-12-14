import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { ModuleSubTabs } from '@/components/navigation/ModuleSubTabs';
import { ROUTES } from '@/constants/routes';
import { ApiClientError } from '@/core/api/apiClient';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { inventoryApi } from '@/core/api/endpoints/inventoryApi';
import type {
  CreateStockBatchDto,
  CreateUpdateWarehouseDto,
  ProductDto,
  StockAdjustmentDto,
  StockBatchDto,
  StockItemDto,
  StockMovementDto,
  StockTransferDto,
  UpdateStockBatchDto,
  WarehouseDto,
} from '@/types/api.types';

type InventoryTab = 'batches' | 'stock' | 'movements' | 'warehouses';
type InventoryAction = 'adjust' | 'transfer';

const emptyWarehouse = (): CreateUpdateWarehouseDto => ({ warehouseCode: '', name: '', address: '', isActive: true });
const emptyBatch = (): CreateStockBatchDto => ({
  warehouseId: '',
  productId: '',
  batchCode: '',
  unitCost: 0,
  quantityOnHand: 0,
});
const errorMessage = (error: unknown) =>
  error instanceof ApiClientError ? error.message : 'The inventory request failed. Try again.';

export const InventoryPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<InventoryTab>('batches');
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
  const [batchUpdate, setBatchUpdate] = useState<UpdateStockBatchDto>({ unitCost: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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
    if (!selectedProductId || !selectedWarehouseId) {
      setBatches([]);
      return;
    }
    try {
      setBatches(await inventoryApi.listBatches(selectedProductId, selectedWarehouseId));
    } catch (loadError) {
      setError(errorMessage(loadError));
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
      batchId: batches[0]?.id ?? current.batchId,
    }));
    setTransferForm((current) => ({
      ...current,
      sourceWarehouseId: selectedWarehouseId,
      productId: selectedProductId,
      sourceBatchId: batches[0]?.id ?? current.sourceBatchId,
    }));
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
    } catch (saveError) {
      setError(errorMessage(saveError));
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
      } else {
        const created = await inventoryApi.createBatch(batchForm);
        setBatches((current) => [...current, created]);
        setNotice(`Batch ${created.batchCode} created.`);
      }
      setShowForm(false);
    } catch (saveError) {
      setError(errorMessage(saveError));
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

  const deactivateWarehouse = async (warehouse: WarehouseDto) => {
    if (!window.confirm(`Deactivate warehouse ${warehouse.warehouseCode}?`)) return;
    try {
      const updated = await inventoryApi.deactivateWarehouse(warehouse.id);
      setWarehouses((current) => current.map((item) => item.id === updated.id ? updated : item));
      setNotice(`Warehouse ${warehouse.warehouseCode} deactivated.`);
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
        <ModuleSubTabs tabs={[
          { label: 'Products & Catalog', to: ROUTES.APP.CATALOG },
          { label: 'Stock Batches', active: activeTab === 'batches', onClick: () => { setActiveTab('batches'); setShowForm(false); } },
          { label: 'Stock Summary', active: activeTab === 'stock', onClick: () => { setActiveTab('stock'); setShowForm(false); } },
          { label: 'Movements', active: activeTab === 'movements', onClick: () => { setActiveTab('movements'); setShowForm(false); } },
          { label: 'Warehouses', active: activeTab === 'warehouses', onClick: () => { setActiveTab('warehouses'); setShowForm(false); } },
        ]} />
      }
      filterBar={
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-wrap gap-3">
            <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Filter codes, batches, products..." aria-label="Filter inventory" />
            <label className="text-xs font-medium">Warehouse<select aria-label="Filter by warehouse" value={selectedWarehouseId} onChange={(event) => setSelectedWarehouseId(event.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">All warehouses</option>{warehouses.map((item) => <option key={item.id} value={item.id}>{item.warehouseCode} · {item.name}</option>)}</select></label>
            <label className="text-xs font-medium">Product<select aria-label="Filter by product" value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)} className="mt-1 block rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">All products</option>{products.map((item) => <option key={item.id} value={item.id}>{item.productCode} · {item.name}</option>)}</select></label>
          </div>
          <div className="flex gap-2">
            {activeTab === 'warehouses' && <Button type="button" onClick={() => { setEditingId(null); setWarehouseForm(emptyWarehouse()); setShowForm(true); }}>+ New Warehouse</Button>}
            {activeTab === 'batches' && <Button type="button" onClick={() => { setEditingId(null); setBatchForm({ ...emptyBatch(), warehouseId: selectedWarehouseId, productId: selectedProductId }); setShowForm(true); }}>+ New Batch</Button>}
            {activeTab === 'movements' && <>
              <Button type="button" variant={action === 'adjust' ? 'primary' : 'outline'} onClick={() => setAction('adjust')}>Adjust Stock</Button>
              <Button type="button" variant={action === 'transfer' ? 'primary' : 'outline'} onClick={() => setAction('transfer')}>Transfer Stock</Button>
            </>}
          </div>
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {showForm && activeTab === 'warehouses' && (
            <form onSubmit={saveWarehouse} className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Input label="Warehouse code" required value={warehouseForm.warehouseCode} onChange={(event) => setWarehouseForm({ ...warehouseForm, warehouseCode: event.target.value })} />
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
                <Input label="Batch code" required value={batchForm.batchCode} onChange={(event) => setBatchForm({ ...batchForm, batchCode: event.target.value })} />
                <Input label="Quantity on hand" type="number" min="0" step="0.0001" required value={batchForm.quantityOnHand} onChange={(event) => setBatchForm({ ...batchForm, quantityOnHand: Number(event.target.value) })} />
              </>}
              <Input label="Unit cost" type="number" min="0" step="0.01" required value={editingId ? batchUpdate.unitCost : batchForm.unitCost} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, unitCost: Number(event.target.value) }) : setBatchForm({ ...batchForm, unitCost: Number(event.target.value) })} />
              <Input label="Manufactured at" type="date" value={editingId ? batchUpdate.manufacturedAt?.slice(0, 10) ?? '' : batchForm.manufacturedAt?.slice(0, 10) ?? ''} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, manufacturedAt: event.target.value || null }) : setBatchForm({ ...batchForm, manufacturedAt: event.target.value || null })} />
              <Input label="Expires at" type="date" value={editingId ? batchUpdate.expiresAt?.slice(0, 10) ?? '' : batchForm.expiresAt?.slice(0, 10) ?? ''} onChange={(event) => editingId ? setBatchUpdate({ ...batchUpdate, expiresAt: event.target.value || null }) : setBatchForm({ ...batchForm, expiresAt: event.target.value || null })} />
              <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4"><Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button><Button type="submit" isLoading={saving}>{editingId ? 'Save batch' : 'Create batch'}</Button></div>
            </form>
          )}

          {activeTab === 'movements' && (
            <form onSubmit={action === 'adjust' ? saveAdjustment : saveTransfer} className="grid gap-3 rounded-lg border border-stone-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
              {action === 'adjust' ? <>
                <label className="text-xs font-medium">Batch<select required value={adjustmentForm.batchId} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, batchId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.batchCode} · available {item.quantityAvailable}</option>)}</select></label>
                <Input label="Quantity change (+/-)" type="number" step="0.0001" required value={adjustmentForm.quantityDelta} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, quantityDelta: Number(event.target.value) })} />
                <Input label="Notes" value={adjustmentForm.notes ?? ''} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, notes: event.target.value })} />
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={adjustmentForm.isDamageOrExpiry} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, isDamageOrExpiry: event.target.checked })} />Damage or expiry</label>
              </> : <>
                <label className="text-xs font-medium">Destination warehouse<select required value={transferForm.destinationWarehouseId} onChange={(event) => setTransferForm({ ...transferForm, destinationWarehouseId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select</option>{warehouses.filter((item) => item.id !== selectedWarehouseId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                <label className="text-xs font-medium">Source batch<select required value={transferForm.sourceBatchId} onChange={(event) => setTransferForm({ ...transferForm, sourceBatchId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select batch</option>{batches.map((item) => <option key={item.id} value={item.id}>{item.batchCode} · available {item.quantityAvailable}</option>)}</select></label>
                <Input label="Quantity" type="number" min="0.0001" step="0.0001" required value={transferForm.quantity} onChange={(event) => setTransferForm({ ...transferForm, quantity: Number(event.target.value) })} />
                <Input label="Notes" value={transferForm.notes ?? ''} onChange={(event) => setTransferForm({ ...transferForm, notes: event.target.value })} />
              </>}
              <div className="flex justify-end sm:col-span-2 lg:col-span-4"><Button type="submit" isLoading={saving}>{action === 'adjust' ? 'Record adjustment' : 'Transfer stock'}</Button></div>
            </form>
          )}

          {loading ? <p role="status" className="py-8 text-center text-sm text-stone-600">Loading inventory…</p> : activeTab === 'warehouses' ? (
            <DataTableShell columns={[{ key: 'warehouseCode', header: 'Code', mono: true }, { key: 'name', header: 'Warehouse' }, { key: 'address', header: 'Address' }, { key: 'isActive', header: 'Status' }, { key: 'actions', header: 'Actions' }]} emptyMessage="No warehouses match the filter.">
              {filteredWarehouses.map((item) => <tr key={item.id}><td className="px-3 py-2 font-mono">{item.warehouseCode}</td><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.address || '—'}</td><td className="px-3 py-2">{item.isActive ? 'Active' : 'Inactive'}</td><td className="px-3 py-2"><div className="flex gap-2"><button type="button" className="text-emerald-900 underline" onClick={() => beginWarehouseEdit(item)}>Edit</button>{item.isActive && <button type="button" className="text-red-800 underline" onClick={() => void deactivateWarehouse(item)}>Deactivate</button>}</div></td></tr>)}
            </DataTableShell>
          ) : activeTab === 'stock' ? (
            <DataTableShell columns={[{ key: 'productCode', header: 'Product', mono: true }, { key: 'productName', header: 'Name' }, { key: 'warehouseName', header: 'Warehouse' }, { key: 'quantityOnHand', header: 'On Hand', align: 'right', mono: true }, { key: 'quantityReserved', header: 'Reserved', align: 'right', mono: true }, { key: 'available', header: 'Available', align: 'right', mono: true }]} emptyMessage="No stock matches the selected warehouse and filter.">
              {filteredStock.map((item) => <tr key={item.id}><td className="px-3 py-2 font-mono">{item.productCode}</td><td className="px-3 py-2">{item.productName}</td><td className="px-3 py-2">{item.warehouseName}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityReserved}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand - item.quantityReserved}</td></tr>)}
            </DataTableShell>
          ) : activeTab === 'batches' ? (
            <DataTableShell columns={[{ key: 'batchCode', header: 'Batch Code', mono: true }, { key: 'product', header: 'Product' }, { key: 'warehouse', header: 'Warehouse' }, { key: 'expiresAt', header: 'Expires' }, { key: 'quantityOnHand', header: 'On Hand', align: 'right', mono: true }, { key: 'quantityReserved', header: 'Reserved', align: 'right', mono: true }, { key: 'quantityAvailable', header: 'Available', align: 'right', mono: true }, { key: 'actions', header: 'Actions' }]} emptyMessage="Select a product and warehouse to view stock batches.">
              {filteredBatches.map((item) => <tr key={item.id}><td className="px-3 py-2 font-mono">{item.batchCode}</td><td className="px-3 py-2">{products.find((p) => p.id === item.productId)?.name ?? item.productId}</td><td className="px-3 py-2">{warehouses.find((w) => w.id === item.warehouseId)?.name ?? item.warehouseId}</td><td className="px-3 py-2">{item.expiresAt ? new Date(item.expiresAt).toLocaleDateString() : '—'}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityOnHand}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityReserved}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityAvailable}</td><td className="px-3 py-2"><button type="button" className="text-emerald-900 underline" onClick={() => beginBatchEdit(item)}>Edit</button></td></tr>)}
            </DataTableShell>
          ) : (
            <DataTableShell columns={[{ key: 'createdAt', header: 'Date', mono: true }, { key: 'movementType', header: 'Movement' }, { key: 'quantityDelta', header: 'Qty Delta', align: 'right', mono: true }, { key: 'unitCost', header: 'Unit Cost', align: 'right', mono: true }, { key: 'referenceType', header: 'Reference' }, { key: 'referenceId', header: 'Reference ID', mono: true }]} emptyMessage="No stock movements match the selected filters.">
              {filteredMovements.map((item) => <tr key={item.id}><td className="px-3 py-2">{new Date(item.createdAt).toLocaleString()}</td><td className="px-3 py-2">{item.movementType}</td><td className="px-3 py-2 text-right tabular-nums">{item.quantityDelta}</td><td className="px-3 py-2 text-right tabular-nums">{item.unitCost}</td><td className="px-3 py-2">{item.referenceType}</td><td className="px-3 py-2 font-mono">{item.referenceId}</td></tr>)}
            </DataTableShell>
          )}
        </div>
      }
    />
  );
};
