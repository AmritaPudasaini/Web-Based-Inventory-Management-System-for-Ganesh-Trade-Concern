
import { useState } from 'react'
import { Bell, Search, UserCircle, LogOut } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'

export default function Header({ title }) {
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)

  const user = JSON.parse(localStorage.getItem('ganesh_user') || '{}')

  const displayName =
    user.first_name || user.username || 'User'

  const displayRole =
    user.role
      ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
      : 'Staff'

  const handleLogout = async () => {
    setLoggingOut(true)

    try {
      await api.post('auth/logout/')
    } catch (error) {
      console.error('Logout request failed:', error)
    } finally {
      localStorage.removeItem('ganesh_token')
      localStorage.removeItem('ganesh_user')
      navigate('/login', { replace: true })
    }
  }

  return (
    <header className="flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
      <div>
        <h2 className="text-xl font-semibold text-slate-800">
          {title}
        </h2>
        <p className="text-sm text-slate-500">
          Ganesh Trade Concern Inventory System
        </p>
      </div>

      <div className="flex items-center gap-5">
        <div className="hidden items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 md:flex">
          <Search size={18} className="text-slate-400" />
          <input
            type="text"
            placeholder="Search..."
            className="w-40 border-none bg-transparent text-sm outline-none"
          />
        </div>

        <button
          type="button"
          className="relative text-slate-600 hover:text-blue-600"
          aria-label="Notifications"
        >
          <Bell size={21} />
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500" />
        </button>

        <div className="flex items-center gap-3">
          <UserCircle size={35} className="text-slate-500" />

          <div className="hidden sm:block">
            <p className="text-sm font-semibold text-slate-800">
              {displayName}
            </p>
            <p className="text-xs text-slate-500">
              {displayRole}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
          title="Log out"
        >
          <LogOut size={17} />
          <span className="hidden md:inline">
            {loggingOut ? 'Logging out...' : 'Logout'}
          </span>
        </button>
      </div>
    </header>
  )
}
