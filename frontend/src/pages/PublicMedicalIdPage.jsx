import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { HeartPulse, PhoneCall } from 'lucide-react'
import { api } from '../lib/api'

export function PublicMedicalIdPage() {
  const { token } = useParams()
  const [card, setCard] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api(`/medical-id/public/${encodeURIComponent(token)}`)
      .then((res) => setCard(res.medical_id))
      .catch((err) => setError(err.message || 'Medical ID not found.'))
  }, [token])

  if (error) {
    return (
      <div className="max-w-md mx-auto rounded-2xl bg-white/90 dark:bg-[#072C42]/90 p-6 text-center text-sm text-[#D7263D]">
        {error}
      </div>
    )
  }

  if (!card) {
    return <div className="text-center text-sm py-10">Loading emergency Medical ID...</div>
  }

  return (
    <div className="max-w-lg mx-auto rounded-3xl bg-white/95 dark:bg-[#072C42]/95 p-6 ring-2 ring-[#D7263D] shadow-2xl space-y-5">
      <div className="flex items-center justify-between border-b border-teal-500/20 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#D7263D] text-white flex items-center justify-center">
            <HeartPulse className="w-6 h-6" />
          </div>
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#D7263D] dark:text-[#FDA4AF]">
              Emergency Medical ID
            </span>
            <h1 className="font-display font-black text-2xl text-[#06283D] dark:text-white">
              {card.full_name}
            </h1>
          </div>
        </div>
        <span className="rounded-2xl bg-[#D7263D] text-white font-display font-black text-xl px-4 py-2">
          {card.blood_group || 'N/A'}
        </span>
      </div>

      <a
        href="tel:112"
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-black py-3.5 text-sm shadow-lg shadow-[#D7263D]/35"
      >
        <PhoneCall className="w-4 h-4" />
        Call 112 Immediately (24/7 Toll-Free)
      </a>

      <div className="space-y-2.5 text-sm">
        <div className="rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/20 p-3 ring-1 ring-[#D7263D]/30">
          <strong className="text-[#D7263D] dark:text-[#FDA4AF] block text-xs uppercase">
            Allergies
          </strong>
          <span>{card.allergies || 'None declared'}</span>
        </div>
        <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3">
          <strong className="text-[#0E7C7B] dark:text-[#5EEAD4] block text-xs uppercase">
            Conditions
          </strong>
          <span>{card.conditions || 'None declared'}</span>
        </div>
        <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3">
          <strong className="text-[#0E7C7B] dark:text-[#5EEAD4] block text-xs uppercase">
            Current Medicines
          </strong>
          <span>{card.current_medicines || 'None declared'}</span>
        </div>
        {card.abha_id && (
          <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3">
            <strong className="text-[#0E7C7B] dark:text-[#5EEAD4] block text-xs uppercase">
              ABHA Health ID
            </strong>
            <span>{card.abha_id}</span>
          </div>
        )}
      </div>

      {card.emergency_contacts?.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase text-[#0E7C7B] dark:text-[#5EEAD4]">
            Emergency Contacts
          </h2>
          {card.emergency_contacts.map((c, idx) => (
            <a
              key={idx}
              href={`tel:${c.phone}`}
              className="flex items-center justify-between rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3 text-xs font-semibold hover:ring-1 hover:ring-[#0E7C7B]"
            >
              <span>
                {c.name} ({c.relation})
              </span>
              <span className="inline-flex items-center gap-1 text-[#0E7C7B] dark:text-[#2DD4BF] font-bold">
                <PhoneCall className="w-3.5 h-3.5" /> {c.phone}
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}
