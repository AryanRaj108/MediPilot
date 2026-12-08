import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  AlertTriangle,
  Ambulance,
  Baby,
  CheckCircle2,
  HeartPulse,
  MapPin,
  MessageSquare,
  Navigation,
  PhoneCall,
  Siren,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { LiveTrackingMap } from '../components/LiveTrackingMap'

const EMERGENCY_TYPES = [
  { id: 'cardiac', title: 'Cardiac Emergency', desc: 'ALS unit with cardiac monitoring', icon: HeartPulse },
  { id: 'accident', title: 'Accident / Trauma', desc: 'Rapid trauma stabilization ambulance', icon: Siren },
  { id: 'maternity', title: 'Maternity Care', desc: 'Dedicated obstetric transport unit', icon: Baby },
  { id: 'general', title: 'General Medical', desc: 'BLS stretcher & oxygen support', icon: Ambulance },
]

export function AmbulancePage() {
  const location = useLocation()
  const [selectedType, setSelectedType] = useState('cardiac')
  const [pickupAddress, setPickupAddress] = useState(location.state?.sosAddress || '')
  const [coords, setCoords] = useState(location.state?.sosCoords || null)
  const [busy, setBusy] = useState(false)
  const [dispatch, setDispatch] = useState(null)

  useEffect(() => {
    if (location.state?.sosAddress) setPickupAddress(location.state.sosAddress)
    if (location.state?.sosCoords) setCoords(location.state.sosCoords)
  }, [location.state])

  const { user } = useAuth()
  const { pushToast } = useToast()

  const handleLocate = () => {
    if (!navigator.geolocation) {
      pushToast('Geolocation is not supported by your browser.', 'error')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(5))
        const lng = Number(pos.coords.longitude.toFixed(5))
        setCoords({ lat, lng })
        if (!pickupAddress.trim()) {
          setPickupAddress(`GPS Location (${lat}, ${lng})`)
        }
        pushToast('GPS coordinates captured.', 'success')
      },
      () => {
        pushToast('Unable to access GPS. Please enter pickup address manually.', 'error')
      }
    )
  }

  const handleDispatch = async () => {
    if (!user) {
      pushToast('Please sign in first, or call 112 immediately for emergencies.', 'error')
      return
    }
    if (pickupAddress.trim().length < 3) {
      pushToast('Please enter a pickup location or landmark.', 'error')
      return
    }
    setBusy(true)
    try {
      const resp = await api('/ambulance/request', {
        method: 'POST',
        body: JSON.stringify({
          emergency_type: selectedType,
          pickup_address: pickupAddress.trim(),
          latitude: coords?.lat ?? null,
          longitude: coords?.lng ?? null,
        }),
      })
      setDispatch(resp.dispatch)
      pushToast('Simulated ambulance dispatched. Keep 112 accessible.', 'success')
    } catch (err) {
      pushToast(err.message || 'Dispatch failed. Please call 112.', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="rounded-2xl bg-[#FFF0F2]/90 dark:bg-[#D7263D]/20 backdrop-blur-md p-4 ring-1 ring-[#D7263D]/35 dark:ring-[#FB7185]/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#D7263D] dark:text-[#FDA4AF] shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-[#06283D] dark:text-white">
            <strong>Safety Notice:</strong> In-app ambulance dispatch is a{' '}
            <strong>simulated prototype</strong>. In any real emergency, always call{' '}
            <strong className="text-[#D7263D] dark:text-[#FDA4AF]">112</strong> directly.
          </p>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-bold px-4 py-2.5 text-sm shrink-0 min-h-[40px]"
        >
          <PhoneCall className="w-4 h-4" />
          Call 112 Now
        </a>
      </div>

      {dispatch ? (
        <section className="rounded-2xl bg-white/90 dark:bg-[#072C42]/90 backdrop-blur-xl p-6 ring-2 ring-[#D7263D] dark:ring-[#FB7185] shadow-2xl space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#D7263D] dark:text-[#FDA4AF]">
                Simulated Dispatch Confirmed
              </span>
              <h1 className="font-display font-black text-2xl text-[#06283D] dark:text-white">
                Ambulance En Route — ETA {dispatch.eta_minutes} mins
              </h1>
              <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1] mt-0.5">
                Pickup: {dispatch.pickup_address}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30]/85 p-4 text-sm ring-1 ring-teal-500/20 dark:ring-teal-300/20">
            <div>
              <span className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] block">Vehicle</span>
              <strong className="text-[#06283D] dark:text-white">{dispatch.vehicle_number}</strong>
            </div>
            <div>
              <span className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] block">Driver</span>
              <strong className="text-[#06283D] dark:text-white">{dispatch.driver_name}</strong>
            </div>
            <div>
              <span className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] block">Status</span>
              <strong className="text-[#0E7C7B] dark:text-[#2DD4BF] uppercase">
                {dispatch.status}
              </strong>
            </div>
          </div>

          <LiveTrackingMap
            mode="ambulance"
            destinationLat={dispatch.latitude ?? 12.9716}
            destinationLng={dispatch.longitude ?? 77.5946}
            destinationLabel={`Pickup: ${dispatch.pickup_address}`}
            initialEtaMinutes={dispatch.eta_minutes || 8}
            vehicleLabel={dispatch.vehicle_number}
          />

          <div className="flex flex-wrap gap-3">
            <a
              href="tel:112"
              className="inline-flex items-center gap-2 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-bold px-5 py-3 text-sm min-h-[44px]"
            >
              <PhoneCall className="w-4 h-4" />
              Call 112 Directly
            </a>
            <a
              href={`sms:?body=${encodeURIComponent(`MediPilot Ambulance En Route (${dispatch.vehicle_number}, Driver ${dispatch.driver_name}, ETA ${dispatch.eta_minutes}m) to ${dispatch.pickup_address}`)}`}
              className="inline-flex items-center gap-2 rounded-xl bg-[#06283D] dark:bg-[#0B3954] text-white font-semibold px-5 py-3 text-sm min-h-[44px]"
            >
              <MessageSquare className="w-4 h-4 text-[#2DD4BF]" />
              SMS Status Fallback
            </a>
            <button
              type="button"
              onClick={() => setDispatch(null)}
              className="rounded-xl bg-[#EBF9F7] dark:bg-[#0A3B57] hover:bg-[#CCFBF1] dark:hover:bg-[#0E4D70] text-[#06283D] dark:text-white font-semibold px-5 py-3 text-sm min-h-[44px]"
            >
              New Request
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-6 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-6">
          <div>
            <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
              Request an Ambulance
            </h1>
            <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85 mt-1">
              Select the emergency type and enter your pickup location.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {EMERGENCY_TYPES.map(({ id, title, desc, icon: Icon }) => {
              const active = selectedType === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedType(id)}
                  className={`text-left rounded-2xl p-4 ring-1 transition flex items-start gap-3.5 min-h-[76px] ${
                    active
                      ? 'bg-[#FFF0F2] dark:bg-[#D7263D]/25 ring-2 ring-[#D7263D] dark:ring-[#FB7185]'
                      : 'bg-white/75 dark:bg-[#051F30]/75 ring-teal-500/20 dark:ring-teal-300/20 hover:ring-[#D7263D]/60 dark:hover:ring-[#FB7185]/70'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      active
                        ? 'bg-[#D7263D] text-white'
                        : 'bg-[#FFF0F2] dark:bg-[#D7263D]/20 text-[#D7263D] dark:text-[#FDA4AF]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                      {title}
                    </h2>
                    <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80 mt-0.5">{desc}</p>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
              Pickup Location / Landmark
              <div className="mt-1.5 flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <MapPin className="w-4 h-4 text-[#0E7C7B] dark:text-[#5EEAD4] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    placeholder="e.g., Gate 2, Indiranagar Metro Station, Bengaluru"
                    className="w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/80 pl-10 pr-4 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/55 dark:placeholder:text-teal-200/45 min-h-[42px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleLocate}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#EBF9F7] dark:bg-[#0A3B57] hover:bg-[#CCFBF1] dark:hover:bg-[#0E4D70] text-[#06283D] dark:text-white ring-1 ring-teal-500/25 dark:ring-teal-300/25 font-semibold px-4 py-2.5 text-xs min-h-[42px] shrink-0"
                >
                  <Navigation className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                  Use GPS
                </button>
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={handleDispatch}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-bold px-6 py-3 text-sm disabled:opacity-60 transition min-h-[44px]"
            >
              <Ambulance className="w-4 h-4" />
              {busy ? 'Dispatching...' : 'Request Ambulance'}
            </button>

            <a
              href="tel:112"
              className="inline-flex items-center gap-2 rounded-xl border-2 border-[#D7263D] dark:border-[#FB7185] text-[#D7263D] dark:text-[#FDA4AF] hover:bg-[#FFF0F2] dark:hover:bg-[#D7263D]/20 font-bold px-5 py-2.5 text-sm transition min-h-[44px]"
            >
              <PhoneCall className="w-4 h-4" />
              Call 112 Now
            </a>

            {!user && (
              <span className="text-xs text-[#0B3954] dark:text-[#99F6E4]">
                Please{' '}
                <Link to="/login" className="text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold underline">
                  sign in
                </Link>{' '}
                for in-app dispatch.
              </span>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
