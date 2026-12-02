
import { useEffect, useMemo, useState } from 'react'
import {
  Package,
  ShoppingCart,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'

import api from '../services/api'

const colorStyles = {
  blue: { bg: 'bg-blue-50', icon: 'text-blue-600' },
  violet: { bg: 'bg-violet-50', icon: 'text-violet-600' },
  emerald: { bg: 'bg-emerald-50', icon: 'text-emerald-600' },
  amber: { bg: 'bg-amber-50', icon: 'text-amber-600' },
}

const currency = (value) =>
  `Rs. ${Number(value || 0).toLocaleString('en-IN', {
    maximumFractionDigits: 2,
  })}`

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

const formatDate = (date) => {
  if (!date) return '—'

  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) return '—'

  return parsedDate.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

const getDate = (transaction, type) =>
  type === 'Purchase'
    ? transaction.purchase_date
    : transaction.sale_date

function SummaryCard({ card }) {
  const Icon = card.icon
  const colors = colorStyles[card.color]

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-slate-500">
            {card.title}
          </p>

          <h3 className="mt-3 text-2xl font-bold text-slate-800">
            {card.value}
          </h3>

          <p className="mt-2 text-xs text-slate-500">
            {card.change}
          </p>
        </div>

        <div className={`rounded-xl p-3 ${colors.bg}`}>
          <Icon size={22} className={colors.icon} />
        </div>
      </div>
    </div>
  )
}

function SalesChart({ data }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-slate-800">
          Sales Overview
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Monthly completed sales performance
        </p>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data}>
            <defs>
              <linearGradient
                id="salesGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="#2563eb"
                  stopOpacity={0.25}
                />
                <stop
                  offset="95%"
                  stopColor="#2563eb"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              vertical={false}
            />

            <XAxis
              dataKey="month"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12 }}
            />

            <YAxis
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 12 }}
              tickFormatter={(value) =>
                value >= 1000
                  ? `${(value / 1000).toFixed(0)}k`
                  : value
              }
            />

            <Tooltip
              formatter={(value) => [
                currency(value),
                'Sales',
              ]}
            />

            <Area
              type="monotone"
              dataKey="sales"
              stroke="#2563eb"
              strokeWidth={2.5}
              fill="url(#salesGradient)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function RecentTransactions({ transactions }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5">
        <h2 className="text-lg font-semibold text-slate-800">
          Recent Transactions
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Latest purchases and sales
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-5 py-3">Invoice</th>
              <th className="px-5 py-3">Type</th>
              <th className="px-5 py-3">Party</th>
              <th className="px-5 py-3">Date</th>
              <th className="px-5 py-3">Amount</th>
              <th className="px-5 py-3">Status</th>
            </tr>
          </thead>

          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td
                  colSpan="6"
                  className="px-5 py-8 text-center text-slate-500"
                >
                  No transactions available.
                </td>
              </tr>
            ) : (
              transactions.map((transaction) => (
                <tr
                  key={`${transaction.type}-${transaction.id}`}
                  className="border-t border-slate-100"
                >
                  <td className="px-5 py-4 font-medium text-slate-700">
                    {transaction.invoice}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        transaction.type === 'Purchase'
                          ? 'bg-violet-50 text-violet-700'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {transaction.type}
                    </span>
                  </td>

                  <td className="px-5 py-4 text-slate-600">
                    {transaction.party}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                    {formatDate(transaction.date)}
                  </td>

                  <td className="whitespace-nowrap px-5 py-4 font-medium text-slate-700">
                    {currency(transaction.amount)}
                  </td>

                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        transaction.status === 'completed'
                          ? 'bg-emerald-50 text-emerald-700'
                          : transaction.status === 'cancelled'
                            ? 'bg-red-50 text-red-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {transaction.status.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function LowStockTable({ products }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5">
        <div className="flex items-center gap-2">
          <AlertTriangle size={19} className="text-amber-500" />

          <h2 className="text-lg font-semibold text-slate-800">
            Low Stock Alerts
          </h2>
        </div>

        <p className="mt-1 text-sm text-slate-500">
          Products that need replenishment
        </p>
      </div>

      <div className="divide-y divide-slate-100">
        {products.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-slate-500">
            No low-stock products.
          </p>
        ) : (
          products.map((product) => (
            <div
              key={product.product_id}
              className="flex items-center justify-between gap-3 px-5 py-4"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-800">
                  {product.product_name}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {product.sku}
                </p>
              </div>

              <div className="shrink-0 text-right">
                <p className="font-semibold text-amber-600">
                  {Number(product.current_stock || 0).toLocaleString()}{' '}
                  {product.base_unit || 'units'}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  Threshold: {product.low_stock_threshold}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const [products, setProducts] = useState([])
  const [purchases, setPurchases] = useState([])
  const [sales, setSales] = useState([])
  const [stock, setStock] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = async () => {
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
      console.error('Dashboard loading error:', err)

      setError(
        err.response?.data?.detail ||
        'Unable to load dashboard data. Please check the backend connection.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const currentYear = new Date().getFullYear()

  const completedPurchases = useMemo(
    () => purchases.filter((item) => item.status === 'completed'),
    [purchases]
  )

  const completedSales = useMemo(
    () => sales.filter((item) => item.status === 'completed'),
    [sales]
  )

  const totalPurchaseAmount = completedPurchases.reduce(
    (total, item) => total + getTransactionTotal(item),
    0
  )

  const totalSalesAmount = completedSales.reduce(
    (total, item) => total + getTransactionTotal(item),
    0
  )

  const monthlySales = useMemo(() => {
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ]

    const monthlyTotals = months.map((month) => ({
      month,
      sales: 0,
    }))

    completedSales.forEach((sale) => {
      if (!sale.sale_date) return

      const date = new Date(sale.sale_date)

      if (
        Number.isNaN(date.getTime()) ||
        date.getFullYear() !== currentYear
      ) {
        return
      }

      monthlyTotals[date.getMonth()].sales +=
        getTransactionTotal(sale)
    })

    return monthlyTotals
  }, [completedSales, currentYear])

  const lowStockProducts = useMemo(
    () => stock.filter((item) => item.is_low_stock),
    [stock]
  )

  const recentTransactions = useMemo(() => {
    const purchaseTransactions = purchases.map((item) => ({
      id: item.id,
      invoice: item.invoice_number || `PUR-${item.id}`,
      type: 'Purchase',
      party: item.supplier_name || 'Unknown supplier',
      date: getDate(item, 'Purchase'),
      amount: getTransactionTotal(item),
      status: item.status || 'draft',
    }))

    const saleTransactions = sales.map((item) => ({
      id: item.id,
      invoice: item.invoice_number || `SAL-${item.id}`,
      type: 'Sale',
      party: item.customer_name || 'Unknown customer',
      date: getDate(item, 'Sale'),
      amount: getTransactionTotal(item),
      status: item.status || 'draft',
    }))

    return [...purchaseTransactions, ...saleTransactions]
      .sort((a, b) => {
        const dateA = new Date(a.date || 0).getTime()
        const dateB = new Date(b.date || 0).getTime()
        return dateB - dateA
      })
      .slice(0, 6)
  }, [purchases, sales])

  const summaryCards = [
    {
      title: 'Total Products',
      value: products.length.toLocaleString(),
      change: 'Registered products',
      icon: Package,
      color: 'blue',
    },
    {
      title: 'Total Purchases',
      value: currency(totalPurchaseAmount),
      change: 'Completed purchases',
      icon: ShoppingCart,
      color: 'violet',
    },
    {
      title: 'Total Sales',
      value: currency(totalSalesAmount),
      change: 'Completed sales',
      icon: TrendingUp,
      color: 'emerald',
    },
    {
      title: 'Low Stock Items',
      value: lowStockProducts.length.toLocaleString(),
      change: 'Requires attention',
      icon: AlertTriangle,
      color: 'amber',
    },
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">
            Dashboard
          </h1>

          <p className="mt-1 text-sm text-slate-500">
            Overview of your inventory and business performance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
            {new Date().toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </div>

          <button
            onClick={loadDashboard}
            disabled={loading}
            className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">
          <RefreshCw size={24} className="mx-auto mb-3 animate-spin" />
          Loading dashboard data...
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            {summaryCards.map((card) => (
              <SummaryCard key={card.title} card={card} />
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <SalesChart data={monthlySales} />
            </div>

            <div>
              <LowStockTable products={lowStockProducts} />
            </div>
          </div>

          <RecentTransactions transactions={recentTransactions} />

          <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
            <div className="flex items-start gap-3">
              <TrendingUp size={20} className="mt-1 text-blue-600" />

              <div>
                <h3 className="font-semibold text-blue-900">
                  Inventory Management
                </h3>

                <p className="mt-1 text-sm text-blue-800">
                  Monitor purchases, sales, stock levels and business
                  activity from one central dashboard.
                </p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
