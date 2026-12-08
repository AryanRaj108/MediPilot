import { PhoneCall } from 'lucide-react'

export function EmergencyBar() {
  return (
    <div className="bg-[#D7263D] text-white px-4 py-2 text-xs sm:text-sm font-medium">
      <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PhoneCall className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Medical emergency? Call 112 — toll-free, 24/7</span>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#D7263D] font-bold px-3 py-1 text-xs hover:bg-[#FFF0F2] transition min-h-[28px] shrink-0"
        >
          <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
          Tap to Call 112
        </a>
      </div>
    </div>
  )
}
