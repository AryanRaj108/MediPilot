import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, ExternalLink, RefreshCw, ShieldCheck, XCircle } from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CardSkeleton } from '../components/Skeletons'

export function PharmacistPage() {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [reasons, setReasons] = useState({})
  const [busyId, setBusyId] = useState(null)

  const loadPending = useCallback(async () => {
    if (!user?.is_pharmacist) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const resp = await api('/prescriptions/pending')
      setItems(resp.prescriptions || [])
    } catch (err) {
      pushToast(err.message || 'Could not load pending prescriptions.', 'error')
    } finally {
      setLoading(false)
    }
  }, [user, pushToast])

  useEffect(() => {
    loadPending()
  }, [loadPending])

  const submitReview = async (rxId, approved) => {
    const reason = (reasons[rxId] || '').trim()
    if (!approved && !reason) {
      pushToast('Please enter a rejection reason before rejecting.', 'error')
      return
    }
    setBusyId(rxId)
    try {
      await api(`/prescriptions/${rxId}/review`, {
        method: 'POST',
        body: JSON.stringify({
          approved,
          rejection_reason: approved ? null : reason,
        }),
      })
      pushToast(
        approved
          ? 'Prescription verified. Linked pharmacy order moved to placed.'
          : 'Prescription rejected and patient notified.',
        approved ? 'success' : 'info'
      )
      loadPending()
    } catch (err) {
      pushToast(err.message || 'Review action failed.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (!user?.is_pharmacist) {
    return (
      <div className="max-w-lg mx-auto rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-8 ring-1 ring-teal-500/25 dark:ring-teal-300/25 text-center space-y-4 shadow-xl">
        <ShieldCheck className="w-10 h-10 text-[#0E7C7B] dark:text-[#2DD4BF] mx-auto" />
        <h1 className="font-display font-black text-2xl text-[#06283D] dark:text-white">
          Pharmacist Access Required
        </h1>
        <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
          Only licensed pharmacists in{' '}
          <code className="text-[#0E7C7B] dark:text-[#5EEAD4]">staff_roles</code> can inspect private
          signed prescription URLs and approve or reject Rx orders.
        </p>
        <Link
          to="/login"
          className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-5 py-2.5 text-sm"
        >
          Sign in as Pharmacist
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            Pharmacist Prescription Review Queue
          </h1>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
            Files are served via short-lived signed URLs from the private prescriptions bucket.
          </p>
        </div>
        <button
          type="button"
          onClick={loadPending}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 dark:bg-[#072C42]/85 ring-1 ring-teal-500/25 dark:ring-teal-300/25 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF] px-3.5 py-2 text-xs font-semibold text-[#06283D] dark:text-white min-h-[38px]"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
          Refresh Queue
        </button>
      </div>

      {loading ? (
        <CardSkeleton count={2} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-8 ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-center text-sm text-[#0B3954] dark:text-[#CCFBF1]">
          No prescriptions currently awaiting verification.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {items.map((rx) => (
            <article
              key={rx.id}
              className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-md p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF]">
                    Order #{rx.order_id.slice(0, 8)}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white">
                    {rx.patient_name}
                  </h2>
                  <p className="text-xs text-[#0B3954]/80 dark:text-[#99F6E4]/80">
                    File: {rx.original_filename} ({rx.mime_type})
                  </p>
                </div>

                {rx.signed_url && (
                  <a
                    href={rx.signed_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] hover:bg-[#CCFBF1] dark:hover:bg-[#0B3B57] text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/25 dark:ring-teal-300/25 px-3 py-2 text-xs font-semibold shrink-0"
                  >
                    View Signed File <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              {rx.mime_type?.startsWith('image/') && rx.signed_url && (
                <div className="rounded-xl overflow-hidden border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] max-h-56 flex items-center justify-center">
                  <img
                    src={rx.signed_url}
                    alt={`Prescription ${rx.original_filename}`}
                    className="max-h-56 object-contain"
                  />
                </div>
              )}

              {rx.conflict_flags?.length > 0 && (
                <div className="rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/25 p-3 ring-1 ring-[#D7263D]/40 space-y-1">
                  <strong className="text-xs text-[#D7263D] dark:text-[#FDA4AF] block uppercase">
                    Medical ID Conflict Alerts ({rx.conflict_flags.length})
                  </strong>
                  {rx.conflict_flags.map((cf, i) => (
                    <p key={i} className="text-xs text-[#06283D] dark:text-white">
                      <strong>{cf.medicine}:</strong> {cf.reason}
                    </p>
                  ))}
                </div>
              )}

              <div className="space-y-2.5 pt-2 border-t border-teal-500/15 dark:border-teal-300/15">
                <input
                  type="text"
                  value={reasons[rx.id] || ''}
                  onChange={(e) => setReasons((p) => ({ ...p, [rx.id]: e.target.value }))}
                  placeholder="Rejection reason (required only if rejecting)"
                  className="w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/80 px-3 py-2 text-xs text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/55 dark:placeholder:text-teal-200/45 min-h-[38px]"
                />
                <div className="flex gap-2.5">
                  <button
                    type="button"
                    disabled={busyId === rx.id}
                    onClick={() => submitReview(rx.id, true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold py-2.5 text-xs min-h-[40px]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve &amp; Place Order
                  </button>
                  <button
                    type="button"
                    disabled={busyId === rx.id}
                    onClick={() => submitReview(rx.id, false)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-semibold py-2.5 text-xs min-h-[40px]"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}
