import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ambulance,
  Bell,
  CalendarCheck,
  CheckCheck,
  Clock,
  Pill,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'

function buildReadKey(userId) {
  return `medipilot_read_notifs_${userId || 'anon'}`
}

function loadReadSet(userId) {
  try {
    const raw = localStorage.getItem(buildReadKey(userId))
    return new Set(raw ? JSON.parse(raw) : [])
  } catch {
    return new Set()
  }
}

function saveReadSet(userId, set) {
  try {
    localStorage.setItem(buildReadKey(userId), JSON.stringify([...set].slice(-100)))
  } catch {
    // ignore storage errors
  }
}

export function NotificationBell() {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [readIds, setReadIds] = useState(new Set())
  const containerRef = useRef(null)

  useEffect(() => {
    setReadIds(loadReadSet(user?.id))
  }, [user?.id])

  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([])
      return
    }
    setLoading(true)
    try {
      const requests = [
        api('/pharmacy/orders'),
        api('/appointments'),
        api('/ambulance/requests'),
      ]
      if (user.is_pharmacist) {
        requests.push(api('/prescriptions/pending'))
      }

      const [ordersRes, apptsRes, ambRes, pendingRxRes] = await Promise.allSettled(requests)
      const items = []

      // Pharmacist pending queue alerts
      if (user.is_pharmacist && pendingRxRes?.status === 'fulfilled') {
        const pending = pendingRxRes.value?.prescriptions || []
        for (const rx of pending) {
          items.push({
            id: `rx-queue-${rx.id}-${rx.status}`,
            kind: 'pharmacist',
            title: `Rx Review Needed: ${rx.patient_name}`,
            detail: `Order #${rx.order_id.slice(0, 8)} · ${rx.original_filename}`,
            time: rx.created_at,
            to: '/pharmacist',
            badge: 'Action Needed',
            urgent: true,
          })
        }
      }

      // Live pharmacy order tracking
      if (ordersRes.status === 'fulfilled') {
        for (const o of ordersRes.value?.orders || []) {
          const rxStatus = o.prescription?.status || 'none'
          let detail = `INR ${o.total_amount} · ETA ${o.eta_minutes} mins`
          if (o.status === 'pending_prescription') {
            detail =
              rxStatus === 'pending_review'
                ? 'Prescription uploaded — awaiting pharmacist review'
                : 'Upload prescription to unlock dispatch'
          } else if (o.status === 'rejected') {
            detail = `Rejected: ${o.prescription?.rejection_reason || 'Upload a clearer Rx'}`
          } else if (o.status === 'placed') {
            detail = `Order confirmed · Express delivery (${o.eta_minutes}m)`
          }

          items.push({
            id: `order-${o.id}-${o.status}-${rxStatus}`,
            kind: 'order',
            title: `Order #${o.id.slice(0, 8)} — ${o.status.replace(/_/g, ' ')}`,
            detail,
            time: o.created_at,
            to: '/activity',
            badge: o.status.replace(/_/g, ' '),
            urgent: o.status === 'rejected' || o.status === 'pending_prescription',
          })
        }
      }

      // Doctor appointments
      if (apptsRes.status === 'fulfilled') {
        for (const a of apptsRes.value?.appointments || []) {
          items.push({
            id: `appt-${a.id}-${a.status}`,
            kind: 'appointment',
            title: `Visit: ${a.doctor_name}`,
            detail: `${a.doctor_title} · ${new Date(a.slot_time).toLocaleString()}`,
            time: a.created_at,
            to: '/activity',
            badge: a.status,
            urgent: false,
          })
        }
      }

      // Ambulance dispatches
      if (ambRes.status === 'fulfilled') {
        for (const d of ambRes.value?.dispatches || []) {
          items.push({
            id: `amb-${d.id}-${d.status}`,
            kind: 'ambulance',
            title: `Ambulance (${d.emergency_type.toUpperCase()})`,
            detail: `${d.vehicle_number} · Driver ${d.driver_name} · ETA ${d.eta_minutes}m`,
            time: d.created_at,
            to: '/activity',
            badge: d.status,
            urgent: true,
          })
        }
      }

      items.sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))
      setNotifications(items.slice(0, 15))
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    fetchNotifications()
    if (!user) return undefined
    const timer = setInterval(fetchNotifications, 10000)
    return () => clearInterval(timer)
  }, [user, fetchNotifications])

  useEffect(() => {
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const unreadCount = notifications.filter((n) => !readIds.has(n.id)).length

  const markAllRead = () => {
    const next = new Set(readIds)
    notifications.forEach((n) => next.add(n.id))
    setReadIds(next)
    saveReadSet(user?.id, next)
  }

  const markOneRead = (id) => {
    const next = new Set(readIds)
    next.add(id)
    setReadIds(next)
    saveReadSet(user?.id, next)
    setOpen(false)
  }

  const renderIcon = (kind) => {
    if (kind === 'pharmacist') return <ShieldCheck className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24]" />
    if (kind === 'order') return <Pill className="w-4 h-4 text-[#0891B2] dark:text-[#38BDF8]" />
    if (kind === 'ambulance') return <Ambulance className="w-4 h-4 text-[#D7263D] dark:text-[#FB7185]" />
    return <CalendarCheck className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF]" />
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) fetchNotifications()
        }}
        aria-label="Open notifications and order tracking"
        title="Notifications & Order Tracking"
        className="relative inline-flex items-center justify-center rounded-full bg-teal-500/15 dark:bg-[#09344E]/90 border border-teal-500/30 dark:border-teal-300/25 text-[#06283D] dark:text-[#5EEAD4] hover:bg-teal-500/25 w-[38px] h-[38px] transition"
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D7263D] text-white text-[10px] font-black flex items-center justify-center shadow ring-2 ring-white dark:ring-[#051F30]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section
          aria-label="Notifications and live order tracking"
          className="absolute right-0 mt-2 w-[calc(100vw-2rem)] sm:w-[370px] max-h-[75vh] flex flex-col rounded-2xl bg-white/95 dark:bg-[#07283D]/95 backdrop-blur-xl shadow-2xl ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/35 overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-teal-500/20 dark:border-teal-300/20 flex items-center justify-between gap-2 bg-[#EBF9F7]/80 dark:bg-[#051F30]/80">
            <div>
              <h2 className="font-display font-bold text-sm text-[#06283D] dark:text-white">
                Notifications &amp; Live Tracking
              </h2>
              <p className="text-[11px] text-[#0E7C7B] dark:text-[#5EEAD4]">
                {user
                  ? user.is_pharmacist
                    ? 'Staff Queue · Orders · Appointments'
                    : 'Orders · Rx Status · Appointments · Dispatch'
                  : 'Sign in required for live updates'}
              </p>
            </div>
            {user && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={fetchNotifications}
                  aria-label="Refresh notifications"
                  className="p-1.5 rounded-lg text-[#0E7C7B] dark:text-[#5EEAD4] hover:bg-teal-500/15"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#5EEAD4] px-2 py-1 text-[11px] font-semibold hover:brightness-110"
                  >
                    <CheckCheck className="w-3 h-3" />
                    Read all
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-teal-500/15 dark:divide-teal-300/15">
            {!user ? (
              <div className="p-5 text-center space-y-3">
                <Clock className="w-8 h-8 text-[#0E7C7B] dark:text-[#2DD4BF] mx-auto" />
                <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                  Sign in as a Patient or Pharmacist to track live medicine orders, prescription
                  approvals, and appointments.
                </p>
                <Link
                  to="/login"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs"
                >
                  Sign In Now
                </Link>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#0B3954]/75 dark:text-[#CCFBF1]/75">
                No notifications yet. Orders, prescriptions, appointments, and dispatches will
                appear here in real time.
              </div>
            ) : (
              notifications.map((n) => {
                const isUnread = !readIds.has(n.id)
                return (
                  <Link
                    key={n.id}
                    to={n.to}
                    onClick={() => markOneRead(n.id)}
                    className={`block p-3.5 hover:bg-[#EBF9F7] dark:hover:bg-[#0B3954]/80 transition ${
                      isUnread ? 'bg-teal-500/5 dark:bg-[#14B8A6]/10' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] flex items-center justify-center shrink-0 mt-0.5 ring-1 ring-teal-500/20 dark:ring-teal-300/20">
                        {renderIcon(n.kind)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#06283D] dark:text-white truncate capitalize">
                            {n.title}
                          </span>
                          {isUnread && (
                            <span className="w-2 h-2 rounded-full bg-[#0E7C7B] dark:bg-[#2DD4BF] shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-[#0B3954]/85 dark:text-[#CCFBF1]/85 mt-0.5 leading-snug">
                          {n.detail}
                        </p>
                        <div className="flex items-center justify-between gap-2 mt-1.5">
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              n.urgent
                                ? 'bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF]'
                                : 'bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#5EEAD4]'
                            }`}
                          >
                            {n.badge}
                          </span>
                          {n.time && (
                            <span className="text-[10px] text-[#0B3954]/60 dark:text-[#99F6E4]/60">
                              {new Date(n.time).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </Link>
                )
              })
            )}
          </div>

          {user && (
            <div className="px-4 py-2.5 border-t border-teal-500/20 dark:border-teal-300/20 bg-[#EBF9F7]/70 dark:bg-[#051F30]/80 flex items-center justify-between text-xs">
              <Link
                to="/activity"
                onClick={() => setOpen(false)}
                className="font-semibold text-[#0E7C7B] dark:text-[#5EEAD4] hover:underline"
              >
                Full Order &amp; Visit Tracker &rarr;
              </Link>
              {user.is_pharmacist && (
                <Link
                  to="/pharmacist"
                  onClick={() => setOpen(false)}
                  className="font-semibold text-[#D97706] dark:text-[#FBBF24] hover:underline"
                >
                  Rx Queue
                </Link>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
