
import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  TrendingUp,
  Package,
  ShoppingCart,
  Download,
  CalendarDays,
  FileText,
  IndianRupee,
  RefreshCw,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts'

import api from '../services/api'

const COLORS = ['#2563eb', '#7c3aed', '#0891b2', '#d97706', '#10b981', '#e11d48']

const formatCurrency = (value) =>
  `Rs. ${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`

const formatNumber = (value) =>
  Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })

const getList = (response) => {
  const data = response?.data

  if (Array.isArray(data)) return data
  if (Array.isArray(data?.results)) return data.results

  return []
}

const getTransactionTotal = (transaction) => {
  if (transaction.items?.length) {
    return transaction.items.reduce(
      (total, item) => total + Number(item.total_price || 0),
      0
    )
  }

  return Number(transaction.total_amount || transaction.total_price || 0)
}

const parseDate = (value) => {
  if (!value) return null

  const [year, month, day] = String(value).slice(0, 10).split('-').map(Number)

  if (!year || !month || !day) return null

  return new Date(year, month - 1, day)
}

const formatDate = (value) => {
  const date = parseDate(value)

  if (!date) return '—'

  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const getMonthKey = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`

const getMonthLabel = (date) =>
  date.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })

const getTransactionDate = (transaction, type) =>
  type === 'Sale'
    ? transaction.sale_date
    : transaction.purchase_date

const getPartyName = (transaction, type) =>
  type === 'Sale'
    ? transaction.customer_name || 'Unknown customer'
    : transaction.supplier_name || 'Unknown supplier'

function SummaryCard({ card }) {
  const Icon = card.icon

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-500">{card.title}</p>

          <h3 className="mt-2 text-xl font-bold text-slate-800">
            {card.value}
          </h3>
        </div>

        <div className={`rounded-lg p-3 ${card.iconStyle}`}>
          <Icon size={22} />
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-400">{card.subtitle}</p>
    </div>
  )
}

function EmptyMessage({ children }) {
  return (
    <div className="py-10 text-center text-sm text-slate-500">
      {children}
    </div>
  )
}

export default function Reports() {
  const [period, setPeriod] = useState('year')
  const [reportType, setReportType] = useState('all')

  const [products, setProducts] = useState([])
  const [purchases, setPurchases] = useState([])
  const [sales, setSales] = useState([])
  const [stock, setStock] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadReports = async () => {
    try {
      setLoading(true)
      setError('')

      const [
        productsResponse,
        purchasesResponse,
        salesResponse,
        stockResponse,
      ] = await Promise.all([
        api.get('products/'),
        api.get('purchases/'),
        api.get('sales/'),
        api.get('stock/'),
      ])

      setProducts(getList(productsResponse))
      setPurchases(getList(purchasesResponse))
      setSales(getList(salesResponse))
      setStock(getList(stockResponse))
    } catch (err) {
      console.error('Reports loading error:', err)

      setError(
        err.response?.data?.detail ||
        'Unable to load report data. Please check the backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReports()
  }, [])

  const currentDate = new Date()
  const currentYear = currentDate.getFullYear()

  const dateRange = useMemo(() => {
    const end = new Date(currentYear, currentDate.getMonth(), 1)

    if (period === 'year') {
      return {
        start: new Date(currentYear, 0, 1),
        end: new Date(currentYear, 11, 31),
      }
    }

    if (period === 'last3') {
      return {
        start: new Date(currentYear, currentDate.getMonth() - 2, 1),
        end: new Date(currentYear, currentDate.getMonth() + 1, 0),
      }
    }

    if (period === 'last6') {
      return {
        start: new Date(currentYear, currentDate.getMonth() - 5, 1),
        end: new Date(currentYear, currentDate.getMonth() + 1, 0),
      }
    }

    return {
      start: null,
      end,
    }
  }, [period, currentYear, currentDate.getMonth()])

  const isWithinPeriod = (dateValue) => {
    if (period === 'all') return true

    const date = parseDate(dateValue)

    if (!date) return false

    return date >= dateRange.start && date <= dateRange.end
  }

  const completedPurchases = useMemo(
    () =>
      purchases.filter(
        (item) =>
          item.status === 'completed' &&
          isWithinPeriod(item.purchase_date)
      ),
    [purchases, dateRange, period]
  )

  const completedSales = useMemo(
    () =>
      sales.filter(
        (item) =>
          item.status === 'completed' &&
          isWithinPeriod(item.sale_date)
      ),
    [sales, dateRange, period]
  )

  const totalSales = completedSales.reduce(
    (sum, item) => sum + getTransactionTotal(item),
    0
  )

  const totalPurchases = completedPurchases.reduce(
    (sum, item) => sum + getTransactionTotal(item),
    0
  )

  const grossDifference = totalSales - totalPurchases

  const monthlyData = useMemo(() => {
    const months = []

    if (period === 'all') {
      const dateMap = new Map()

      ;[...completedSales, ...completedPurchases].forEach((transaction) => {
        const type = transaction.sale_date ? 'Sale' : 'Purchase'
        const date = parseDate(getTransactionDate(transaction, type))

        if (!date) return

        const key = getMonthKey(date)

        if (!dateMap.has(key)) {
          dateMap.set(key, {
            month: getMonthLabel(date),
            key,
            sales: 0,
            purchases: 0,
          })
        }

        dateMap.get(key)[type === 'Sale' ? 'sales' : 'purchases'] +=
          getTransactionTotal(transaction)
      })

      return [...dateMap.values()].sort((a, b) =>
        a.key.localeCompare(b.key)
      )
    }

    const numberOfMonths = period === 'last3' ? 3 : period === 'last6' ? 6 : 12

    for (let i = numberOfMonths - 1; i >= 0; i--) {
      const date = new Date(
        currentYear,
        currentDate.getMonth() - i,
        1
      )

      months.push({
        month: getMonthLabel(date),
        key: getMonthKey(date),
        sales: 0,
        purchases: 0,
      })
    }

    const monthMap = new Map(months.map((item) => [item.key, item]))

    completedSales.forEach((sale) => {
      const date = parseDate(sale.sale_date)
      if (!date) return

      const item = monthMap.get(getMonthKey(date))

      if (item) item.sales += getTransactionTotal(sale)
    })

    completedPurchases.forEach((purchase) => {
      const date = parseDate(purchase.purchase_date)
      if (!date) return

      const item = monthMap.get(getMonthKey(date))

      if (item) item.purchases += getTransactionTotal(purchase)
    })

    return months
  }, [
    completedSales,
    completedPurchases,
    period,
    currentYear,
    currentDate.getMonth(),
  ])

  const productPerformance = useMemo(() => {
    const productMap = new Map()

    products.forEach((product) => {
      productMap.set(Number(product.id), {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category_name || 'Uncategorized',
        sold: 0,
        revenue: 0,
      })
    })

    completedSales.forEach((sale) => {
      sale.items?.forEach((item) => {
        const productId = Number(item.product)
        const product = productMap.get(productId)

        if (!product) return

        product.sold += Number(item.base_quantity || item.quantity || 0)
        product.revenue += Number(item.total_price || 0)
      })
    })

    return [...productMap.values()]
      .filter((product) => product.sold > 0)
      .sort((a, b) => b.sold - a.sold)
  }, [products, completedSales])

  const categoryData = useMemo(() => {
    const categoryTotals = new Map()

    completedSales.forEach((sale) => {
      sale.items?.forEach((item) => {
        const product = products.find(
          (entry) => Number(entry.id) === Number(item.product)
        )

        const category = product?.category_name || 'Uncategorized'

        categoryTotals.set(
          category,
          (categoryTotals.get(category) || 0) +
            Number(item.total_price || 0)
        )
      })
    })

    const total = [...categoryTotals.values()].reduce(
      (sum, value) => sum + value,
      0
    )

    return [...categoryTotals.entries()]
      .map(([name, revenue]) => ({
        name,
        revenue,
        value: total > 0 ? (revenue / total) * 100 : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
  }, [completedSales, products])

  const filteredTransactions = useMemo(() => {
    const purchaseTransactions = purchases
      .filter((item) => isWithinPeriod(item.purchase_date))
      .map((item) => ({
        id: item.id,
        invoice: item.invoice_number || `PUR-${item.id}`,
        type: 'Purchase',
        party: getPartyName(item, 'Purchase'),
        date: item.purchase_date,
        amount: getTransactionTotal(item),
        status: item.status || 'draft',
      }))

    const saleTransactions = sales
      .filter((item) => isWithinPeriod(item.sale_date))
      .map((item) => ({
        id: item.id,
        invoice: item.invoice_number || `SAL-${item.id}`,
        type: 'Sale',
        party: getPartyName(item, 'Sale'),
        date: item.sale_date,
        amount: getTransactionTotal(item),
        status: item.status || 'draft',
      }))

    return [...purchaseTransactions, ...saleTransactions]
      .filter(
        (item) =>
          reportType === 'all' ||
          item.type.toLowerCase() === reportType
      )
      .sort((a, b) => {
        const dateA = parseDate(a.date)?.getTime() || 0
        const dateB = parseDate(b.date)?.getTime() || 0

        return dateB - dateA
      })
  }, [purchases, sales, reportType, dateRange, period])

  const handleExport = () => {
    const rows = [
      ['Invoice', 'Type', 'Customer / Supplier', 'Date', 'Status', 'Amount'],
      ...filteredTransactions.map((item) => [
        item.invoice,
        item.type,
        item.party,
        item.date || '',
        item.status,
        item.amount,
      ]),
    ]

    const csvContent = rows
      .map((row) =>
        row
          .map((value) => `"${String(value).replaceAll('"', '""')}"`)
          .join(',')
      )
      .join('\n')

    const blob = new Blob(['\uFEFF' + csvContent], {
      type: 'text/csv;charset=utf-8;',
    })

    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = 'ganesh-trade-transactions-report.csv'
    link.click()

    URL.revokeObjectURL(url)
  }

  const summaryCards = [
    {
      title: 'Total Sales',
      value: formatCurrency(totalSales),
      subtitle: 'Completed sales in selected period',
      icon: TrendingUp,
      iconStyle: 'bg-green-50 text-green-600',
    },
    {
      title: 'Total Purchases',
      value: formatCurrency(totalPurchases),
      subtitle: 'Completed purchases in selected period',
      icon: ShoppingCart,
      iconStyle: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Sales - Purchases',
      value: formatCurrency(grossDifference),
      subtitle: 'Difference before operating expenses',
      icon: IndianRupee,
      iconStyle: 'bg-purple-50 text-purple-600',
    },
    {
      title: 'Products',
      value: formatNumber(products.length),
      subtitle: 'Registered products',
      icon: Package,
      iconStyle: 'bg-amber-50 text-amber-600',
    },
  ]

  return (
    <div className="space-y-6">

      {/* Page Introduction */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            Business Reports
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Analyze sales, purchases, inventory, and product performance.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadReports}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={17}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={handleExport}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Download size={17} />
            Export Transactions CSV
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <CalendarDays size={18} className="text-slate-500" />
          Report Period
        </div>

        <select
          value={period}
          onChange={(event) => setPeriod(event.target.value)}
          className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm outline-none focus:border-blue-500"
        >
          <option value="last3">Last 3 months</option>
          <option value="last6">Last 6 months</option>
          <option value="year">Current year</option>
          <option value="all">All records</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <RefreshCw size={24} className="mx-auto mb-3 animate-spin" />
          Loading report data...
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.title} card={card} />
            ))}
          </div>

          {/* Sales and Purchase Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-6">
              <h3 className="text-lg font-semibold text-slate-800">
                Sales vs Purchases
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Monthly comparison of completed transactions.
              </p>
            </div>

            <div className="h-[320px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                  />

                  <XAxis dataKey="month" />

                  <YAxis
                    tickFormatter={(value) =>
                      value >= 1000
                        ? `${(value / 1000).toFixed(1)}k`
                        : formatNumber(value)
                    }
                  />

                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                  />

                  <Legend />

                  <Bar
                    dataKey="sales"
                    name="Sales"
                    fill="#2563eb"
                    radius={[5, 5, 0, 0]}
                  />

                  <Bar
                    dataKey="purchases"
                    name="Purchases"
                    fill="#10b981"
                    radius={[5, 5, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {monthlyData.length === 0 && (
              <EmptyMessage>No transaction data available for this period.</EmptyMessage>
            )}
          </div>

          {/* Category Distribution and Top Products */}
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-semibold text-slate-800">
                Sales by Category
              </h3>

              <p className="mt-1 text-sm text-slate-500">
                Distribution of completed sales revenue by category.
              </p>

              {categoryData.length === 0 ? (
                <EmptyMessage>No category sales data available.</EmptyMessage>
              ) : (
                <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
                  <div className="h-[240px] w-full sm:w-1/2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={categoryData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          outerRadius={85}
                          innerRadius={48}
                          paddingAngle={3}
                        >
                          {categoryData.map((entry, index) => (
                            <Cell
                              key={entry.name}
                              fill={COLORS[index % COLORS.length]}
                            />
                          ))}
                        </Pie>

                        <Tooltip
                          formatter={(value, name, item) => [
                            `${Number(value).toFixed(1)}% (${formatCurrency(item.payload.revenue)})`,
                            name,
                          ]}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="w-full space-y-4 sm:w-1/2">
                    {categoryData.map((category, index) => (
                      <div
                        key={category.name}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{
                              backgroundColor: COLORS[index % COLORS.length],
                            }}
                          />

                          <span className="text-sm text-slate-600">
                            {category.name}
                          </span>
                        </div>

                        <span className="text-sm font-semibold text-slate-800">
                          {category.value.toFixed(1)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-5">
                <h3 className="text-lg font-semibold text-slate-800">
                  Top Selling Products
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  Products ranked by quantity sold in base units.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[400px] text-left text-sm">
                  <thead className="border-b border-slate-100 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="py-3">Product</th>
                      <th className="py-3">Sold</th>
                      <th className="py-3 text-right">Revenue</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {productPerformance.slice(0, 6).map((product) => (
                      <tr key={product.id}>
                        <td className="py-4">
                          <p className="font-medium text-slate-800">
                            {product.name}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {product.sku}
                          </p>
                        </td>

                        <td className="py-4 text-slate-600">
                          {formatNumber(product.sold)}
                        </td>

                        <td className="py-4 text-right font-medium text-slate-800">
                          {formatCurrency(product.revenue)}
                        </td>
                      </tr>
                    ))}

                    {productPerformance.length === 0 && (
                      <tr>
                        <td colSpan="3">
                          <EmptyMessage>No completed sales recorded.</EmptyMessage>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>

          {/* Inventory Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-5 flex items-center gap-3">
              <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                <Package size={21} />
              </div>

              <div>
                <h3 className="text-lg font-semibold text-slate-800">
                  Inventory Summary
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  Current stock by product.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[500px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Current Stock</th>
                    <th className="px-4 py-3">Threshold</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {stock.map((product) => (
                    <tr key={product.product_id}>
                      <td className="px-4 py-4 font-medium text-slate-800">
                        {product.product_name}
                      </td>

                      <td className="px-4 py-4 text-slate-500">
                        {product.sku}
                      </td>

                      <td className="px-4 py-4 font-semibold text-slate-700">
                        {formatNumber(product.current_stock)}{' '}
                        {product.base_unit}
                      </td>

                      <td className="px-4 py-4 text-slate-600">
                        {formatNumber(product.low_stock_threshold)}
                      </td>

                      <td className="px-4 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            product.current_stock <= 0
                              ? 'bg-red-50 text-red-700'
                              : product.is_low_stock
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-green-50 text-green-700'
                          }`}
                        >
                          {product.current_stock <= 0
                            ? 'Out of Stock'
                            : product.is_low_stock
                              ? 'Low Stock'
                              : 'Available'}
                        </span>
                      </td>
                    </tr>
                  ))}

                  {stock.length === 0 && (
                    <tr>
                      <td colSpan="5">
                        <EmptyMessage>No stock records available.</EmptyMessage>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Transaction Report */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-lg font-semibold text-slate-800">
                  Transaction Report
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  Sales and purchase invoices in the selected period.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <FileText size={19} className="text-slate-400" />

                <select
                  value={reportType}
                  onChange={(event) => setReportType(event.target.value)}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-blue-500"
                >
                  <option value="all">All Transactions</option>
                  <option value="sale">Sales Only</option>
                  <option value="purchase">Purchases Only</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Invoice</th>
                    <th className="px-5 py-4">Type</th>
                    <th className="px-5 py-4">Customer / Supplier</th>
                    <th className="px-5 py-4">Date</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-right">Amount</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.map((transaction) => (
                    <tr
                      key={`${transaction.type}-${transaction.id}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="px-5 py-4 font-medium text-slate-800">
                        {transaction.invoice}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            transaction.type === 'Sale'
                              ? 'bg-green-50 text-green-700'
                              : 'bg-blue-50 text-blue-700'
                          }`}
                        >
                          {transaction.type}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-slate-600">
                        {transaction.party}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap text-slate-500">
                        {formatDate(transaction.date)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-medium ${
                            transaction.status === 'completed'
                              ? 'bg-green-50 text-green-700'
                              : transaction.status === 'cancelled'
                                ? 'bg-red-50 text-red-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {transaction.status.replace('_', ' ')}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right font-semibold text-slate-800">
                        {formatCurrency(transaction.amount)}
                      </td>
                    </tr>
                  ))}

                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan="6">
                        <EmptyMessage>No transactions found.</EmptyMessage>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Report Note */}
          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex gap-3">
              <BarChart3
                size={21}
                className="mt-0.5 shrink-0 text-blue-600"
              />

              <div>
                <h4 className="text-sm font-semibold text-blue-900">
                  Report Information
                </h4>

                <p className="mt-1 text-sm leading-6 text-blue-800">
                  Reports are calculated from actual completed purchase and
                  sales records. Stock figures represent current inventory.
                  Sales minus purchases is a transaction difference before
                  operating expenses, not net profit.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}