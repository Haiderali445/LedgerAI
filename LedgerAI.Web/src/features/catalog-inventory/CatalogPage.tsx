import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { OverviewLayout } from '@/app/layouts/OverviewLayout';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DataTableShell } from '@/components/data-table/DataTableShell';
import { ModuleSubTabs } from '@/components/navigation/ModuleSubTabs';
import { ROUTES } from '@/constants/routes';
import { catalogApi } from '@/core/api/endpoints/catalogApi';
import { ApiClientError } from '@/core/api/apiClient';
import type {
  CategoryDto,
  CreateUpdateCategoryDto,
  CreateUpdateProductDto,
  CreateUpdateUnitOfMeasureDto,
  ProductDto,
  UnitOfMeasureDto,
} from '@/types/api.types';

type CatalogTab = 'products' | 'categories' | 'uom';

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

export const CatalogPage: React.FC = () => {
  const searchRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<CatalogTab>('products');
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

  const openNewForm = () => {
    setEditingId(null);
    setProductForm(emptyProduct());
    setCategoryForm(emptyCategory());
    setUnitForm(emptyUnit());
    setShowForm(true);
    setError(null);
  };

  const saveItem = async (event: React.FormEvent) => {
    event.preventDefault();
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
      } else if (activeTab === 'categories') {
        const saved = editingId
          ? await catalogApi.updateCategory(editingId, categoryForm)
          : await catalogApi.createCategory(categoryForm);
        setCategories((current) => editingId
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]);
        setNotice(`Category ${saved.name} ${editingId ? 'updated' : 'created'}.`);
      } else {
        const saved = editingId
          ? await catalogApi.updateUom(editingId, unitForm)
          : await catalogApi.createUom(unitForm);
        setUnits((current) => editingId
          ? current.map((item) => item.id === saved.id ? saved : item)
          : [...current, saved]);
        setNotice(`Unit ${saved.unitCode} ${editingId ? 'updated' : 'created'}.`);
      }
      setShowForm(false);
    } catch (saveError) {
      setError(message(saveError));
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
        await catalogApi.deactivateUom(id);
        setUnits((current) => current.filter((item) => item.id !== id));
        setNotice('Unit of measure deactivated.');
      }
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
        <ModuleSubTabs
          tabs={[
            { label: 'Products', active: activeTab === 'products', onClick: () => { setActiveTab('products'); setShowForm(false); } },
            { label: 'Categories', active: activeTab === 'categories', onClick: () => { setActiveTab('categories'); setShowForm(false); } },
            { label: 'Units of Measure', active: activeTab === 'uom', onClick: () => { setActiveTab('uom'); setShowForm(false); } },
            { label: 'Warehouses & Stock', to: ROUTES.APP.INVENTORY },
          ]}
        />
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
          {error && <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}
          {notice && <p role="status" aria-live="polite" className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {showForm && (
            <form onSubmit={saveItem} className="space-y-4 rounded-lg border border-stone-200 bg-white p-4 shadow-sm">
              <h2 className="text-sm font-bold">{editingId ? `Edit ${title}` : `Create ${title}`}</h2>
              {activeTab === 'products' ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Input label="Product code" required value={productForm.productCode} onChange={(event) => setProductForm({ ...productForm, productCode: event.target.value })} />
                  <Input label="Product name" required value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} />
                  <label className="text-xs font-medium">Category<select value={productForm.categoryId ?? ''} onChange={(event) => setProductForm({ ...productForm, categoryId: event.target.value || null })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">None</option>{categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                  <label className="text-xs font-medium">Base unit<select required value={productForm.baseUnitId} onChange={(event) => setProductForm({ ...productForm, baseUnitId: event.target.value })} className="mt-1 block w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm"><option value="">Select unit</option>{units.map((item) => <option key={item.id} value={item.id}>{item.unitCode} · {item.name}</option>)}</select></label>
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
                  <Input label="Unit code" required value={unitForm.unitCode} onChange={(event) => setUnitForm({ ...unitForm, unitCode: event.target.value })} />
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
          )}

          {loading ? <p role="status" className="py-8 text-center text-sm text-stone-600">Loading catalog…</p> : (
            <DataTableShell
              columns={activeTab === 'products' ? [
                { key: 'productCode', header: 'Product Code', mono: true },
                { key: 'name', header: 'Name' },
                { key: 'categoryName', header: 'Category' },
                { key: 'baseUnitCode', header: 'Base Unit', mono: true },
                { key: 'defaultSalesPrice', header: 'Sales Price', align: 'right', mono: true },
                { key: 'defaultPurchasePrice', header: 'Purchase Price', align: 'right', mono: true },
                { key: 'isActive', header: 'Active' },
                { key: 'actions', header: 'Actions' },
              ] : activeTab === 'categories' ? [
                { key: 'name', header: 'Category Name' },
                { key: 'description', header: 'Description' },
                { key: 'isActive', header: 'Active' },
                { key: 'actions', header: 'Actions' },
              ] : [
                { key: 'unitCode', header: 'Unit Code', mono: true },
                { key: 'name', header: 'Name' },
                { key: 'allowFractional', header: 'Fractional' },
                { key: 'actions', header: 'Actions' },
              ]}
              emptyMessage={`No ${activeTab === 'uom' ? 'units' : activeTab} match the current search.`}
            >
              {activeTab === 'products' ? filteredProducts.map((item) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 font-mono">{item.productCode}</td><td className="px-3 py-2">{item.name}</td>
                  <td className="px-3 py-2">{item.categoryName || '—'}</td><td className="px-3 py-2 font-mono">{item.baseUnitCode || '—'}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{item.defaultSalesPrice}</td><td className="px-3 py-2 text-right tabular-nums">{item.defaultPurchasePrice}</td>
                  <td className="px-3 py-2">{item.isActive ? 'Active' : 'Inactive'}</td>
                  <td className="px-3 py-2"><div className="flex gap-2"><button type="button" className="text-emerald-900 underline" onClick={() => editProduct(item)}>Edit</button>{item.isActive && <button type="button" className="text-red-800 underline" onClick={() => void deactivateItem(item.id)}>Deactivate</button>}</div></td>
                </tr>
              )) : activeTab === 'categories' ? filteredCategories.map((item) => (
                <tr key={item.id}><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.description || '—'}</td><td className="px-3 py-2">{item.isActive ? 'Active' : 'Inactive'}</td><td className="px-3 py-2"><div className="flex gap-2"><button type="button" className="text-emerald-900 underline" onClick={() => editCategory(item)}>Edit</button>{item.isActive && <button type="button" className="text-red-800 underline" onClick={() => void deactivateItem(item.id)}>Deactivate</button>}</div></td></tr>
              )) : filteredUnits.map((item) => (
                <tr key={item.id}><td className="px-3 py-2 font-mono">{item.unitCode}</td><td className="px-3 py-2">{item.name}</td><td className="px-3 py-2">{item.allowFractional ? 'Yes' : 'No'}</td><td className="px-3 py-2"><div className="flex gap-2"><button type="button" className="text-emerald-900 underline" onClick={() => editUnit(item)}>Edit</button><button type="button" className="text-red-800 underline" onClick={() => void deactivateItem(item.id)}>Deactivate</button></div></td></tr>
              ))}
            </DataTableShell>
          )}
        </div>
      }
    />
  );
};
