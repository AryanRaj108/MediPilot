import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Ambulance,
  CalendarCheck,
  CheckCircle2,
  Clock,
  FileText,
  Pill,
  RefreshCw,
  XCircle,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CardSkeleton } from '../components/Skeletons'
import { LiveTrackingMap } from '../components/LiveTrackingMap'

export function MyActivityPage() {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const [appointments, setAppointments] = useState([])
  const [orders, setOrders] = useState([])
  const [dispatches, setDispatches] = useState([])
  const [loading, setLoading] = useState(true)

  const loadAll = useCallback(async () => {
    if (!user) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const [aRes, oRes, dRes] = await Promise.all([
        api('/appointments'),
        api('/pharmacy/orders'),
        api('/ambulance/requests'),
      ])
      setAppointments(aRes.appointments || [])
      setOrders(oRes.orders || [])
      setDispatches(dRes.dispatches || [])
    } catch (err) {
      pushToast(err.message || 'Could not load your activity.', 'error')
    } finally {
      setLoading(false)
    }
  }, [user, pushToast])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  useEffect(() => {
    if (!user) return undefined
    const hasPending = orders.some(
      (o) => o.status === 'pending_prescription' && o.prescription?.status === 'pending_review'
    )
    if (!hasPending) return undefined
    const timer = setInterval(loadAll, 5000)
    const handleGenerateSummary = async (apptId) => {
    try {
      await api(`/appointments/${apptId}/summary`, {
        method: 'POST',
        body: JSON.stringify({ consent: true }),
      })
      pushToast('Visit summary saved to your Health Records Vault!', 'success')
      loadAll()
    } catch (err) {
      pushToast(err.message || 'Could not generate visit summary.', 'error')
    }
  }

  return () => clearInterval(timer)
  }, [orders, user, loadAll])

  if (!user) {
    const handleGenerateSummary = async (apptId) => {
    try {
      await api(`/appointments/${apptId}/summary`, {
        method: 'POST',
        body: JSON.stringify({ consent: true }),
      })
      pushToast('Visit summary saved to your Health Records Vault!', 'success')
      loadAll()
    } catch (err) {
      pushToast(err.message || 'Could not generate visit summary.', 'error')
    }
  }

  return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-8 ring-1 ring-teal-500/25 dark:ring-teal-300/25 text-center space-y-4 shadow-xl">
        <h1 className="font-display font-black text-2xl text-[#06283D] dark:text-white">
          Sign in to view your history
        </h1>
        <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
          Track your doctor appointments, prescription-gated pharmacy orders, and ambulance
          dispatches.
        </p>
        <Link
          to="/login"
          className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-5 py-2.5 text-sm"
        >
          Go to Sign in
        </Link>
      </div>
    )
  }

  const handleGenerateSummary = async (apptId) => {
    try {
      await api(`/appointments/${apptId}/summary`, {
        method: 'POST',
        body: JSON.stringify({ consent: true }),
      })
      pushToast('Visit summary saved to your Health Records Vault!', 'success')
      loadAll()
    } catch (err) {
      pushToast(err.message || 'Could not generate visit summary.', 'error')
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            My Orders &amp; Visits
          </h1>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
            Live status across appointments, pharmacy prescriptions, and dispatches.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 dark:bg-[#072C42]/85 ring-1 ring-teal-500/25 dark:ring-teal-300/25 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF] px-3.5 py-2 text-xs font-semibold text-[#06283D] dark:text-white min-h-[38px]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
          Refresh
        </button>
      </div>

      {loading ? (
        <CardSkeleton count={3} />
      ) : (
        <div className="space-y-8">
          <section className="space-y-3">
            <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
              Appointments ({appointments.length})
            </h2>
            {appointments.length === 0 ? (
              <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-6 ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-sm text-[#0B3954] dark:text-[#CCFBF1]/80">
                No appointments yet.{' '}
                <Link to="/book" className="text-[#0E7C7B] dark:text-[#5EEAD4] font-semibold underline">
                  Book a doctor
                </Link>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {appointments.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-md p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase text-[#0E7C7B] dark:text-[#2DD4BF]">
                          Token {a.token_number || 'MP-101'}
                        </span>
                        <strong className="font-display text-base text-[#06283D] dark:text-white block">
                          {a.doctor_name}
                        </strong>
                      </div>
                      <span className="rounded-full bg-teal-500/15 dark:bg-[#14B8A6]/25 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/35 px-2.5 py-0.5 text-xs font-bold uppercase">
                        {a.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                      {a.doctor_title} · {new Date(a.slot_time).toLocaleString()}
                    </p>
                    {a.delay_minutes > 0 && (
                      <div className="rounded-xl bg-amber-500/15 text-amber-800 dark:text-[#FDE047] px-3 py-1.5 text-xs font-semibold">
                        Queue Alert: {a.doctor_name} is running {a.delay_minutes} minutes late.
                      </div>
                    )}
                    {a.notes && (
                      <p className="text-xs text-[#0B3954]/75 dark:text-[#99F6E4]/75">
                        Note: {a.notes}
                      </p>
                    )}
                    {a.visit_summary ? (
                      <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-2.5 text-xs text-[#0B3954] dark:text-[#CCFBF1] space-y-1">
                        <strong className="text-[#0E7C7B] dark:text-[#5EEAD4] block">
                          Saved Visit Summary (Consent Verified)
                        </strong>
                        <p>{a.visit_summary}</p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleGenerateSummary(a.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] hover:bg-[#CCFBF1] text-[#0E7C7B] dark:text-[#5EEAD4] font-semibold px-3 py-1.5 text-xs ring-1 ring-teal-500/20"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Consent &amp; Save Post-Visit Summary
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
              <Pill className="w-5 h-5 text-[#0891B2] dark:text-[#38BDF8]" />
              Pharmacy Orders ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-6 ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-sm text-[#0B3954] dark:text-[#CCFBF1]/80">
                No pharmacy orders yet.{' '}
                <Link
                  to="/medicines"
                  className="text-[#0E7C7B] dark:text-[#5EEAD4] font-semibold underline"
                >
                  Browse medicines
                </Link>
                .
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-md p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-sm text-[#06283D] dark:text-white">
                        Order #{o.id.slice(0, 8)} · INR {o.total_amount}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                          o.status === 'rejected'
                            ? 'bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-1 ring-[#D7263D]/30 dark:ring-[#FB7185]/40'
                            : o.status === 'pending_prescription'
                            ? 'bg-[#E0F2FE] dark:bg-[#0A3B57] text-[#0369A1] dark:text-[#38BDF8] ring-1 ring-sky-500/30 dark:ring-[#38BDF8]/35'
                            : 'bg-teal-500/15 dark:bg-[#14B8A6]/25 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/35'
                        }`}
                      >
                        {o.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                      {(o.items || []).map((i) => `${i.name} × ${i.quantity}`).join(', ')}
                    </p>
                    <p className="text-xs text-[#0B3954]/75 dark:text-[#99F6E4]/75">
                      Address: {o.delivery_address}
                    </p>

                    {o.prescription && (
                      <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30]/80 p-2.5 text-xs flex items-center gap-2 text-[#0B3954] dark:text-[#CCFBF1] ring-1 ring-teal-500/20 dark:ring-teal-300/20">
                        {o.prescription.status === 'verified' ? (
                          <CheckCircle2 className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0" />
                        ) : o.prescription.status === 'rejected' ? (
                          <XCircle className="w-4 h-4 text-[#D7263D] dark:text-[#FB7185] shrink-0" />
                        ) : (
                          <Clock className="w-4 h-4 text-[#0891B2] dark:text-[#38BDF8] shrink-0" />
                        )}
                        <span>
                          Rx ({o.prescription.original_filename}):{' '}
                          <strong className="text-[#06283D] dark:text-white">
                            {o.prescription.status.replace('_', ' ')}
                          </strong>
                          {o.prescription.rejection_reason &&
                            ` — ${o.prescription.rejection_reason}`}
                        </span>
                      </div>
                    )}
                    {o.status === 'placed' && (
                      <LiveTrackingMap
                        mode="delivery"
                        destinationLabel={o.delivery_address}
                        initialEtaMinutes={o.eta_minutes || 35}
                        vehicleLabel="Pharmacy Delivery Rider"
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3">
            <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
              <Ambulance className="w-5 h-5 text-[#D7263D] dark:text-[#FB7185]" />
              Ambulance Requests ({dispatches.length})
            </h2>
            {dispatches.length === 0 ? (
              <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-6 ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-sm text-[#0B3954] dark:text-[#CCFBF1]/80">
                No ambulance requests recorded.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {dispatches.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-md p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <strong className="font-display text-sm text-[#06283D] dark:text-white uppercase">
                        {d.emergency_type} · {d.vehicle_number}
                      </strong>
                      <span className="rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-1 ring-[#D7263D]/30 dark:ring-[#FB7185]/40 px-2.5 py-0.5 text-xs font-bold uppercase">
                        ETA {d.eta_minutes}m
                      </span>
                    </div>
                    <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                      Driver: {d.driver_name} · Pickup: {d.pickup_address}
                    </p>
                    <LiveTrackingMap
                      mode="ambulance"
                      destinationLat={d.latitude ?? 12.9716}
                      destinationLng={d.longitude ?? 77.5946}
                      destinationLabel={d.pickup_address}
                      initialEtaMinutes={d.eta_minutes || 8}
                      vehicleLabel={d.vehicle_number}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
