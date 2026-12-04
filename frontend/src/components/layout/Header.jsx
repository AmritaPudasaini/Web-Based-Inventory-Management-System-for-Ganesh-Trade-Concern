
import { useEffect, useState } from 'react'
import {
  Bell,
  Search,
  UserCircle,
  LogOut,
  CheckCheck,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import api from '../../services/api'

export default function Header({ title }) {
  const navigate = useNavigate()

  const [loggingOut, setLoggingOut] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [showNotifications, setShowNotifications] = useState(false)
  const [loadingNotifications, setLoadingNotifications] = useState(false)
  const [updatingNotification, setUpdatingNotification] = useState(false)

  const user = JSON.parse(localStorage.getItem('ganesh_user') || '{}')

  const displayName = user.first_name || user.username || 'User'

  const displayRole = user.role
    ? user.role.charAt(0).toUpperCase() + user.role.slice(1)
    : 'Staff'

  const fetchNotifications = async () => {
    try {
      const [notificationResponse, countResponse] = await Promise.all([
        api.get('notifications/'),
        api.get('notifications/unread_count/'),
      ])

      setNotifications(notificationResponse.data)
      setUnreadCount(countResponse.data.unread_count)
    } catch (error) {
      console.error('Failed to fetch notifications:', error)
    }
  }

  useEffect(() => {
    fetchNotifications()

    const interval = setInterval(() => {
      fetchNotifications()
    }, 30000)

    return () => clearInterval(interval)
  }, [])

  const toggleNotifications = async () => {
    const nextState = !showNotifications
    setShowNotifications(nextState)

    if (nextState) {
      setLoadingNotifications(true)
      await fetchNotifications()
      setLoadingNotifications(false)
    }
  }

  const handleMarkRead = async (notificationId) => {
    setUpdatingNotification(true)

    try {
      await api.post(`notifications/${notificationId}/mark-read/`)
      await fetchNotifications()
    } catch (error) {
      console.error('Failed to mark notification as read:', error)
    } finally {
      setUpdatingNotification(false)
    }
  }

  const handleMarkAllRead = async () => {
    setUpdatingNotification(true)

    try {
      await api.post('notifications/mark-all-read/')
      await fetchNotifications()
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error)
    } finally {
      setUpdatingNotification(false)
    }
  }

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

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString()
  }

  return (
    <header className="relative z-30 flex h-20 items-center justify-between border-b border-slate-200 bg-white px-6">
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

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={toggleNotifications}
            className="relative rounded-lg p-2 text-slate-600 transition hover:bg-slate-100 hover:text-blue-600"
            aria-label="Notifications"
            aria-expanded={showNotifications}
          >
            <Bell size={21} />

            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-xs font-semibold text-white">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 top-full mt-3 w-80 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl sm:w-96">
              {/* Panel header */}
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div>
                  <h3 className="font-semibold text-slate-800">
                    Notifications
                  </h3>
                  <p className="text-xs text-slate-500">
                    {unreadCount} unread
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      disabled={updatingNotification}
                      className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                    >
                      <CheckCheck size={15} />
                      Mark all read
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    aria-label="Close notifications"
                  >
                    <X size={17} />
                  </button>
                </div>
              </div>

              {/* Notification list */}
              <div className="max-h-96 overflow-y-auto">
                {loadingNotifications ? (
                  <p className="p-6 text-center text-sm text-slate-500">
                    Loading notifications...
                  </p>
                ) : notifications.length === 0 ? (
                  <div className="p-8 text-center">
                    <Bell
                      size={28}
                      className="mx-auto mb-2 text-slate-300"
                    />
                    <p className="text-sm font-medium text-slate-600">
                      No notifications yet
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      New updates will appear here.
                    </p>
                  </div>
                ) : (
                  notifications.map((notification) => (
                    <div
                      key={notification.id}
                      className={`border-b border-slate-100 px-4 py-3 transition hover:bg-slate-50 ${
                        !notification.is_read ? 'bg-blue-50/60' : ''
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            notification.is_read
                              ? 'bg-slate-300'
                              : 'bg-blue-500'
                          }`}
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800">
                            {notification.title}
                          </p>

                          <p className="mt-1 text-sm text-slate-600">
                            {notification.message}
                          </p>

                          <p className="mt-2 text-xs text-slate-400">
                            {formatDate(notification.created_at)}
                          </p>

                          {!notification.is_read && (
                            <button
                              type="button"
                              onClick={() =>
                                handleMarkRead(notification.id)
                              }
                              disabled={updatingNotification}
                              className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800 disabled:opacity-50"
                            >
                              Mark as read
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* User information */}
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

        {/* Logout */}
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
