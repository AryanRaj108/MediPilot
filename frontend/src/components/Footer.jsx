import { ShieldAlert } from 'lucide-react'

export function Footer() {
  return (
    <footer className="mt-12 border-t border-teal-500/20 dark:border-teal-300/20 bg-white/75 dark:bg-[#051F30]/80 backdrop-blur-xl transition-colors">
      <div className="max-w-6xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#0B3954] dark:text-[#CCFBF1]">
        <div className="flex items-start sm:items-center gap-2">
          <ShieldAlert
            className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5 sm:mt-0"
            aria-hidden="true"
          />
          <p>
            <strong className="text-[#06283D] dark:text-white">Prototype Disclaimer:</strong>{' '}
            MediPilot is a product prototype. In a genuine emergency, always dial{' '}
            <a href="tel:112" className="font-bold text-[#D7263D] dark:text-[#FB7185] underline">
              112
            </a>{' '}
            directly.
          </p>
        </div>
        <p className="text-[#0E7C7B] dark:text-[#5EEAD4]/80 shrink-0 font-medium">
          FastAPI · React · Claude Tool Orchestration · Supabase RLS
        </p>
      </div>
    </footer>
  )
}
