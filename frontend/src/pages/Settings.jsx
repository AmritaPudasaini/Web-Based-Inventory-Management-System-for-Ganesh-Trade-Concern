import { useEffect, useState } from 'react'
import {
  Building2,
  Package,
  FileText,
  Bell,
  Save,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react'
import api from '../services/api'

const initialCompany = {
  companyName: 'Ganesh Trade Concern',
  ownerName: 'Ganesh Pudasaini',
  address: 'Anbukhaireni, Tanahun, Nepal',
  phone: '',
  email: '',
  panNumber: '',
}

const initialInventory = {
  defaultUnit: 'bottle',
  unitsPerCarton: 12,
  lowStockThreshold: 24,
}

const initialInvoice = {
  prefix: 'INV',
  startingNumber: 1,
  currency: 'NPR',
  showCompanyDetails: true,
  showPanNumber: true,
}

const initialNotifications = {
  lowStock: true,
  outOfStock: true,
  newPurchase: true,
  newSale: true,
}

const inputClass =
  'w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100'

const sectionClass =
  'rounded-xl border border-slate-200 bg-white p-5 shadow-sm'

function SectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
        <Icon size={21} />
      </div>
      <div>
        <h3 className="font-semibold text-slate-800">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
    </div>
  )
}

function Field({ label, name, value, onChange, placeholder, type = 'text' }) {
  return (
    <div>
      <label
        htmlFor={name}
        className="mb-1.5 block text-sm font-medium text-slate-700"
      >
        {label}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder || label}
        className={inputClass}
      />
    </div>
  )
}

function Toggle({ label, description, checked, onChange }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-slate-100 py-4 last:border-0">
      <div>
        <p className="text-sm font-medium text-slate-800">{label}</p>
        <p className="mt-1 text-xs text-slate-500">{description}</p>
      </div>

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition ${
          checked ? 'bg-blue-600' : 'bg-slate-300'
        }`}
      >
        <span
          className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${
            checked ? 'left-6' : 'left-1'
          }`}
        />
      </button>
    </div>
  )
}

function settingsToState(data) {
  return {
    company: {
      companyName: data.company_name,
      ownerName: data.owner_name,
      address: data.address,
      phone: data.phone,
      email: data.email,
      panNumber: data.pan_number,
    },
    inventory: {
      defaultUnit: data.default_unit,
      unitsPerCarton: Number(data.units_per_carton),
      lowStockThreshold: Number(data.low_stock_threshold),
    },
    invoice: {
      prefix: data.invoice_prefix,
      startingNumber: data.starting_invoice_number,
      currency: data.currency,
      showCompanyDetails: data.show_company_details,
      showPanNumber: data.show_pan_number,
    },
    notifications: {
      lowStock: data.notify_low_stock,
      outOfStock: data.notify_out_of_stock,
      newPurchase: data.notify_new_purchase,
      newSale: data.notify_new_sale,
    },
  }
}

function stateToPayload(company, inventory, invoice, notifications) {
  return {
    company_name: company.companyName,
    owner_name: company.ownerName,
    address: company.address,
    phone: company.phone,
    email: company.email,
    pan_number: company.panNumber,

    default_unit: inventory.defaultUnit,
    units_per_carton: inventory.unitsPerCarton,
    low_stock_threshold: inventory.lowStockThreshold,

    invoice_prefix: invoice.prefix,
    starting_invoice_number: invoice.startingNumber,
    currency: invoice.currency,
    show_company_details: invoice.showCompanyDetails,
    show_pan_number: invoice.showPanNumber,

    notify_low_stock: notifications.lowStock,
    notify_out_of_stock: notifications.outOfStock,
    notify_new_purchase: notifications.newPurchase,
    notify_new_sale: notifications.newSale,
  }
}

export default function Settings() {
  const [company, setCompany] = useState(initialCompany)
  const [inventory, setInventory] = useState(initialInventory)
  const [invoice, setInvoice] = useState(initialInvoice)
  const [notifications, setNotifications] = useState(initialNotifications)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')

  const applySettings = (data) => {
    const settings = settingsToState(data)
    setCompany(settings.company)
    setInventory(settings.inventory)
    setInvoice(settings.invoice)
    setNotifications(settings.notifications)
  }

  useEffect(() => {
    const loadSettings = async () => {
      try {
        setLoading(true)
        setError('')

        const response = await api.get('settings/')
        applySettings(response.data)
      } catch (err) {
        console.error('Failed to load settings:', err)
        setError(
          err.response?.data?.detail ||
          'Unable to load settings. Please refresh the page and try again.',
        )
      } finally {
        setLoading(false)
      }
    }

    loadSettings()
  }, [])

  const updateCompany = (event) => {
    const { name, value } = event.target
    setCompany((previous) => ({ ...previous, [name]: value }))
    setSaved(false)
    setError('')
  }

  const updateInventory = (event) => {
    const { name, value } = event.target

    setInventory((previous) => ({
      ...previous,
      [name]: name === 'defaultUnit' ? value : Number(value),
    }))

    setSaved(false)
    setError('')
  }

  const updateInvoice = (event) => {
    const { name, value, type, checked } = event.target

    setInvoice((previous) => ({
      ...previous,
      [name]:
        type === 'checkbox'
          ? checked
          : type === 'number'
            ? Number(value)
            : value,
    }))

    setSaved(false)
    setError('')
  }

  const updateNotification = (name, value) => {
    setNotifications((previous) => ({
      ...previous,
      [name]: value,
    }))
    setSaved(false)
    setError('')
  }

  const handleSave = async (event) => {
    event.preventDefault()

    if (inventory.unitsPerCarton < 1) {
      setError('Units per carton must be greater than zero.')
      return
    }

    if (inventory.lowStockThreshold < 0) {
      setError('Low stock threshold cannot be negative.')
      return
    }

    if (invoice.startingNumber < 1) {
      setError('Starting invoice number must be at least 1.')
      return
    }

    try {
      setSaving(true)
      setSaved(false)
      setError('')

      const payload = stateToPayload(
        company,
        inventory,
        invoice,
        notifications,
      )

      const response = await api.put('settings/', payload)

      applySettings(response.data)
      setSaved(true)
    } catch (err) {
      console.error('Failed to save settings:', err)

      const responseData = err.response?.data
      const message =
        responseData?.detail ||
        (responseData && typeof responseData === 'object'
          ? Object.entries(responseData)
              .map(([field, messages]) =>
                `${field}: ${Array.isArray(messages) ? messages.join(', ') : messages}`,
              )
              .join(' | ')
          : null) ||
        'Unable to save settings. Please try again.'

      setError(message)
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    const confirmed = window.confirm(
      'Reset all settings to their original default values? This will update the saved settings in the database.',
    )

    if (!confirmed) return

    try {
      setSaving(true)
      setSaved(false)
      setError('')

      const payload = stateToPayload(
        initialCompany,
        initialInventory,
        initialInvoice,
        initialNotifications,
      )

      const response = await api.put('settings/', payload)

      applySettings(response.data)
      setSaved(true)
    } catch (err) {
      console.error('Failed to reset settings:', err)
      setError(
        err.response?.data?.detail ||
        'Unable to reset settings. Please try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Loading system settings...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-800">
          System Settings
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Manage company details, inventory preferences, invoices, and notifications.
        </p>
      </div>

      {saved && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle2 size={18} />
          Settings saved successfully.
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* Company Information */}
        <section className={sectionClass}>
          <SectionHeading
            icon={Building2}
            title="Company Information"
            description="Basic business information used throughout the system."
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Company Name"
              name="companyName"
              value={company.companyName}
              onChange={updateCompany}
            />

            <Field
              label="Owner Name"
              name="ownerName"
              value={company.ownerName}
              onChange={updateCompany}
            />

            <Field
              label="Phone Number"
              name="phone"
              value={company.phone}
              onChange={updateCompany}
              placeholder="Enter company phone number"
            />

            <Field
              label="Email Address"
              name="email"
              type="email"
              value={company.email}
              onChange={updateCompany}
              placeholder="Enter company email"
            />

            <Field
              label="PAN Number"
              name="panNumber"
              value={company.panNumber}
              onChange={updateCompany}
              placeholder="Enter PAN number"
            />

            <Field
              label="Business Address"
              name="address"
              value={company.address}
              onChange={updateCompany}
            />
          </div>
        </section>

        {/* Inventory Settings */}
        <section className={sectionClass}>
          <SectionHeading
            icon={Package}
            title="Inventory Settings"
            description="Configure default stock units and low-stock warning preferences."
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="defaultUnit"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Default Base Unit
              </label>

              <select
                id="defaultUnit"
                name="defaultUnit"
                value={inventory.defaultUnit}
                onChange={updateInventory}
                className={inputClass}
              >
                <option value="bottle">Bottle</option>
                <option value="piece">Piece</option>
                <option value="packet">Packet</option>
                <option value="kg">Kilogram</option>
                <option value="liter">Liter</option>
              </select>
            </div>

            <Field
              label="Units Per Carton"
              name="unitsPerCarton"
              type="number"
              value={inventory.unitsPerCarton}
              onChange={updateInventory}
            />

            <Field
              label="Low Stock Threshold (Base Units)"
              name="lowStockThreshold"
              type="number"
              value={inventory.lowStockThreshold}
              onChange={updateInventory}
            />
          </div>

          <p className="mt-5 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
            Carton conversion is configured per product in the Products module.
            The units-per-carton value here is a default preference, not a
            replacement for each product's saved conversion factor.
          </p>
        </section>

        {/* Invoice Settings */}
        <section className={sectionClass}>
          <SectionHeading
            icon={FileText}
            title="Invoice Settings"
            description="Configure invoice numbering and displayed business information."
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field
              label="Invoice Prefix"
              name="prefix"
              value={invoice.prefix}
              onChange={updateInvoice}
              placeholder="e.g. INV"
            />

            <Field
              label="Starting Invoice Number"
              name="startingNumber"
              type="number"
              value={invoice.startingNumber}
              onChange={updateInvoice}
            />

            <div>
              <label
                htmlFor="currency"
                className="mb-1.5 block text-sm font-medium text-slate-700"
              >
                Currency
              </label>

              <select
                id="currency"
                name="currency"
                value={invoice.currency}
                onChange={updateInvoice}
                className={inputClass}
              >
                <option value="NPR">Nepalese Rupee (NPR)</option>
                <option value="INR">Indian Rupee (INR)</option>
                <option value="USD">US Dollar (USD)</option>
              </select>
            </div>
          </div>

          <div className="mt-5">
            <Toggle
              label="Show Company Details on Invoices"
              description="Display the company name and address on printed invoices."
              checked={invoice.showCompanyDetails}
              onChange={(value) => {
                setInvoice((previous) => ({
                  ...previous,
                  showCompanyDetails: value,
                }))
                setSaved(false)
                setError('')
              }}
            />

            <Toggle
              label="Show PAN Number on Invoices"
              description="Display the company's PAN number on invoices."
              checked={invoice.showPanNumber}
              onChange={(value) => {
                setInvoice((previous) => ({
                  ...previous,
                  showPanNumber: value,
                }))
                setSaved(false)
                setError('')
              }}
            />
          </div>
        </section>

        {/* Notification Settings */}
        <section className={sectionClass}>
          <SectionHeading
            icon={Bell}
            title="Notification Preferences"
            description="Choose your preferred system notification settings."
          />

          <Toggle
            label="Low Stock Alerts"
            description="Preference for notifications when a product reaches its minimum stock level."
            checked={notifications.lowStock}
            onChange={(value) => updateNotification('lowStock', value)}
          />

          <Toggle
            label="Out of Stock Alerts"
            description="Preference for notifications when a product's available quantity reaches zero."
            checked={notifications.outOfStock}
            onChange={(value) => updateNotification('outOfStock', value)}
          />

          <Toggle
            label="New Purchase Notifications"
            description="Preference for notifications when a purchase is recorded."
            checked={notifications.newPurchase}
            onChange={(value) => updateNotification('newPurchase', value)}
          />

          <Toggle
            label="New Sales Notifications"
            description="Preference for notifications when a sale is recorded."
            checked={notifications.newSale}
            onChange={(value) => updateNotification('newSale', value)}
          />

          <p className="mt-3 text-xs text-slate-500">
            These are saved notification preferences. Automatic notification
            delivery is not currently implemented.
          </p>
        </section>

        {/* Actions */}
        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RotateCcw size={17} />
            Reset Settings
          </button>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Save size={17} />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  )
}