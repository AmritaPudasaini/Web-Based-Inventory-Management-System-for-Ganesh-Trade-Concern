
import { useEffect, useMemo, useState } from 'react'
import {
  Search,
  Package,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Plus,
  X,
  Eye,
  ArrowDownToLine,
  ArrowUpFromLine,
  History,
  RefreshCw,
} from 'lucide-react'
import api from '../services/api'

const emptyForm = {
  productId: '',
  type: 'adjustment_in',
  quantity: '',
  reference: '',
  notes: '',
}

const formatNumber = (value) =>
  Number(value || 0).toLocaleString('en-US', {
    maximumFractionDigits: 2,
  })

const getCurrentStock = (product) =>
  Number(product.currentStock || 0)

const getStockDisplay = (quantity, unitsPerCarton = 12) => {
  const total = Number(quantity || 0)
  const factor = Number(unitsPerCarton || 12)

  if (factor <= 0) {
    return `${formatNumber(total)} bottles`
  }

  const cartons = Math.floor(total / factor)
  const bottles = total % factor

  if (cartons === 0) {
    return `${formatNumber(total)} bottles`
  }

  if (bottles === 0) {
    return `${formatNumber(cartons)} cartons`
  }

  return `${formatNumber(cartons)} cartons, ${formatNumber(bottles)} bottles`
}

const movementLabels = {
  opening: 'Opening Stock',
  purchase: 'Purchase',
  sale: 'Sale',
  adjustment_in: 'Stock Adjustment In',
  adjustment_out: 'Stock Adjustment Out',
}

const getErrorMessage = (error) => {
  const data = error.response?.data

  if (typeof data === 'string') return data
  if (data?.detail) return data.detail

  if (data && typeof data === 'object') {
    return Object.entries(data)
      .map(([key, value]) => {
        const message = Array.isArray(value) ? value.join(', ') : String(value)
        return `${key}: ${message}`
      })
      .join(' ')
  }

  return error.message || 'Something went wrong. Please try again.'
}

export default function Stock() {
  const [products, setProducts] = useState([])
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [actionError, setActionError] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [movementFilter, setMovementFilter] = useState('all')
  const [showModal, setShowModal] = useState(false)
  const [showHistoryModal, setShowHistoryModal] = useState(false)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [submitting, setSubmitting] = useState(false)

  const loadStockData = async () => {
    try {
      setLoading(true)
      setError('')

      const [
        productsResponse,
        stockResponse,
        movementsResponse,
      ] = await Promise.all([
        api.get('products/'),
        api.get('stock/'),
        api.get('stock/movements/'),
      ])

      const stockMap = new Map(
        stockResponse.data.map((item) => [
          item.product_id,
          item,
        ]),
      )

      const movementData = movementsResponse.data.map((item) => ({
        id: item.id,
        productId: item.product_id,
        productName: item.product_name,
        sku: item.sku,
        type: item.movement_type,
        quantity: Number(item.quantity),
        reference: item.reference || '',
        date: new Date(item.created_at).toLocaleString(),
        notes: item.notes || '',
      }))

      const productData = productsResponse.data
        .filter((product) => product.is_active)
        .map((product) => {
          const stock = stockMap.get(product.id)

          const productMovements = movementData.filter(
            (movement) => movement.productId === product.id,
          )

          const getTotal = (type) =>
            productMovements
              .filter((movement) => movement.type === type)
              .reduce((sum, movement) => sum + movement.quantity, 0)

          return {
            id: product.id,
            name: product.name,
            sku: product.sku,
            category: product.category_name || '',
            baseUnit: product.base_unit,
            unitsPerCarton: Number(product.units_per_carton || 12),
            openingStock: getTotal('opening'),
            purchasedStock: getTotal('purchase'),
            soldStock: getTotal('sale'),
            adjustmentIn: getTotal('adjustment_in'),
            adjustmentOut: getTotal('adjustment_out'),
            currentStock: Number(stock?.current_stock || 0),
            minimumStock: Number(stock?.low_stock_threshold || 0),
          }
        })

      setProducts(productData)
      setMovements(movementData)
    } catch (err) {
      console.error('Failed to load stock data:', err)
      setError(getErrorMessage(err) || 'Unable to load stock data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadStockData()
  }, [])

  const stockProducts = useMemo(() => products, [products])

  const filteredProducts = useMemo(() => {
    const search = searchTerm.toLowerCase().trim()

    return stockProducts.filter((product) => {
      return (
        product.name.toLowerCase().includes(search) ||
        product.sku.toLowerCase().includes(search)
      )
    })
  }, [stockProducts, searchTerm])

  const filteredMovements = useMemo(() => {
    const search = searchTerm.toLowerCase().trim()

    return movements.filter((movement) => {
      const matchesSearch =
        movement.productName.toLowerCase().includes(search) ||
        movement.sku.toLowerCase().includes(search) ||
        movement.reference.toLowerCase().includes(search)

      const matchesType =
        movementFilter === 'all' ||
        movement.type === movementFilter

      return matchesSearch && matchesType
    })
  }, [movements, searchTerm, movementFilter])

  const totalProducts = products.length

  const totalStock = products.reduce(
    (sum, product) => sum + getCurrentStock(product),
    0,
  )

  const lowStockProducts = products.filter(
    (product) =>
      product.currentStock <= product.minimumStock,
  )

  const outOfStockProducts = products.filter(
    (product) => product.currentStock <= 0,
  )

  const totalPurchased = products.reduce(
    (sum, product) => sum + product.purchasedStock,
    0,
  )

  const totalSold = products.reduce(
    (sum, product) => sum + product.soldStock,
    0,
  )

  const openAdjustmentModal = () => {
    setActionError('')
    setForm(emptyForm)
    setShowModal(true)
  }

  const closeAdjustmentModal = () => {
    if (submitting) return

    setShowModal(false)
    setForm(emptyForm)
    setActionError('')
  }

  const handleFormChange = (event) => {
    const { name, value } = event.target

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setActionError('')

    if (!form.productId) {
      setActionError('Please select a product.')
      return
    }

    const quantity = Number(form.quantity)

    if (!Number.isFinite(quantity) || quantity <= 0) {
      setActionError('Please enter a quantity greater than zero.')
      return
    }

    if (form.reference.trim().length > 100) {
      setActionError('Reference cannot exceed 100 characters.')
      return
    }

    const product = products.find(
      (item) => item.id === Number(form.productId),
    )

    if (!product) {
      setActionError('Selected product could not be found.')
      return
    }

    if (
      form.type === 'adjustment_out' &&
      quantity > product.currentStock
    ) {
      setActionError('Adjustment quantity cannot exceed available stock.')
      return
    }

    try {
      setSubmitting(true)

      await api.post('stock/adjustments/', {
        product_id: Number(form.productId),
        movement_type: form.type,
        quantity,
        reference: form.reference.trim(),
        notes: form.notes.trim(),
      })

      await loadStockData()

      setShowModal(false)
      setForm(emptyForm)
      setActionError('')
    } catch (err) {
      console.error('Failed to save stock adjustment:', err)
      setActionError(getErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const openProductHistory = (product) => {
    setSelectedProduct(product)
    setShowHistoryModal(true)
  }

  const closeProductHistory = () => {
    setSelectedProduct(null)
    setShowHistoryModal(false)
  }

  const selectedProductMovements = selectedProduct
    ? movements.filter(
        (movement) => movement.productId === selectedProduct.id,
      )
    : []

  const getStockStatus = (product) => {
    if (product.currentStock <= 0) {
      return {
        label: 'Out of Stock',
        className: 'bg-red-100 text-red-700',
      }
    }

    if (product.currentStock <= product.minimumStock) {
      return {
        label: 'Low Stock',
        className: 'bg-amber-100 text-amber-700',
      }
    }

    return {
      label: 'In Stock',
      className: 'bg-green-100 text-green-700',
    }
  }

  const getMovementColor = (type) => {
    if (type === 'purchase' || type === 'opening' || type === 'adjustment_in') {
      return 'text-green-600'
    }

    return 'text-red-600'
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            Stock Management
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Monitor stock levels, movements, and inventory adjustments.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadStockData}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            Refresh
          </button>

          <button
            onClick={openAdjustmentModal}
            disabled={loading || products.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus size={18} />
            Adjust Stock
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span>{error}</span>
          <button
            onClick={loadStockData}
            className="font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading && (
        <div className="rounded-lg border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
          Loading stock information...
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Total Products</p>
                  <h2 className="mt-2 text-2xl font-bold text-gray-800">
                    {formatNumber(totalProducts)}
                  </h2>
                </div>
                <div className="rounded-lg bg-blue-100 p-3 text-blue-600">
                  <Package size={22} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Total Stock Units</p>
                  <h2 className="mt-2 text-2xl font-bold text-gray-800">
                    {formatNumber(totalStock)}
                  </h2>
                </div>
                <div className="rounded-lg bg-green-100 p-3 text-green-600">
                  <TrendingUp size={22} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Low Stock Products</p>
                  <h2 className="mt-2 text-2xl font-bold text-amber-600">
                    {formatNumber(lowStockProducts.length)}
                  </h2>
                </div>
                <div className="rounded-lg bg-amber-100 p-3 text-amber-600">
                  <AlertTriangle size={22} />
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">Out of Stock</p>
                  <h2 className="mt-2 text-2xl font-bold text-red-600">
                    {formatNumber(outOfStockProducts.length)}
                  </h2>
                </div>
                <div className="rounded-lg bg-red-100 p-3 text-red-600">
                  <TrendingDown size={22} />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Purchased Units</p>
              <p className="mt-2 text-xl font-bold text-green-600">
                {formatNumber(totalPurchased)}
              </p>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="text-sm text-gray-500">Total Sold Units</p>
              <p className="mt-2 text-xl font-bold text-red-600">
                {formatNumber(totalSold)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold text-gray-800">
                  Stock Overview
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Current stock balances for active products.
                </p>
              </div>

              <div className="relative w-full sm:max-w-xs">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search products or SKU..."
                  className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3">Opening</th>
                    <th className="px-5 py-3">Purchased</th>
                    <th className="px-5 py-3">Sold</th>
                    <th className="px-5 py-3">Current Stock</th>
                    <th className="px-5 py-3">Minimum</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredProducts.map((product) => {
                    const status = getStockStatus(product)

                    return (
                      <tr key={product.id} className="hover:bg-gray-50">
                        <td className="px-5 py-4">
                          <p className="font-medium text-gray-800">
                            {product.name}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            {product.sku}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatNumber(product.openingStock)}
                        </td>

                        <td className="px-5 py-4 text-green-600">
                          {formatNumber(product.purchasedStock)}
                        </td>

                        <td className="px-5 py-4 text-red-600">
                          {formatNumber(product.soldStock)}
                        </td>

                        <td className="px-5 py-4 font-semibold text-gray-800">
                          {formatNumber(product.currentStock)}
                          <p className="mt-1 text-xs font-normal text-gray-500">
                            {product.baseUnit === 'bottle'
                              ? getStockDisplay(
                                  product.currentStock,
                                  product.unitsPerCarton,
                                )
                              : product.baseUnit}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-gray-600">
                          {formatNumber(product.minimumStock)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <button
                            onClick={() => openProductHistory(product)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
                          >
                            <Eye size={14} />
                            History
                          </button>
                        </td>
                      </tr>
                    )
                  })}

                  {filteredProducts.length === 0 && (
                    <tr>
                      <td
                        colSpan="8"
                        className="px-5 py-10 text-center text-gray-500"
                      >
                        No products found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-col justify-between gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold text-gray-800">
                  Stock Movement History
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Purchases, sales, opening stock, and adjustments.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <History size={18} className="text-gray-400" />
                <select
                  value={movementFilter}
                  onChange={(event) => setMovementFilter(event.target.value)}
                  className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  <option value="all">All Movements</option>
                  <option value="opening">Opening Stock</option>
                  <option value="purchase">Purchases</option>
                  <option value="sale">Sales</option>
                  <option value="adjustment_in">Adjustment In</option>
                  <option value="adjustment_out">Adjustment Out</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[800px] text-left text-sm">
                <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Date</th>
                    <th className="px-5 py-3">Product</th>
                    <th className="px-5 py-3">Movement</th>
                    <th className="px-5 py-3">Quantity</th>
                    <th className="px-5 py-3">Reference</th>
                    <th className="px-5 py-3">Notes</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredMovements.map((movement) => (
                    <tr key={movement.id} className="hover:bg-gray-50">
                      <td className="whitespace-nowrap px-5 py-4 text-gray-500">
                        {movement.date}
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-800">
                          {movement.productName}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {movement.sku}
                        </p>
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {movementLabels[movement.type] || movement.type}
                      </td>

                      <td
                        className={`px-5 py-4 font-semibold ${getMovementColor(movement.type)}`}
                      >
                        {movement.type === 'sale' ||
                        movement.type === 'adjustment_out'
                          ? '−'
                          : '+'}
                        {formatNumber(movement.quantity)}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {movement.reference || '—'}
                      </td>

                      <td className="max-w-xs px-5 py-4 text-gray-500">
                        {movement.notes || '—'}
                      </td>
                    </tr>
                  ))}

                  {filteredMovements.length === 0 && (
                    <tr>
                      <td
                        colSpan="6"
                        className="px-5 py-10 text-center text-gray-500"
                      >
                        No stock movements found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  Stock Adjustment
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Record a manual stock increase or decrease.
                </p>
              </div>

              <button
                onClick={closeAdjustmentModal}
                disabled={submitting}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Product
                </label>
                <select
                  name="productId"
                  value={form.productId}
                  onChange={handleFormChange}
                  required
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                >
                  <option value="">Select a product</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Adjustment Type
                </label>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((previous) => ({
                        ...previous,
                        type: 'adjustment_in',
                      }))
                    }
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium ${
                      form.type === 'adjustment_in'
                        ? 'border-green-500 bg-green-50 text-green-700'
                        : 'border-gray-300 text-gray-600'
                    }`}
                  >
                    <ArrowDownToLine size={17} />
                    Stock In
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setForm((previous) => ({
                        ...previous,
                        type: 'adjustment_out',
                      }))
                    }
                    className={`flex items-center justify-center gap-2 rounded-lg border px-3 py-3 text-sm font-medium ${
                      form.type === 'adjustment_out'
                        ? 'border-red-500 bg-red-50 text-red-700'
                        : 'border-gray-300 text-gray-600'
                    }`}
                  >
                    <ArrowUpFromLine size={17} />
                    Stock Out
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Quantity
                </label>
                <input
                  type="number"
                  name="quantity"
                  min="0.01"
                  step="0.01"
                  value={form.quantity}
                  onChange={handleFormChange}
                  required
                  placeholder="Enter quantity in base units"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Enter quantity in the product's base unit
                  (for example, bottles for rum).
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Reference
                </label>
                <input
                  type="text"
                  name="reference"
                  maxLength="100"
                  value={form.reference}
                  onChange={handleFormChange}
                  placeholder="e.g. ADJ-001"
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-gray-700">
                  Notes
                </label>
                <textarea
                  name="notes"
                  rows="3"
                  value={form.notes}
                  onChange={handleFormChange}
                  placeholder="Reason for stock adjustment..."
                  className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                />
              </div>

              {actionError && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {actionError}
                </div>
              )}

              <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
                <button
                  type="button"
                  onClick={closeAdjustmentModal}
                  disabled={submitting}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Adjustment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showHistoryModal && selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 p-5">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">
                  {selectedProduct.name} - Stock History
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  SKU: {selectedProduct.sku}
                </p>
              </div>

              <button
                onClick={closeProductHistory}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4">
              <div className="rounded-lg bg-gray-50 p-3">
                <p className="text-xs text-gray-500">Opening</p>
                <p className="mt-1 font-semibold text-gray-800">
                  {formatNumber(selectedProduct.openingStock)}
                </p>
              </div>

              <div className="rounded-lg bg-green-50 p-3">
                <p className="text-xs text-gray-500">Purchased</p>
                <p className="mt-1 font-semibold text-green-700">
                  {formatNumber(selectedProduct.purchasedStock)}
                </p>
              </div>

              <div className="rounded-lg bg-red-50 p-3">
                <p className="text-xs text-gray-500">Sold</p>
                <p className="mt-1 font-semibold text-red-700">
                  {formatNumber(selectedProduct.soldStock)}
                </p>
              </div>

              <div className="rounded-lg bg-blue-50 p-3">
                <p className="text-xs text-gray-500">Current Stock</p>
                <p className="mt-1 font-semibold text-blue-700">
                  {formatNumber(selectedProduct.currentStock)}
                </p>
              </div>
            </div>

            <div className="px-5 pb-5">
              <h3 className="mb-3 font-semibold text-gray-800">
                Movement Records
              </h3>

              <div className="overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full min-w-[650px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Movement</th>
                      <th className="px-4 py-3">Quantity</th>
                      <th className="px-4 py-3">Reference</th>
                      <th className="px-4 py-3">Notes</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-gray-100">
                    {selectedProductMovements.map((movement) => (
                      <tr key={movement.id}>
                        <td className="whitespace-nowrap px-4 py-3 text-gray-500">
                          {movement.date}
                        </td>

                        <td className="px-4 py-3 text-gray-700">
                          {movementLabels[movement.type] || movement.type}
                        </td>

                        <td
                          className={`px-4 py-3 font-semibold ${getMovementColor(movement.type)}`}
                        >
                          {movement.type === 'sale' ||
                          movement.type === 'adjustment_out'
                            ? '−'
                            : '+'}
                          {formatNumber(movement.quantity)}
                        </td>

                        <td className="px-4 py-3 text-gray-600">
                          {movement.reference || '—'}
                        </td>

                        <td className="px-4 py-3 text-gray-500">
                          {movement.notes || '—'}
                        </td>
                      </tr>
                    ))}

                    {selectedProductMovements.length === 0 && (
                      <tr>
                        <td
                          colSpan="5"
                          className="px-4 py-8 text-center text-gray-500"
                        >
                          No movement records for this product.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end border-t border-gray-100 p-5">
              <button
                onClick={closeProductHistory}
                className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-200"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
