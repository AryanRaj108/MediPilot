import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlarmClock,
  Building2,
  CheckCircle2,
  Droplets,
  FileText,
  MapPin,
  Navigation,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'

const TABS = [
  { id: 'reminders', label: 'Chronic Care & Refill', icon: AlarmClock },
  { id: 'hospitals', label: 'Nearest Hospitals', icon: Building2 },
  { id: 'blood', label: 'Blood Banks & Donors', icon: Droplets },
  { id: 'records', label: 'Health Records & ABHA', icon: FileText },
]

export function CareHubPage({ setCart }) {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const navigate = useNavigate()

  const [tab, setTab] = useState('reminders')
  const [coords, setCoords] = useState(null)

  // Reminders state
  const [reminders, setReminders] = useState([])
  const [newRem, setNewRem] = useState({
    medicine_name: 'Pantoprazole 40mg',
    condition: 'Hypertension / Daily Care',
    dosage: '1 tablet daily',
    schedule_time: '09:00',
  })

  // Hospitals & Blood Banks state
  const [capFilter, setCapFilter] = useState('all')
  const [hospitals, setHospitals] = useState([])
  const [bgFilter, setBgFilter] = useState('ALL')
  const [bloodBanks, setBloodBanks] = useState([])

  // Records Vault state
  const [records, setRecords] = useState([])
  const [newRecord, setNewRecord] = useState({ title: '', record_type: 'lab_report', summary: '' })

  const loadTabData = useCallback(async () => {
    try {
      const latQs = coords ? `&lat=${coords.lat}&lng=${coords.lng}` : ''
      const [hRes, bRes] = await Promise.all([
        api(`/hospitals?capability=${encodeURIComponent(capFilter)}${latQs}`),
        api(`/blood-banks?blood_group=${encodeURIComponent(bgFilter)}${latQs}`),
      ])
      setHospitals(hRes.hospitals || [])
      setBloodBanks(bRes.blood_banks || [])

      if (user) {
        const [rRes, recRes] = await Promise.all([api('/care/reminders'), api('/records')])
        setReminders(rRes.reminders || [])
        setRecords(recRes.records || [])
      }
    } catch (err) {
      pushToast(err.message || 'Could not load Care Hub data.', 'error')
    }
  }, [capFilter, bgFilter, coords, user, pushToast])

  useEffect(() => {
    loadTabData()
  }, [loadTabData])

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      pushToast('Geolocation not supported.', 'error')
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        })
        pushToast('Distances updated using your live GPS!', 'success')
      },
      () => pushToast('Could not read GPS location.', 'error')
    )
  }

  const handleAddReminder = async () => {
    if (!newRem.medicine_name.trim()) return
    try {
      await api('/care/reminders', { method: 'POST', body: JSON.stringify(newRem) })
      pushToast('Medication reminder added.', 'success')
      loadTabData()
    } catch (err) {
      pushToast(err.message || 'Failed to add reminder.', 'error')
    }
  }

  const handleMarkTaken = async (id) => {
    try {
      await api(`/care/reminders/${id}/taken`, { method: 'POST' })
      pushToast('Dose logged as taken today!', 'success')
      loadTabData()
    } catch (err) {
      pushToast(err.message || 'Could not mark dose.', 'error')
    }
  }

  const handleMonthlyRefill = async (medicineName) => {
    try {
      const res = await api(`/medicines?search=${encodeURIComponent(medicineName.split(' ')[0])}`)
      const match = res.medicines?.[0]
      if (!match) {
        pushToast(`Could not find ${medicineName} in pharmacy catalog.`, 'error')
        return
      }
      setCart((prev) => ({
        ...prev,
        [match.id]: { medicine: match, quantity: (prev[match.id]?.quantity || 0) + 2 },
      }))
      pushToast(`Added 1-month refill of ${match.name} to cart!`, 'success')
      navigate('/medicines')
    } catch (err) {
      pushToast(err.message || 'Refill failed.', 'error')
    }
  }

  const handleAddRecord = async () => {
    if (!newRecord.title.trim() || !newRecord.summary.trim()) {
      pushToast('Enter record title and summary.', 'error')
      return
    }
    try {
      await api('/records', {
        method: 'POST',
        body: JSON.stringify({ ...newRecord, consent_given: true }),
      })
      setNewRecord({ title: '', record_type: 'lab_report', summary: '' })
      pushToast('Saved to Health Records Vault.', 'success')
      loadTabData()
    } catch (err) {
      pushToast(err.message || 'Failed to save record.', 'error')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            Chronic Care, Hospitals, Blood Banks &amp; Vault
          </h1>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85 mt-1">
            Manage daily BP/Diabetes refills, find nearest ICU/Trauma hospitals, blood banks &amp;
            ABHA-ready records.
          </p>
        </div>
        <button
          type="button"
          onClick={useMyLocation}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 dark:bg-[#072C42]/85 ring-1 ring-teal-500/25 dark:ring-teal-300/25 px-3.5 py-2 text-xs font-semibold text-[#06283D] dark:text-white min-h-[38px] shrink-0"
        >
          <Navigation className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
          {coords ? 'GPS Active' : 'Use GPS for Distance'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition min-h-[38px] ${
              tab === id
                ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] shadow'
                : 'bg-white/80 dark:bg-[#072C42]/80 text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/25 dark:ring-teal-300/25'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'reminders' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-3">
            <h2 className="font-display font-bold text-base text-[#06283D] dark:text-white">
              Add Chronic Care Medication Reminder
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newRem.medicine_name}
                onChange={(e) => setNewRem((p) => ({ ...p, medicine_name: e.target.value }))}
                placeholder="Medicine name"
                className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
              />
              <input
                type="text"
                value={newRem.condition}
                onChange={(e) => setNewRem((p) => ({ ...p, condition: e.target.value }))}
                placeholder="Condition (e.g., BP / Diabetes)"
                className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
              />
              <input
                type="time"
                value={newRem.schedule_time}
                onChange={(e) => setNewRem((p) => ({ ...p, schedule_time: e.target.value }))}
                className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddReminder}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs"
              >
                <Plus className="w-4 h-4" /> Add Reminder
              </button>
            </div>
          </div>

          {reminders.length === 0 ? (
            <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-6 text-center text-sm text-[#0B3954] dark:text-[#CCFBF1]">
              No chronic care reminders added yet. Add your BP, Diabetes, or daily medicine above!
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {reminders.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase text-[#0E7C7B] dark:text-[#5EEAD4]">
                        {r.condition || 'Daily Care'} · {r.schedule_time}
                      </span>
                      <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                        {r.medicine_name}
                      </h3>
                      <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">{r.dosage}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api(`/care/reminders/${r.id}`, { method: 'DELETE' })
                        loadTabData()
                      }}
                      aria-label="Delete reminder"
                      className="p-1.5 text-[#D7263D] rounded-lg hover:bg-[#FFF0F2]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {r.last_taken_at && (
                    <p className="text-[11px] text-[#0E7C7B] dark:text-[#2DD4BF] font-semibold">
                      Last taken: {new Date(r.last_taken_at).toLocaleString()}
                    </p>
                  )}

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleMarkTaken(r.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] text-[#06283D] dark:text-white font-semibold py-2 text-xs ring-1 ring-teal-500/25"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                      Mark Taken
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMonthlyRefill(r.medicine_name)}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold py-2 text-xs"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      1-Tap Monthly Refill
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'hospitals' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['all', 'emergency', 'icu', 'trauma'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCapFilter(c)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold uppercase ${
                  capFilter === c
                    ? 'bg-[#D7263D] text-white'
                    : 'bg-white/80 dark:bg-[#072C42]/80 text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/20'
                }`}
              >
                {c === 'all' ? 'All Capabilities' : c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {hospitals.map((h) => (
              <div
                key={h.id}
                className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                      {h.name}
                    </h3>
                    <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#D7263D]" /> {h.address}
                    </p>
                  </div>
                  <span className="rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] px-2.5 py-1 text-xs font-bold shrink-0">
                    {h.distance_km} km
                  </span>
                </div>
                <p className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] font-medium">
                  {h.icu_beds_note}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {h.capabilities.map((cap) => (
                    <span
                      key={cap}
                      className="rounded-full bg-teal-500/15 dark:bg-[#051F30] text-[#0E7C7B] dark:text-[#5EEAD4] px-2.5 py-0.5 text-[10px] font-bold uppercase"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <a
                    href={`tel:${h.phone}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#D7263D] text-white font-bold px-3 py-2 text-xs"
                  >
                    <PhoneCall className="w-3.5 h-3.5" /> Call {h.phone}
                  </a>
                  <a
                    href={`https://maps.google.com/?q=${h.latitude},${h.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] text-[#06283D] dark:text-white font-semibold px-3 py-2 text-xs"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#0E7C7B]" /> Directions
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'blood' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {['ALL', 'O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => setBgFilter(bg)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold ${
                  bgFilter === bg
                    ? 'bg-[#D7263D] text-white'
                    : 'bg-white/80 dark:bg-[#072C42]/80 text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/20'
                }`}
              >
                {bg}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bloodBanks.map((b) => (
              <div
                key={b.id}
                className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                      {b.name}
                    </h3>
                    <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">{b.area}</p>
                  </div>
                  <span className="rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] px-2.5 py-1 text-xs font-bold shrink-0">
                    {b.distance_km} km
                  </span>
                </div>
                <p className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4]">{b.units_note}</p>
                <div className="flex flex-wrap gap-1.5">
                  {b.available_groups.map((grp) => (
                    <span
                      key={grp}
                      className="rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/20 text-[#D7263D] dark:text-[#FDA4AF] px-2.5 py-0.5 text-[11px] font-bold"
                    >
                      {grp}
                    </span>
                  ))}
                </div>
                <a
                  href={`tel:${b.phone}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#D7263D] text-white font-bold px-3.5 py-2 text-xs"
                >
                  <PhoneCall className="w-3.5 h-3.5" /> Call Blood Bank ({b.phone})
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'records' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-[#EBF9F7] dark:bg-[#072C42]/85 p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 flex items-start gap-3 text-xs">
            <ShieldCheck className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <div>
              <strong className="text-[#06283D] dark:text-white block">
                Health Records Vault &amp; ABHA (Ayushman Bharat Health Account) Integration Ready
              </strong>
              <span className="text-[#0B3954] dark:text-[#CCFBF1]/85">
                Consent-gated post-consultation summaries and lab reports are stored per patient
                with RLS. Link your 14-digit ABHA ID on the Medical ID page for future NHA ABDM
                sandbox exchange.
              </span>
            </div>
          </div>

          <div className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 space-y-3">
            <h2 className="font-display font-bold text-base text-[#06283D] dark:text-white">
              Add Lab Report or Record Note
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                value={newRecord.title}
                onChange={(e) => setNewRecord((p) => ({ ...p, title: e.target.value }))}
                placeholder="Record title (e.g., Lipid Profile Lab)"
                className="rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
              />
              <input
                type="text"
                value={newRecord.summary}
                onChange={(e) => setNewRecord((p) => ({ ...p, summary: e.target.value }))}
                placeholder="Notes / summary"
                className="sm:col-span-2 rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] px-3 py-2 text-xs text-[#06283D] dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleAddRecord}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs"
            >
              <Plus className="w-4 h-4" /> Save to Vault
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {records.map((rec) => (
              <div
                key={rec.id}
                className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-display text-sm text-[#06283D] dark:text-white">
                    {rec.title}
                  </strong>
                  <span className="rounded-full bg-teal-500/15 text-[#0E7C7B] dark:text-[#5EEAD4] px-2.5 py-0.5 text-[10px] font-bold uppercase">
                    {rec.record_type.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]/85 leading-relaxed">
                  {rec.summary}
                </p>
                <span className="text-[10px] text-[#0B3954]/60 dark:text-[#99F6E4]/60 block">
                  {new Date(rec.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
