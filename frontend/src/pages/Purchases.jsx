import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Search,
  Eye,
  Pencil,
  Trash2,
  ShoppingCart,
  X,
  Package,
  FileText,
  Trash,
  RefreshCw,
} from 'lucide-react'
import api from '../services/api'

const today = () => new Date().toISOString().split('T')[0]

const emptyItem = {
  productId: '',
  quantity: '',
  purchaseUnit: 'carton',
  unitPrice: '',
}

const emptyForm = {
  invoiceNumber: '',
  supplierId: '',
  purchaseDate: today(),
  notes: '',
  items: [{ ...emptyItem }],
}

const formatCurrency = (amount) =>
  `Rs. ${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const getRows = (response) => {
  const data = response?.data
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.results)) return data.results
  return []
}

const getErrorMessage = (error) => {
  const data = error?.response?.data
  if (!data) return error?.message || 'Something went wrong.'
  if (typeof data === 'string') return data
  if (data.detail) return data.detail
  return Object.entries(data)
    .map(([field, messages]) => {
      const value = Array.isArray(messages) ? messages.join(' ') : String(messages)
      return `${field.replaceAll('_', ' ')}: ${value}`
    })
    .join('\n')
}

const normalizeProduct = (product) => ({
  id: Number(product.id),
  name: product.name,
  sku: product.sku,
  baseUnit: product.base_unit,
  unitsPerCarton: Number(product.units_per_carton || 1),
  purchasePrice: Number(product.purchase_price || 0),
})

const normalizeSupplier = (supplier) => ({
  id: Number(supplier.id),
  companyName: supplier.company_name,
})

const normalizePurchase = (purchase) => {
  const items = (purchase.items || []).map((item) => ({
    id: item.id,
    productId: Number(item.product),
    productName: item.product_name,
    quantity: Number(item.quantity || 0),
    purchaseUnit: item.purchase_unit,
    unitPrice: Number(item.unit_price || 0),
    conversionFactor: Number(item.conversion_factor || 1),
    baseQuantity: Number(item.base_quantity || 0),
    total: Number(item.total_price ?? Number(item.quantity || 0) * Number(item.unit_price || 0)),
  }))

  return {
    id: Number(purchase.id),
    invoiceNumber: purchase.invoice_number,
    supplierId: Number(purchase.supplier),
    supplierName: purchase.supplier_name,
    purchaseDate: purchase.purchase_date,
    status: purchase.status,
    notes: purchase.notes || '',
    items,
    total: items.reduce((sum, item) => sum + item.total, 0),
  }
}

const getItemDetails = (item, products) => {
  const product = products.find((entry) => entry.id === Number(item.productId))
  if (!product || !item.quantity || Number(item.quantity) <= 0) {
    return { product: product || null, baseQuantity: 0, total: 0, conversionFactor: 0 }
  }

  const conversionFactor =
    item.purchaseUnit === 'carton' && product.baseUnit === 'bottle'
      ? Number(product.unitsPerCarton)
      : 1

  const quantity = Number(item.quantity)
  const baseQuantity = quantity * conversionFactor
  // The purchase price is per selected purchase unit, not per base unit.
  const total = quantity * Number(item.unitPrice || 0)

  return { product, baseQuantity, total, conversionFactor }
}

const getPurchaseUnitOptions = (product) => {
  if (!product) return []
  return product.baseUnit === 'bottle'
    ? ['carton', 'bottle']
    : [product.baseUnit]
}

export default function Purchases() {
  const [purchases, setPurchases] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pageError, setPageError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [editingPurchase, setEditingPurchase] = useState(null)
  const [selectedPurchase, setSelectedPurchase] = useState(null)
  const [form, setForm] = useState(emptyForm)

  const loadData = useCallback(async () => {
    setLoading(true)
    setPageError('')
    try {
      const [purchaseResponse, supplierResponse, productResponse] = await Promise.all([
        api.get('purchases/'),
        api.get('suppliers/'),
        api.get('products/'),
      ])

      setPurchases(getRows(purchaseResponse).map(normalizePurchase))
      setSuppliers(getRows(supplierResponse).map(normalizeSupplier))
      setProducts(getRows(productResponse).map(normalizeProduct))
    } catch (error) {
      setPageError(getErrorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredPurchases = useMemo(() => {
    const query = search.trim().toLowerCase()
    return purchases.filter((purchase) => {
      const supplierName =
        suppliers.find((supplier) => supplier.id === purchase.supplierId)?.companyName ||
        purchase.supplierName ||
        ''
      const matchesSearch =
        purchase.invoiceNumber.toLowerCase().includes(query) ||
        supplierName.toLowerCase().includes(query)
      const matchesStatus = statusFilter === 'all' || purchase.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [purchases, suppliers, search, statusFilter])

  const totalPurchaseValue = purchases
    .filter((purchase) => purchase.status === 'completed')
    .reduce((sum, purchase) => sum + purchase.total, 0)

  const draftCount = purchases.filter((purchase) => purchase.status === 'draft').length

  const calculateTotal = (items) =>
    items.reduce((sum, item) => sum + getItemDetails(item, products).total, 0)

  const getSupplierName = (supplierId, fallback = '') =>
    suppliers.find((supplier) => supplier.id === Number(supplierId))?.companyName ||
    fallback ||
    'Unknown supplier'

  const openAddModal = () => {
    setEditingPurchase(null)
    setForm({
      ...emptyForm,
      invoiceNumber: `PUR-${Date.now().toString().slice(-6)}`,
      purchaseDate: today(),
      items: [{ ...emptyItem }],
    })
    setShowModal(true)
  }

  const openEditModal = (purchase) => {
    if (purchase.status !== 'draft') {
      window.alert('Only draft purchases can be edited.')
      return
    }

    setEditingPurchase(purchase)
    setForm({
      invoiceNumber: purchase.invoiceNumber,
      supplierId: String(purchase.supplierId),
      purchaseDate: purchase.purchaseDate,
      notes: purchase.notes || '',
      items: purchase.items.map((item) => ({
        productId: String(item.productId),
        quantity: String(item.quantity),
        purchaseUnit: item.purchaseUnit,
        unitPrice: String(item.unitPrice),
      })),
    })
    setShowModal(true)
  }

  const closeFormModal = () => {
    if (saving) return
    setShowModal(false)
    setEditingPurchase(null)
  }

  const handleFormChange = (event) => {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
  }

  
const handleItemChange = (index, field, value) => {
  setForm((previous) => {
    const updatedItems = previous.items.map((item, itemIndex) =>
      itemIndex === index ? { ...item, [field]: value } : item,
    )

    const product = products.find(
      (entry) => entry.id === Number(updatedItems[index].productId),
    )

    if (field === 'productId') {
      const selectedProduct = products.find(
        (entry) => entry.id === Number(value),
      )

      const purchaseUnit =
        selectedProduct?.baseUnit === 'bottle'
          ? 'carton'
          : selectedProduct?.baseUnit || ''

      const conversionFactor =
        purchaseUnit === 'carton' && selectedProduct?.baseUnit === 'bottle'
          ? selectedProduct.unitsPerCarton
          : 1

      updatedItems[index] = {
        ...updatedItems[index],
        purchaseUnit,
        unitPrice: selectedProduct
          ? String(selectedProduct.purchasePrice * conversionFactor)
          : '',
      }
    }

    if (field === 'purchaseUnit' && product) {
      const conversionFactor =
        value === 'carton' && product.baseUnit === 'bottle'
          ? product.unitsPerCarton
          : 1

      updatedItems[index].unitPrice = String(
        product.purchasePrice * conversionFactor,
      )
    }

    return { ...previous, items: updatedItems }
  })
}


  const addItem = () => {
    setForm((previous) => ({
      ...previous,
      items: [...previous.items, { ...emptyItem }],
    }))
  }

  const removeItem = (index) => {
    setForm((previous) => ({
      ...previous,
      items: previous.items.filter((_, itemIndex) => itemIndex !== index),
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return

    if (!form.invoiceNumber.trim()) {
      window.alert('Please enter an invoice number.')
      return
    }
    if (!form.supplierId) {
      window.alert('Please select a supplier.')
      return
    }
    if (!form.items.length) {
      window.alert('Please add at least one purchase item.')
      return
    }

    const invalidItem = form.items.some((item) => {
      const product = products.find((entry) => entry.id === Number(item.productId))
      const validUnits = getPurchaseUnitOptions(product)
      return (
        !product ||
        !item.quantity ||
        Number(item.quantity) <= 0 ||
        item.unitPrice === '' ||
        !Number.isFinite(Number(item.unitPrice)) ||
        Number(item.unitPrice) < 0 ||
        !validUnits.includes(item.purchaseUnit)
      )
    })

    if (invalidItem) {
      window.alert('Please check all product, quantity, purchase unit and price fields.')
      return
    }

    const duplicateInvoice = purchases.some(
      (purchase) =>
        purchase.invoiceNumber.toLowerCase() === form.invoiceNumber.trim().toLowerCase() &&
        purchase.id !== editingPurchase?.id,
    )
    if (duplicateInvoice) {
      window.alert('This invoice number already exists.')
      return
    }

    const payload = {
      invoice_number: form.invoiceNumber.trim(),
      supplier: Number(form.supplierId),
      purchase_date: form.purchaseDate,
      notes: form.notes.trim(),
      items: form.items.map((item) => ({
        product: Number(item.productId),
        quantity: Number(item.quantity),
        purchase_unit: item.purchaseUnit,
        unit_price: Number(item.unitPrice),
      })),
    }

    setSaving(true)
    setPageError('')
    try {
      if (editingPurchase) {
        await api.patch(`purchases/${editingPurchase.id}/`, payload)
      } else {
        await api.post('purchases/', payload)
      }
      setShowModal(false)
      setEditingPurchase(null)
      setForm(emptyForm)
      await loadData()
    } catch (error) {
      window.alert(getErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const completePurchase = async (purchase) => {
    if (purchase.status !== 'draft') return
    const confirmed = window.confirm(
      `Complete purchase ${purchase.invoiceNumber}? This will add its items to stock.`,
    )
    if (!confirmed) return

    try {
      await api.post(`purchases/${purchase.id}/complete/`)
      await loadData()
    } catch (error) {
      window.alert(getErrorMessage(error))
    }
  }

  const cancelPurchase = async (purchase) => {
    if (purchase.status !== 'draft') {
      window.alert('Only draft purchases can be cancelled.')
      return
    }
    if (!window.confirm(`Cancel purchase ${purchase.invoiceNumber}?`)) return

    try {
      await api.post(`purchases/${purchase.id}/cancel/`)
      await loadData()
    } catch (error) {
      window.alert(getErrorMessage(error))
    }
  }

  const deletePurchase = async (purchase) => {
    if (purchase.status !== 'draft') {
      window.alert('Only draft purchases can be deleted.')
      return
    }
    if (!window.confirm(`Delete purchase ${purchase.invoiceNumber}?`)) return

    try {
      await api.delete(`purchases/${purchase.id}/`)
      setPurchases((previous) => previous.filter((item) => item.id !== purchase.id))
      if (selectedPurchase?.id === purchase.id) {
        setSelectedPurchase(null)
        setShowDetails(false)
      }
    } catch (error) {
      window.alert(getErrorMessage(error))
    }
  }

  const openDetails = (purchase) => {
    setSelectedPurchase(purchase)
    setShowDetails(true)
  }

  const getStatusClass = (status) => {
    const classes = {
      completed: 'bg-green-50 text-green-700',
      draft: 'bg-amber-50 text-amber-700',
      cancelled: 'bg-red-50 text-red-700',
    }
    return classes[status] || 'bg-slate-100 text-slate-600'
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Purchases</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-800">{purchases.length}</h2>
            </div>
            <div className="rounded-lg bg-blue-50 p-3 text-blue-600">
              <ShoppingCart size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Completed Purchase Value</p>
              <h2 className="mt-2 text-xl font-bold text-slate-800">
                {formatCurrency(totalPurchaseValue)}
              </h2>
            </div>
            <div className="rounded-lg bg-green-50 p-3 text-green-600">
              <Package size={23} />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Draft Purchases</p>
              <h2 className="mt-2 text-2xl font-bold text-slate-800">{draftCount}</h2>
            </div>
            <div className="rounded-lg bg-amber-50 p-3 text-amber-600">
              <FileText size={23} />
            </div>
          </div>
        </div>
      </div>

      {/* Purchase List */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-800">Purchase Records</h2>
            <p className="mt-1 text-sm text-slate-500">
              Manage supplier invoices and incoming stock.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              title="Refresh purchases"
              className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={openAddModal}
              className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700"
            >
              <Plus size={18} />
              New Purchase
            </button>
          </div>
        </div>

        {pageError && (
          <div className="border-b border-red-100 bg-red-50 px-5 py-3 text-sm text-red-700">
            {pageError}
          </div>
        )}

        <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row">
          <div className="relative max-w-md flex-1">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Search invoice or supplier..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full rounded-lg border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-4 font-semibold">Invoice</th>
                <th className="px-5 py-4 font-semibold">Supplier</th>
                <th className="px-5 py-4 font-semibold">Date</th>
                <th className="px-5 py-4 font-semibold">Items</th>
                <th className="px-5 py-4 font-semibold">Total Amount</th>
                <th className="px-5 py-4 font-semibold">Status</th>
                <th className="px-5 py-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-slate-500">
                    Loading purchase records...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredPurchases.map((purchase) => (
                    <tr key={purchase.id} className="hover:bg-slate-50">
                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {purchase.invoiceNumber}
                      </td>
                      <td className="px-5 py-4 text-slate-700">
                        {getSupplierName(purchase.supplierId, purchase.supplierName)}
                      </td>
                      <td className="px-5 py-4 text-slate-600">{purchase.purchaseDate}</td>
                      <td className="px-5 py-4 text-slate-600">
                        {purchase.items.length} products
                      </td>
                      <td className="px-5 py-4 font-semibold text-slate-800">
                        {formatCurrency(purchase.total)}
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${getStatusClass(purchase.status)}`}
                        >
                          {purchase.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openDetails(purchase)}
                            title="View purchase"
                            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                          >
                            <Eye size={17} />
                          </button>
                          {purchase.status === 'draft' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(purchase)}
                                title="Edit purchase"
                                className="rounded-lg p-2 text-blue-600 hover:bg-blue-50"
                              >
                                <Pencil size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => completePurchase(purchase)}
                                title="Complete purchase"
                                className="rounded-lg p-2 text-green-600 hover:bg-green-50"
                              >
                                <ShoppingCart size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => cancelPurchase(purchase)}
                                title="Cancel purchase"
                                className="rounded-lg p-2 text-amber-600 hover:bg-amber-50"
                              >
                                <X size={17} />
                              </button>
                              <button
                                type="button"
                                onClick={() => deletePurchase(purchase)}
                                title="Delete purchase"
                                className="rounded-lg p-2 text-red-600 hover:bg-red-50"
                              >
                                <Trash2 size={17} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredPurchases.length === 0 && (
                    <tr>
                      <td colSpan="7" className="px-5 py-12 text-center text-slate-500">
                        No purchase records found.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
          Showing {filteredPurchases.length} of {purchases.length} purchases
        </div>
      </div>

      {/* New / Edit Purchase Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-5xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">
                  {editingPurchase ? 'Edit Purchase' : 'Create Purchase'}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Enter invoice details and add purchased products.
                </p>
              </div>
              <button
                type="button"
                onClick={closeFormModal}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 p-5">
              {/* Invoice Information */}
              <div>
                <h3 className="mb-4 font-semibold text-slate-800">Invoice Information</h3>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Invoice Number *
                    </label>
                    <input
                      name="invoiceNumber"
                      value={form.invoiceNumber}
                      onChange={handleFormChange}
                      className={inputClass}
                      placeholder="PUR-001"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Supplier *
                    </label>
                    <select
                      name="supplierId"
                      value={form.supplierId}
                      onChange={handleFormChange}
                      className={inputClass}
                      required
                    >
                      <option value="">Select supplier</option>
                      {suppliers.map((supplier) => (
                        <option key={supplier.id} value={supplier.id}>
                          {supplier.companyName}
                        </option>
                      ))}
                    </select>
                    {suppliers.length === 0 && (
                      <p className="mt-1 text-xs text-amber-700">
                        Add an active supplier before creating a purchase.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      Purchase Date *
                    </label>
                    <input
                      type="date"
                      name="purchaseDate"
                      value={form.purchaseDate}
                      onChange={handleFormChange}
                      className={inputClass}
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Product Items */}
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-slate-800">Purchase Items</h3>
                  <button
                    type="button"
                    onClick={addItem}
                    className="flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-2 text-sm font-medium text-blue-600 hover:bg-blue-50"
                  >
                    <Plus size={16} />
                    Add Product
                  </button>
                </div>

                <div className="space-y-4">
                  {form.items.map((item, index) => {
                    const details = getItemDetails(item, products)
                    const unitOptions = getPurchaseUnitOptions(details.product)
                    return (
                      <div key={index} className="rounded-xl border border-slate-200 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-sm font-semibold text-slate-700">
                            Product {index + 1}
                          </p>
                          {form.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeItem(index)}
                              className="flex items-center gap-1 text-xs text-red-600 hover:text-red-700"
                            >
                              <Trash size={14} />
                              Remove
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Product *
                            </label>
                            <select
                              value={item.productId}
                              onChange={(event) =>
                                handleItemChange(index, 'productId', event.target.value)
                              }
                              className={inputClass}
                              required
                            >
                              <option value="">Select product</option>
                              {products.map((product) => (
                                <option key={product.id} value={product.id}>
                                  {product.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Purchase Unit *
                            </label>
                            <select
                              value={item.purchaseUnit}
                              onChange={(event) =>
                                handleItemChange(index, 'purchaseUnit', event.target.value)
                              }
                              className={inputClass}
                              required
                              disabled={!details.product}
                            >
                              {unitOptions.map((unit) => (
                                <option key={unit} value={unit}>
                                  {unit.charAt(0).toUpperCase() + unit.slice(1)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Quantity *
                            </label>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={item.quantity}
                              onChange={(event) =>
                                handleItemChange(index, 'quantity', event.target.value)
                              }
                              className={inputClass}
                              placeholder="Enter quantity"
                              required
                            />
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-medium text-slate-600">
                              Price per {item.purchaseUnit || 'unit'} *
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={item.unitPrice}
                              onChange={(event) =>
                                handleItemChange(index, 'unitPrice', event.target.value)
                              }
                              className={inputClass}
                              placeholder="Enter price"
                              required
                            />
                          </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-3">
                          <div>
                            <p className="text-xs text-slate-500">Conversion Factor</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {details.conversionFactor || '—'}
                              {details.product
                                ? ` ${details.product.baseUnit}(s) per ${item.purchaseUnit}`
                                : ''}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-500">Total Base Quantity</p>
                            <p className="mt-1 font-semibold text-slate-800">
                              {details.baseQuantity}
                              {details.product ? ` ${details.product.baseUnit}(s)` : ''}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-slate-500">Item Subtotal</p>
                            <p className="mt-1 font-bold text-blue-600">
                              {formatCurrency(details.total)}
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  Notes
                </label>
                <textarea
                  name="notes"
                  value={form.notes}
                  onChange={handleFormChange}
                  rows="3"
                  className={inputClass}
                  placeholder="Additional purchase information..."
                />
              </div>

              {/* Grand Total */}
              <div className="flex justify-end">
                <div className="w-full max-w-sm rounded-xl bg-blue-50 p-5">
                  <p className="text-sm text-slate-600">Purchase Grand Total</p>
                  <h2 className="mt-2 text-2xl font-bold text-blue-700">
                    {formatCurrency(calculateTotal(form.items))}
                  </h2>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeFormModal}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || suppliers.length === 0 || products.length === 0}
                  className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving
                    ? 'Saving...'
                    : editingPurchase
                      ? 'Update Purchase'
                      : 'Save as Draft'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase Details Modal */}
      {showDetails && selectedPurchase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-900/50 p-4">
          <div className="my-6 w-full max-w-3xl rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Purchase Details</h2>
                <p className="mt-1 text-sm text-slate-500">
                  Invoice: {selectedPurchase.invoiceNumber}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDetails(false)}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-500">Supplier</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {getSupplierName(selectedPurchase.supplierId, selectedPurchase.supplierName)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Purchase Date</p>
                  <p className="mt-1 font-medium text-slate-800">
                    {selectedPurchase.purchaseDate}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <span
                    className={`mt-1 inline-block rounded-full px-3 py-1 text-xs font-medium capitalize ${getStatusClass(selectedPurchase.status)}`}
                  >
                    {selectedPurchase.status}
                  </span>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[550px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Quantity</th>
                      <th className="px-4 py-3">Base Quantity</th>
                      <th className="px-4 py-3">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedPurchase.items.map((item, index) => {
                      const product = products.find((entry) => entry.id === item.productId)
                      const details = getItemDetails(item, products)
                      return (
                        <tr key={item.id || index}>
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {item.productName || product?.name || 'Unknown product'}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {item.quantity} {item.purchaseUnit}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {item.baseQuantity || details.baseQuantity}{' '}
                            {product?.baseUnit || ''}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">
                            {formatCurrency(item.total ?? details.total)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {selectedPurchase.notes && (
                <div>
                  <p className="text-xs text-slate-500">Notes</p>
                  <p className="mt-1 text-sm text-slate-700">{selectedPurchase.notes}</p>
                </div>
              )}

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <div>
                  <p className="text-sm text-slate-500">Grand Total</p>
                  <h2 className="mt-1 text-2xl font-bold text-blue-700">
                    {formatCurrency(selectedPurchase.total)}
                  </h2>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
