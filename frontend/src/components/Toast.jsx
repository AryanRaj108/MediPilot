import { createContext, useCallback, useContext, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (message, variant = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, message, variant }])
      setTimeout(() => dismiss(id), 4500)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed top-14 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => {
          const isErr = t.variant === 'error'
          const isOk = t.variant === 'success'
          return (
            <div
              key={t.id}
              className={`pointer-events-auto animate-toast flex items-start gap-2.5 rounded-xl bg-white/95 dark:bg-[#072C42]/95 backdrop-blur-xl p-3.5 shadow-xl ring-1 text-[#06283D] dark:text-[#F0FDFA] ${
                isErr
                  ? 'ring-[#D7263D]/40 dark:ring-[#FB7185]/50'
                  : isOk
                  ? 'ring-[#0E7C7B]/40 dark:ring-[#2DD4BF]/50'
                  : 'ring-teal-500/30 dark:ring-teal-300/30'
              }`}
            >
              {isErr ? (
                <AlertCircle className="w-5 h-5 text-[#D7263D] dark:text-[#FB7185] shrink-0 mt-0.5" />
              ) : isOk ? (
                <CheckCircle2 className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-[#0891B2] dark:text-[#38BDF8] shrink-0 mt-0.5" />
              )}
              <p className="text-sm font-medium flex-1 leading-snug">{t.message}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="p-1 rounded-lg text-[#0E7C7B] dark:text-[#99F6E4] hover:bg-teal-500/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
