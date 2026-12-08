import { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Calendar, CheckCircle2, Clock, Star, Stethoscope } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CardSkeleton } from '../components/Skeletons'

const FILTERS = [
  { id: 'all', label: 'All Specialties' },
  { id: 'general', label: 'General' },
  { id: 'cardiology', label: 'Cardiology' },
  { id: 'pediatrics', label: 'Pediatrics' },
  { id: 'ortho', label: 'Orthopedics' },
  { id: 'derma', label: 'Dermatology' },
  { id: 'eye', label: 'Eye Care' },
]

function formatSlotLabel(iso) {
  const dt = new Date(iso)
  const day = dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  const time = dt.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return `${day} · ${time}`
}

export function BookPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const initialSpec = searchParams.get('specialty') || 'all'

  const [specialty, setSpecialty] = useState(initialSpec)
  const [doctors, setDoctors] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [notes, setNotes] = useState('')
  const [bookingBusy, setBookingBusy] = useState(false)
  const [confirmed, setConfirmed] = useState(null)

  const { user } = useAuth()
  const { pushToast } = useToast()

  const loadDoctors = useCallback(
    async (spec) => {
      setLoading(true)
      try {
        const qs = spec && spec !== 'all' ? `?specialty=${encodeURIComponent(spec)}` : ''
        const data = await api(`/doctors${qs}`)
        setDoctors(data.doctors || [])
      } catch (err) {
        pushToast(err.message || 'Failed to load doctors.', 'error')
      } finally {
        setLoading(false)
      }
    },
    [pushToast]
  )

  useEffect(() => {
    loadDoctors(specialty)
  }, [specialty, loadDoctors])

  const handleFilter = (id) => {
    setSpecialty(id)
    setSelectedSlot(null)
    if (id === 'all') setSearchParams({})
    else setSearchParams({ specialty: id })
  }

  const handleConfirm = async () => {
    if (!selectedSlot) return
    if (!user) {
      pushToast('Please sign in first to confirm an appointment.', 'error')
      return
    }
    setBookingBusy(true)
    try {
      const resp = await api('/appointments/book', {
        method: 'POST',
        body: JSON.stringify({
          slot_id: selectedSlot.slot.id,
          notes: notes.trim(),
        }),
      })
      setConfirmed(resp.appointment)
      setSelectedSlot(null)
      setNotes('')
      pushToast('Appointment confirmed!', 'success')
      loadDoctors(specialty)
    } catch (err) {
      pushToast(err.message || 'Could not book this slot.', 'error')
    } finally {
      setBookingBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            Book a Doctor Appointment
          </h1>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85 mt-1">
            Atomic slot reservation prevents double-booking. Select a specialist and time slot.
          </p>
        </div>
        <Link
          to="/activity"
          className="text-sm font-semibold text-[#0E7C7B] dark:text-[#5EEAD4] hover:underline shrink-0"
        >
          View My Appointments &rarr;
        </Link>
      </div>

      {/* Specialty Pills */}
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by specialty">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => handleFilter(f.id)}
            className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition min-h-[38px] ${
              specialty === f.id
                ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] shadow-md shadow-teal-500/20'
                : 'bg-white/80 dark:bg-[#072C42]/80 text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/25 dark:ring-teal-300/25 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {confirmed && (
        <div className="rounded-2xl bg-white/90 dark:bg-[#072C42]/90 backdrop-blur-xl p-5 ring-2 ring-[#0E7C7B] dark:ring-[#2DD4BF] shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-6 h-6 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                Appointment Confirmed with {confirmed.doctor_name}
              </h2>
              <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]">
                {confirmed.doctor_title} · {formatSlotLabel(confirmed.slot_time)} · Fee: INR{' '}
                {confirmed.consultation_fee}
              </p>
            </div>
          </div>
          <Link
            to="/activity"
            className="rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] text-sm font-bold px-4 py-2.5 text-center shrink-0"
          >
            See in My Visits
          </Link>
        </div>
      )}

      {selectedSlot && (
        <div className="rounded-2xl bg-white/90 dark:bg-[#072C42]/90 backdrop-blur-xl p-5 ring-1 ring-[#0E7C7B] dark:ring-[#2DD4BF] shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF]">
                Confirm Reservation
              </span>
              <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white">
                {selectedSlot.doctor.name} ({selectedSlot.doctor.title})
              </h2>
              <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1] flex items-center gap-1.5 mt-0.5">
                <Calendar className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                {formatSlotLabel(selectedSlot.slot.slot_time)} · INR{' '}
                {selectedSlot.doctor.consultation_fee}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSlot(null)}
              className="text-xs font-semibold text-[#0E7C7B] dark:text-[#99F6E4] hover:underline self-start"
            >
              Change slot
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional visit reason (e.g., annual checkup, follow-up)"
              className="flex-1 rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/80 px-3.5 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/60 dark:placeholder:text-teal-200/50 min-h-[42px]"
            />
            <button
              type="button"
              disabled={bookingBusy}
              onClick={handleConfirm}
              className="rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold px-6 py-2.5 text-sm disabled:opacity-60 transition min-h-[42px]"
            >
              {bookingBusy ? 'Booking...' : user ? 'Confirm Booking' : 'Sign in to Confirm'}
            </button>
          </div>
          {!user && (
            <p className="text-xs text-[#0B3954] dark:text-[#99F6E4]">
              You need to{' '}
              <Link to="/login" className="font-semibold text-[#0E7C7B] dark:text-[#2DD4BF] underline">
                sign in
              </Link>{' '}
              before finalizing this slot.
            </p>
          )}
        </div>
      )}

      {loading ? (
        <CardSkeleton count={3} />
      ) : doctors.length === 0 ? (
        <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-md p-8 text-center ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-sm text-[#0B3954] dark:text-[#CCFBF1]">
          No doctors available for this specialty right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {doctors.map((doc) => {
            const openSlots = (doc.slots || []).filter((s) => !s.is_booked).slice(0, 8)
            const initials = doc.name
              .replace(/^Dr\.\s*/i, '')
              .split(' ')
              .map((p) => p[0])
              .join('')
              .slice(0, 2)
              .toUpperCase()

            return (
              <article
                key={doc.id}
                className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-md p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5">
                    {doc.avatar_url ? (
                      <img
                        src={doc.avatar_url}
                        alt={doc.name}
                        className="w-16 h-16 rounded-2xl object-cover ring-2 ring-[#0E7C7B]/40 dark:ring-[#2DD4BF]/50 shadow-md shrink-0 bg-[#051F30]"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none'
                          e.currentTarget.nextElementSibling?.classList.remove('hidden')
                        }}
                      />
                    ) : null}
                    <div
                      className={`${doc.avatar_url ? 'hidden' : 'flex'} w-16 h-16 rounded-2xl bg-gradient-to-br from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-display font-black text-lg items-center justify-center shrink-0`}
                    >
                      {initials}
                    </div>
                    <div>
                      <h3 className="font-display font-bold text-lg text-[#06283D] dark:text-white">
                        {doc.name}
                      </h3>
                      <p className="text-xs font-medium text-[#0B3954] dark:text-[#CCFBF1] flex items-center gap-1.5">
                        <Stethoscope className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                        {doc.title} · {doc.experience_years} yrs exp
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-1 rounded-full bg-[#EBF9F7] dark:bg-[#0A3B57] px-2.5 py-1 text-xs font-bold text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/25 dark:ring-teal-300/25">
                      <Star className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF] fill-current" />
                      {doc.rating.toFixed(1)}
                    </div>
                    <div className="font-display font-bold text-sm text-[#06283D] dark:text-white mt-1">
                      INR {doc.consultation_fee}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#0E7C7B] dark:text-[#99F6E4] mb-2 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    Next available slots
                  </div>
                  {openSlots.length === 0 ? (
                    <p className="text-xs text-[#0B3954]/70 dark:text-[#99F6E4]/70">
                      No slots remaining.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      {openSlots.map((slot) => {
                        const isSelected = selectedSlot?.slot?.id === slot.id
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => setSelectedSlot({ doctor: doc, slot })}
                            className={`rounded-xl px-3 py-2 text-xs font-semibold text-left transition min-h-[38px] ${
                              isSelected
                                ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold'
                                : 'bg-[#EBF9F7] hover:bg-[#CCFBF1] dark:bg-[#051F30]/80 dark:hover:bg-[#0D4463] text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/20 dark:ring-teal-300/20'
                            }`}
                          >
                            {formatSlotLabel(slot.slot_time)}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}
