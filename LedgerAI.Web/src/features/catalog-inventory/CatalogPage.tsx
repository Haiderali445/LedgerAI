import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Pencil, Plus } from 'lucide-react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { Modal } from '@/components/ui/Modal';
import { StatusPill } from '@/components/feedback/StatusPill';
import { LoadingState } from '@/components/feedback/LoadingState';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { ApiClientError } from '@/core/api/apiClient';
import { toast } from '@/core/feedback/toastStore';
import { nextCodeSuggestion } from '@/lib/codeSuggestion';
import type {
  CategoryDto,
  CreateUpdateCategoryDto,
  CreateUpdateProductDto,
  CreateUpdateUnitOfMeasureDto,
  ProductDto,
  UnitOfMeasureDto,
} from '@/types/api.types';

export type CatalogSection = 'products' | 'categories' | 'uom';

const emptyProduct = (): CreateUpdateProductDto => ({
  productCode: '',
  name: '',
  categoryId: null,
  baseUnitId: '',
  secondaryUnitId: null,
  packSize: 1,
  barcode: null,
  defaultPurchasePrice: 0,
  defaultSalesPrice: 0,
  minimumStock: 0,
  isService: false,
  isActive: true,
  attributesJson: null,
});
const emptyCategory = (): CreateUpdateCategoryDto => ({ name: '', description: '', isActive: true });
const emptyUnit = (): CreateUpdateUnitOfMeasureDto => ({
  unitCode: '',
  name: '',
  allowFractional: true,
  aliasesJson: null,
  isActive: true,
});

function message(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : 'The catalog request failed. Check your connection and try again.';
}

export const CatalogPage: React.FC<{ section?: CatalogSection }> = ({ section = 'products' }) => {
  const searchRef = useRef<HTMLInputElement>(null);
  const [products, setProducts] = useState<ProductDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [units, setUnits] = useState<UnitOfMeasureDto[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<CreateUpdateProductDto>(emptyProduct());
  const [categoryForm, setCategoryForm] = useState<CreateUpdateCategoryDto>(emptyCategory());
  const [unitForm, setUnitForm] = useState<CreateUpdateUnitOfMeasureDto>(emptyUnit());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickUnitOpen, setQuickUnitOpen] = useState(false);
  const [quickUnitCode, setQuickUnitCode] = useState('');
  const [quickUnitName, setQuickUnitName] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const toggleRow = (id: string) =>
    setSelectedIds((curr) => {
      const next = new Set(curr);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [nextProducts, nextCategories, nextUnits] = await Promise.all([
        catalogApi.listProducts(),
        catalogApi.listCategories(),
        catalogApi.listUoms(),
      ]);
      setProducts(nextProducts);
      setCategories(nextCategories);
      setUnits(nextUnits);
    } catch (loadError) {
      setError(message(loadError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const filteredProducts = useMemo(() => products.filter((item) =>
    `${item.productCode} ${item.name} ${item.categoryName ?? ''}`.toLowerCase().includes(query.toLowerCase())
  ), [products, query]);
  const filteredCategories = useMemo(() => categories.filter((item) =>
    `${item.name} ${item.description ?? ''}`.toLowerCase().includes(query.toLowerCase())
  ), [categories, query]);
  const filteredUnits = useMemo(() => units.filter((item) =>
    `${item.unitCode} ${item.name}`.toLowerCase().includes(query.toLowerCase())
  ), [units, query]);

  const activeTab = section;
  const openNewForm = () => {
    setEditingId(null);
    setProductForm({
      ...emptyProduct(),
      productCode: nextCodeSuggestion(products.map((item) => item.productCode), 'PRD'),
    });
    setCategoryForm(emptyCategory());
    setUnitForm({
      ...emptyUnit(),
      unitCode: nextCodeSuggestion(units.map((item) => item.unitCode), 'UOM'),
    });
    setShowForm(true);
    setError(null);
  };

  const saveQuickCategory = async () => {
    if (!quickCatName.trim()) return;
    setQuickSaving(true);
    setError(null);
    try {
      const created = await catalogApi.createCategory({ name: quickCatName.trim(), isActive: true });
      setCategories((curr) => [...curr, created]);
      setProductForm((curr) => ({ ...curr, categoryId: created.id }));
      setQuickCatName('');
      setQuickCatOpen(false);
      setNotice(`Category ${created.name} created and selected.`);
    } catch (err) {
      setError(message(err));
    } finally {
      setQuickSaving(false);
    }
  };

  const saveQuickUnit = async () => {
    if (!quickUnitCode.trim() || !quickUnitName.trim()) return;
    setQuickSaving(true);
    setError(null);
    try {
      const created = await catalogApi.createUom({
        unitCode: quickUnitCode.trim().toUpperCase(),
        name: quickUnitName.trim(),
        allowFractional: false,
        isActive: true,
      });
      setUnits((curr) => [...curr, created]);
      setProductForm((curr) => ({ ...curr, baseUnitId: created.id }));
      setQuickUnitCode('');
      setQuickUnitName('');
      setQuickUnitOpen(false);
      setNotice(`Unit ${created.unitCode} created and selected.`);
    } catch (err) {
      setError(message(err));
    } finally {
      setQuickSaving(false);
    }
  };

  const isValidOptionalJson = (raw?: string | null) => {
    if (!raw || !raw.trim()) return true;
    try {
      JSON.parse(raw);
      return true;
    } catch {
      return false;
    }
  };

  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault();
    if (activeTab === 'products' && !isValidOptionalJson(productForm.attributesJson)) {
      setError('Attributes JSON must be valid JSON syntax (for example: {"brand":"Mill"}).');
      return;
    }
    if (activeTab === 'uom' && !isValidOptionalJson(unitForm.aliasesJson)) {
      setError('Aliases JSON must be valid JSON syntax (for example: ["bag","bori"]).');
      return;
    }
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (activeTab === 'products') {
        const saved = editingId
          ? await catalogApi.updateProduct(editingId, productForm)
          : await catalogApi.createProduct(productForm);
        setProducts((current) => editingId
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]);
      setNotice(`Product ${saved.productCode} ${editingId ? 'updated' : 'created'}.`);
      toast.success(`Product ${saved.productCode} ${editingId ? 'updated' : 'created'}.`);
      } else if (activeTab === 'categories') {
        const saved = editingId
          ? await catalogApi.updateCategory(editingId, categoryForm)
          : await catalogApi.createCategory(categoryForm);
        setCategories((current) => editingId
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]);
        setNotice(`Category ${saved.name} ${editingId ? 'updated' : 'created'}.`);
        toast.success(`Category ${saved.name} ${editingId ? 'updated' : 'created'}.`);
      } else {
        const saved = editingId
          ? await catalogApi.updateUom(editingId, unitForm)
          : await catalogApi.createUom(unitForm);
        setUnits((current) => editingId
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]);
        setNotice(`Unit ${saved.unitCode} ${editingId ? 'updated' : 'created'}.`);
        toast.success(`Unit ${saved.unitCode} ${editingId ? 'updated' : 'created'}.`);
      }
      setShowForm(false);
      await loadCatalog();
    } catch (saveError) {
      const msg = message(saveError);
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const deactivateItem = async (id: string) => {
    if (!window.confirm('Deactivate this catalog record?')) return;
    setError(null);
    setNotice(null);
    try {
      if (activeTab === 'products') {
        const updated = await catalogApi.softDeleteProduct(id);
        setProducts((current) => current.map((item) => item.id === id ? updated : item));
        setNotice(`Product ${updated.productCode} deactivated.`);
      } else if (activeTab === 'categories') {
        const updated = await catalogApi.deactivateCategory(id);
        setCategories((current) => current.map((item) => item.id === id ? updated : item));
        setNotice(`Category ${updated.name} deactivated.`);
      } else {
        const updated = await catalogApi.deactivateUom(id);
        setUnits((current) => current.map((item) => item.id === id ? updated : item));
        setNotice(`Unit ${updated.unitCode} deactivated.`);
      }
      await loadCatalog();
    } catch (deleteError) {
      setError(message(deleteError));
    }
  };

  const editProduct = (item: ProductDto) => {
    setEditingId(item.id);
    setProductForm({
      productCode: item.productCode,
      name: item.name,
      categoryId: item.categoryId ?? null,
      baseUnitId: item.baseUnitId,
      secondaryUnitId: item.secondaryUnitId ?? null,
      packSize: item.packSize,
      barcode: item.barcode ?? null,
      defaultPurchasePrice: item.defaultPurchasePrice,
      defaultSalesPrice: item.defaultSalesPrice,
      minimumStock: item.minimumStock,
      isService: item.isService,
      isActive: item.isActive,
      attributesJson: item.attributesJson ?? null,
    });
    setShowForm(true);
  };

  const editCategory = (item: CategoryDto) => {
    setEditingId(item.id);
    setCategoryForm({ name: item.name, description: item.description ?? '', isActive: item.isActive });
    setShowForm(true);
  };

  const editUnit = (item: UnitOfMeasureDto) => {
    setEditingId(item.id);
    setUnitForm({
      unitCode: item.unitCode,
      name: item.name,
      allowFractional: item.allowFractional,
      aliasesJson: item.aliasesJson ?? null,
      isActive: item.isActive,
    });
    setShowForm(true);
  };

  const title = activeTab === 'products' ? 'Product' : activeTab === 'categories' ? 'Category' : 'Unit of Measure';

  return (
    <OverviewLayout
      summaryStrip={
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Products</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{products.length}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Active SKUs</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-status-success">{products.filter((p) => p.isActive).length}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Categories</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{categories.length}</p>
          </div>
          <div className="rounded-md border border-borderSubtle bg-surface px-3 py-2 shadow-card">
            <p className="text-[11px] font-medium text-ink-muted uppercase tracking-wider">Units of Measure</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-ink-primary">{units.length}</p>
          </div>
        </div>
      }
      filterBar={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-sm w-full">
            <Input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={`Search ${activeTab === 'products' ? 'products' : activeTab === 'categories' ? 'categories' : 'units'}...`}
              aria-label={`Search ${activeTab}`}
            />
          </div>
          <Button type="button" onClick={openNewForm}>+ New {activeTab === 'uom' ? 'Unit' : title}</Button>
        </div>
      }
      mainContent={
        <div className="space-y-4">
          {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900"><span>{error}</span><Button type="button" variant="outline" size="sm" onClick={() => void loadCatalog()}>Retry</Button></div>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={editingId ? `Edit ${title}` : `Create ${title}`} maxWidth="2xl">
            <form onSubmit={saveItem} className="space-y-4">
              {activeTab === 'products' ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Input label="Product code (suggested)" required value={productForm.productCode} onChange={(event) => setProductForm({ ...productForm, productCode: event.target.value })} />
                  <Input label="Product name" required value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} />
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">Category</span>
                      <button type="button" onClick={() => setQuickCatOpen((v) => !v)} className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-pine hover:underline">
                        <Plus className="h-3 w-3" /> Quick Category
                      </button>
                    </div>
                    <select value={productForm.categoryId ?? ''} onChange={(event) => setProductForm({ ...productForm, categoryId: event.target.value || null })} className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">None</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                    {quickCatOpen && (
                      <div className="flex gap-1.5 pt-1">
                        <input type="text" value={quickCatName} onChange={(e) => setQuickCatName(e.target.value)} placeholder="Category name" className="flex-1 rounded border border-borderStrong px-2 py-1 text-xs" />
                        <Button type="button" size="sm" isLoading={quickSaving} onClick={() => void saveQuickCategory()}>Add</Button>
                      </div>
                    )}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">Base unit</span>
                      <button type="button" onClick={() => setQuickUnitOpen((v) => !v)} className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-pine hover:underline">
                        <Plus className="h-3 w-3" /> Quick Unit
                      </button>
                    </div>
                    <select required value={productForm.baseUnitId} onChange={(event) => setProductForm({ ...productForm, baseUnitId: event.target.value })} className="block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select unit</option>{units.map((item) => <option key={item.id} value={item.id}>{item.unitCode} · {item.name}</option>)}</select>
                    {quickUnitOpen && (
                      <div className="flex gap-1.5 pt-1">
                        <input type="text" value={quickUnitCode} onChange={(e) => setQuickUnitCode(e.target.value)} placeholder="Code" className="w-16 rounded border border-borderStrong px-2 py-1 text-xs font-mono" />
                        <input type="text" value={quickUnitName} onChange={(e) => setQuickUnitName(e.target.value)} placeholder="Unit name" className="flex-1 rounded border border-borderStrong px-2 py-1 text-xs" />
                        <Button type="button" size="sm" isLoading={quickSaving} onClick={() => void saveQuickUnit()}>Add</Button>
                      </div>
                    )}
                  </div>
                  <label className="text-xs font-medium">Secondary unit<select value={productForm.secondaryUnitId ?? ''} onChange={(event) => setProductForm({ ...productForm, secondaryUnitId: event.target.value || null })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">None</option>{units.map((item) => <option key={item.id} value={item.id}>{item.unitCode} · {item.name}</option>)}</select></label>
                  <Input label="Purchase price" type="number" min="0" step="0.01" value={productForm.defaultPurchasePrice} onChange={(event) => setProductForm({ ...productForm, defaultPurchasePrice: Number(event.target.value) })} />
                  <Input label="Sales price" type="number" min="0" step="0.01" value={productForm.defaultSalesPrice} onChange={(event) => setProductForm({ ...productForm, defaultSalesPrice: Number(event.target.value) })} />
                  <Input label="Minimum stock" type="number" min="0" step="0.01" value={productForm.minimumStock} onChange={(event) => setProductForm({ ...productForm, minimumStock: Number(event.target.value) })} />
                  <Input label="Pack size" type="number" min="0.0001" step="0.0001" value={productForm.packSize} onChange={(event) => setProductForm({ ...productForm, packSize: Number(event.target.value) })} />
                  <Input label="Barcode" value={productForm.barcode ?? ''} onChange={(event) => setProductForm({ ...productForm, barcode: event.target.value || null })} />
                  <Input label="Attributes JSON" value={productForm.attributesJson ?? ''} onChange={(event) => setProductForm({ ...productForm, attributesJson: event.target.value || null })} />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={productForm.isService} onChange={(event) => setProductForm({ ...productForm, isService: event.target.checked })} />Service item</label>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={productForm.isActive} onChange={(event) => setProductForm({ ...productForm, isActive: event.target.checked })} />Active</label>
                </div>
              ) : activeTab === 'categories' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="Category name" required value={categoryForm.name} onChange={(event) => setCategoryForm({ ...categoryForm, name: event.target.value })} />
                  <Input label="Description" value={categoryForm.description ?? ''} onChange={(event) => setCategoryForm({ ...categoryForm, description: event.target.value })} />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={categoryForm.isActive} onChange={(event) => setCategoryForm({ ...categoryForm, isActive: event.target.checked })} />Active</label>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-3">
                  <Input label="Unit code (suggested)" required value={unitForm.unitCode} onChange={(event) => setUnitForm({ ...unitForm, unitCode: event.target.value })} />
                  <Input label="Unit name" required value={unitForm.name} onChange={(event) => setUnitForm({ ...unitForm, name: event.target.value })} />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={unitForm.allowFractional} onChange={(event) => setUnitForm({ ...unitForm, allowFractional: event.target.checked })} />Allow fractional quantities</label>
                  <Input label="Aliases JSON" value={unitForm.aliasesJson ?? ''} onChange={(event) => setUnitForm({ ...unitForm, aliasesJson: event.target.value || null })} />
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={unitForm.isActive} onChange={(event) => setUnitForm({ ...unitForm, isActive: event.target.checked })} />Active</label>
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
                <Button type="submit" isLoading={saving}>{editingId ? 'Save changes' : 'Create'}</Button>
              </div>
            </form>
          </Modal>

          {loading ? <LoadingState label="Loading catalog…" /> : (
            <DataTableShell
              columns={activeTab === 'products' ? [
                { key: 'select', header: '' },
                { key: 'productCode', header: 'Product Code', mono: true },
                { key: 'name', header: 'Name' },
                { key: 'categoryName', header: 'Category' },
                { key: 'baseUnitCode', header: 'Base Unit', mono: true },
                { key: 'defaultSalesPrice', header: 'Sales Price', align: 'right', mono: true },
                { key: 'defaultPurchasePrice', header: 'Purchase Price', align: 'right', mono: true },
                { key: 'isActive', header: 'Active' },
                { key: 'actions', header: 'Actions' },
              ] : activeTab === 'categories' ? [
                { key: 'select', header: '' },
                { key: 'name', header: 'Category Name' },
                { key: 'description', header: 'Description' },
                { key: 'isActive', header: 'Active' },
                { key: 'actions', header: 'Actions' },
              ] : [
                { key: 'select', header: '' },
                { key: 'unitCode', header: 'Unit Code', mono: true },
                { key: 'name', header: 'Name' },
                { key: 'allowFractional', header: 'Fractional' },
                { key: 'actions', header: 'Actions' },
              ]}
              emptyMessage={`No ${activeTab === 'uom' ? 'units' : activeTab} match the current search.`}
            >
              {activeTab === 'products' ? filteredProducts.map((item) => (
                <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}>
                  <td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select ${item.name}`} className="h-4 w-4 accent-pine" /></td>
                  <td className="px-3 py-2 font-mono">{item.productCode}</td><td className="px-3 py-2">{item.name}</td>
                  <td className="px-3 py-2">{item.categoryName || '—'}</td><td className="px-3 py-2 font-mono">{item.baseUnitCode || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.defaultSalesPrice}</td><td className="px-3 py-2 text-right tabular-nums">{item.defaultPurchasePrice}</td>
                  <td className="px-3 py-2"><StatusPill label={item.isActive ? 'Active' : 'Inactive'} tone={item.isActive ? 'success' : 'neutral'} /></td>
                  <td className="px-3 py-2"><div className="flex gap-1"><button type="button" title="Edit product" aria-label={`Edit ${item.name}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => editProduct(item)}><Pencil className="h-4 w-4" /></button>{item.isActive && <button type="button" title="Deactivate product" aria-label={`Deactivate ${item.name}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivateItem(item.id)}><Ban className="h-4 w-4" /></button>}</div></td>
                </tr>
              )) : activeTab === 'categories' ? filteredCategories.map((item) => (
                <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select ${item.name}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.description || '—'}</td><td className="px-3 py-2"><StatusPill label={item.isActive ? 'Active' : 'Inactive'} tone={item.isActive ? 'success' : 'neutral'} /></td><td className="px-3 py-2"><div className="flex gap-1"><button type="button" title="Edit category" aria-label={`Edit ${item.name}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => editCategory(item)}><Pencil className="h-4 w-4" /></button>{item.isActive && <button type="button" title="Deactivate category" aria-label={`Deactivate ${item.name}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivateItem(item.id)}><Ban className="h-4 w-4" /></button>}</div></td></tr>
              )) : filteredUnits.map((item) => (
                <tr key={item.id} className={selectedIds.has(item.id) ? 'bg-elevated' : undefined}><td className="px-3 py-2"><input type="checkbox" checked={selectedIds.has(item.id)} onChange={() => toggleRow(item.id)} aria-label={`Select ${item.unitCode}`} className="h-4 w-4 accent-pine" /></td><td className="px-3 py-2 font-mono">{item.unitCode}</td><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.allowFractional ? 'Yes' : 'No'}</td><td className="px-3 py-2"><div className="flex gap-1"><button type="button" title="Edit unit" aria-label={`Edit ${item.unitCode}`} className="rounded p-1 text-pine hover:bg-elevated" onClick={() => editUnit(item)}><Pencil className="h-4 w-4" /></button><button type="button" title="Deactivate unit" aria-label={`Deactivate ${item.unitCode}`} className="rounded p-1 text-status-danger hover:bg-elevated" onClick={() => void deactivateItem(item.id)}><Ban className="h-4 w-4" /></button></div></td></tr>
              ))}
            </DataTableShell>
          )}
        </div>
      }
    />
  );
};
