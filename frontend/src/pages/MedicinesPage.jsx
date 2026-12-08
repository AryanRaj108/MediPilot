import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileUp,
  Minus,
  Pill,
  Plus,
  ScanLine,
  Search,
  ShoppingBag,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'
import { CardSkeleton } from '../components/Skeletons'
import { LiveTrackingMap } from '../components/LiveTrackingMap'

const MED_FILTERS = [
  'All',
  'Fever & Pain',
  'Cold & Cough',
  'Digestive',
  'Allergy',
  'Skin & Eye',
  'First Aid',
  'Supplements',
  'Rx Required',
]

export function MedicinesPage({ cart, setCart }) {
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('All')
  const [medicines, setMedicines] = useState([])
  const [loading, setLoading] = useState(true)
  const [address, setAddress] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [activeOrder, setActiveOrder] = useState(null)
  const [rxFile, setRxFile] = useState(null)
  const [uploadingRx, setUploadingRx] = useState(false)
  const [prescription, setPrescription] = useState(null)
  const [scanFile, setScanFile] = useState(null)
  const [scanning, setScanning] = useState(false)
  const [scanResult, setScanResult] = useState(null)

  const { user } = useAuth()
  const { pushToast } = useToast()

  const loadMedicines = useCallback(
    async (query = '') => {
      setLoading(true)
      try {
        const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : ''
        const data = await api(`/medicines${qs}`)
        setMedicines(data.medicines || [])
      } catch (err) {
        pushToast(err.message || 'Failed to load medicines.', 'error')
      } finally {
        setLoading(false)
      }
    },
    [pushToast]
  )

  useEffect(() => {
    const timer = setTimeout(() => loadMedicines(search), 180)
    return () => clearTimeout(timer)
  }, [search, loadMedicines])

  useEffect(() => {
    if (!prescription?.id || prescription.status !== 'pending_review') return undefined
    const interval = setInterval(async () => {
      try {
        const resp = await api(`/prescriptions/${prescription.id}/status`)
        const updated = resp.prescription
        if (updated && updated.status !== prescription.status) {
          setPrescription(updated)
          const ordResp = await api(`/pharmacy/order/${activeOrder.id}/status`)
          setActiveOrder(ordResp.order)
          if (updated.status === 'verified') {
            pushToast('Pharmacist verified your prescription! Order placed.', 'success')
          } else if (updated.status === 'rejected') {
            pushToast(`Prescription rejected: ${updated.rejection_reason}`, 'error')
          }
        }
      } catch {
        // ignore transient poll error
      }
    }, 4000)
    return () => clearInterval(interval)
  }, [prescription, activeOrder, pushToast])

  const updateCart = (med, delta) => {
    setCart((prev) => {
      const existing = prev[med.id]
      const nextQty = (existing?.quantity || 0) + delta
      if (nextQty <= 0) {
        const copy = { ...prev }
        delete copy[med.id]
        return copy
      }
      return {
        ...prev,
        [med.id]: { medicine: med, quantity: nextQty },
      }
    })
  }

  const cartItems = Object.values(cart)
  const totalAmount = cartItems.reduce(
    (sum, item) => sum + item.medicine.price * item.quantity,
    0
  )
  const cartHasRx = cartItems.some((item) => item.medicine.requires_prescription)

  const handleCheckout = async () => {
    if (!user) {
      pushToast('Please sign in first to place a medicine order.', 'error')
      return
    }
    if (cartItems.length === 0) return
    if (address.trim().length < 5) {
      pushToast('Please enter a complete delivery address.', 'error')
      return
    }

    setSubmitting(true)
    try {
      const resp = await api('/pharmacy/order', {
        method: 'POST',
        body: JSON.stringify({
          items: cartItems.map((i) => ({
            medicine_id: i.medicine.id,
            quantity: i.quantity,
          })),
          delivery_address: address.trim(),
        }),
      })
      setActiveOrder(resp.order)
      setPrescription(null)
      setCart({})
      if (resp.order.status === 'pending_prescription') {
        pushToast('Order created! Upload your prescription to unlock dispatch.', 'info')
      } else {
        pushToast('Order placed! Estimated delivery in 35 minutes.', 'success')
      }
    } catch (err) {
      pushToast(err.message || 'Could not place pharmacy order.', 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const handleUploadRx = async () => {
    if (!activeOrder || !rxFile) return
    setUploadingRx(true)
    try {
      const formData = new FormData()
      formData.append('file', rxFile)
      const resp = await api(`/prescriptions/upload?order_id=${encodeURIComponent(activeOrder.id)}`, {
        method: 'POST',
        body: formData,
      })
      setPrescription(resp.prescription)
      setRxFile(null)
      pushToast('Prescription uploaded. Waiting for licensed pharmacist review.', 'success')
    } catch (err) {
      pushToast(err.message || 'Upload failed.', 'error')
    } finally {
      setUploadingRx(false)
    }
  }

  const handleScanRx = async () => {
    if (!scanFile) return
    setScanning(true)
    try {
      const formData = new FormData()
      formData.append('file', scanFile)
      const res = await api('/prescriptions/scan', { method: 'POST', body: formData })
      setScanResult(res)
      if (res.extracted_medicines?.length > 0) {
        setCart((prev) => {
          const next = { ...prev }
          for (const med of res.extracted_medicines) {
            next[med.id] = { medicine: med, quantity: (next[med.id]?.quantity || 0) + 1 }
          }
          return next
        })
        pushToast(
          `Scanned ${res.extracted_medicines.length} medicines into your cart! Pharmacist review required at checkout.`,
          'success'
        )
      }
    } catch (err) {
      pushToast(err.message || 'Prescription scan failed.', 'error')
    } finally {
      setScanning(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            Pharmacy &amp; Medicine Delivery
          </h1>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85 mt-1">
            Items marked <strong>Rx Required</strong> are gated until verified by a licensed
            pharmacist.
          </p>
        </div>
        <Link
          to="/activity"
          className="text-sm font-semibold text-[#0E7C7B] dark:text-[#5EEAD4] hover:underline"
        >
          View My Orders &rarr;
        </Link>
      </div>

      {/* Prescription Scan to Cart + Medical ID Conflict Checker */}
      <section className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-5 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ScanLine className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                AI Prescription Scan to Cart &amp; Safety Check
              </h2>
              <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                Upload a prescription photo/PDF to auto-fill your cart, check Medical ID allergies,
                and see cheaper generics. Pharmacist still makes the final call.
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 shrink-0">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => setScanFile(e.target.files?.[0] || null)}
              aria-label="Scan prescription photo"
              className="text-xs bg-[#EBF9F7] dark:bg-[#051F30] text-[#06283D] dark:text-[#CCFBF1] rounded-xl border border-teal-500/25 p-1.5 file:mr-2 file:rounded-lg file:border-0 file:bg-[#0E7C7B] file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-white"
            />
            <button
              type="button"
              disabled={!scanFile || scanning}
              onClick={handleScanRx}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {scanning ? 'Scanning...' : 'Scan to Cart'}
            </button>
          </div>
        </div>

        {scanResult && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-teal-500/15">
            <div className="rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/20 p-3 ring-1 ring-[#D7263D]/30 space-y-1">
              <strong className="text-xs text-[#D7263D] dark:text-[#FDA4AF] block">
                Medical ID Safety Flags ({scanResult.conflicts?.length || 0})
              </strong>
              {scanResult.conflicts?.length > 0 ? (
                scanResult.conflicts.map((c, idx) => (
                  <p key={idx} className="text-xs text-[#06283D] dark:text-white">
                    <strong>{c.medicine}:</strong> {c.reason} (Flagged for pharmacist)
                  </p>
                ))
              ) : (
                <p className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4]">
                  No conflicts detected against your saved Medical ID.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3 ring-1 ring-teal-500/20 space-y-1">
              <strong className="text-xs text-[#0E7C7B] dark:text-[#5EEAD4] block">
                Cheaper Generic Alternatives
              </strong>
              {scanResult.generic_alternatives?.length > 0 ? (
                scanResult.generic_alternatives.map((g, idx) => (
                  <p key={idx} className="text-xs text-[#06283D] dark:text-[#CCFBF1]">
                    {g.brand_or_item} &rarr; <strong>{g.generic_alternative}</strong> (Save ~
                    {g.estimated_savings_pct}%)
                  </p>
                ))
              ) : (
                <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                  All scanned items are already standard generics.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {activeOrder && (
        <section className="rounded-2xl bg-white/90 dark:bg-[#072C42]/90 backdrop-blur-xl p-5 ring-2 ring-[#0E7C7B] dark:ring-[#2DD4BF] shadow-xl space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF]">
                Order #{activeOrder.id.slice(0, 8)}
              </span>
              <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white">
                Status:{' '}
                <span className="capitalize">{activeOrder.status.replace(/_/g, ' ')}</span>
              </h2>
              <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                Total: INR {activeOrder.total_amount} · Delivery to {activeOrder.delivery_address}
              </p>
            </div>
            {activeOrder.status === 'placed' && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-500/15 dark:bg-[#14B8A6]/25 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/40 px-3 py-1.5 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4" />
                Confirmed · ETA {activeOrder.eta_minutes} mins
              </div>
            )}
          </div>

          {activeOrder.status === 'placed' && (
            <LiveTrackingMap
              mode="delivery"
              destinationLabel={`Delivering to ${activeOrder.delivery_address}`}
              initialEtaMinutes={activeOrder.eta_minutes || 35}
              vehicleLabel="MediPilot Express Rider"
            />
          )}

          {activeOrder.status === 'pending_prescription' && (
            <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30]/80 p-4 space-y-3 border border-teal-500/20 dark:border-teal-300/20">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-[#D7263D] dark:text-[#FB7185] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-semibold text-sm text-[#06283D] dark:text-white">
                    Prescription Verification Required
                  </h3>
                  <p className="text-xs text-[#0B3954] dark:text-[#CCFBF1]/85">
                    Upload a JPG, PNG, WebP, or PDF prescription (max 5 MB). Your order stays held
                    until a pharmacist reviews and approves it.
                  </p>
                </div>
              </div>

              {!prescription || prescription.status === 'rejected' ? (
                <div className="space-y-2">
                  {prescription?.status === 'rejected' && (
                    <p className="text-xs font-semibold text-[#D7263D] dark:text-[#FDA4AF]">
                      Previous upload rejected: {prescription.rejection_reason}. Please upload a
                      clearer prescription.
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => setRxFile(e.target.files?.[0] || null)}
                      aria-label="Upload prescription file"
                      className="flex-1 text-xs bg-white dark:bg-[#072C42] text-[#06283D] dark:text-[#CCFBF1] rounded-xl border border-teal-500/25 dark:border-teal-300/25 p-2 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0E7C7B] dark:file:bg-[#14B8A6] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white dark:file:text-[#042030]"
                    />
                    <button
                      type="button"
                      disabled={!rxFile || uploadingRx}
                      onClick={handleUploadRx}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] font-bold px-4 py-2 text-xs disabled:opacity-50 min-h-[38px]"
                    >
                      <FileUp className="w-4 h-4" />
                      {uploadingRx ? 'Uploading...' : 'Upload Prescription'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#072C42] p-3 ring-1 ring-teal-500/20 dark:ring-teal-300/25">
                  <div className="flex items-center gap-2.5 text-xs text-[#0B3954] dark:text-[#CCFBF1]">
                    <Clock className="w-4 h-4 text-[#0E7C7B] dark:text-[#2DD4BF] animate-pulse" />
                    <span>
                      <strong className="text-[#06283D] dark:text-white">
                        {prescription.original_filename}
                      </strong>{' '}
                      is{' '}
                      <strong className="uppercase text-[#0E7C7B] dark:text-[#5EEAD4]">
                        {prescription.status.replace('_', ' ')}
                      </strong>{' '}
                      (polling pharmacist review every 4s...)
                    </span>
                  </div>
                  {user?.is_pharmacist && (
                    <Link
                      to="/pharmacist"
                      className="text-xs font-bold text-[#0E7C7B] dark:text-[#2DD4BF] underline shrink-0"
                    >
                      Open Review Console &rarr;
                    </Link>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-4">
          <div className="relative">
            <Search
              className="w-4 h-4 text-[#0E7C7B] dark:text-[#5EEAD4] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicines by name or category (e.g., Fever, Cough, Antibiotic)..."
              aria-label="Search medicines"
              className="w-full rounded-xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-md border border-teal-500/25 dark:border-teal-300/25 pl-10 pr-4 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/60 dark:placeholder:text-teal-200/50 min-h-[42px]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter medicines by category">
            {MED_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveFilter(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition min-h-[34px] ${
                  activeFilter === cat
                    ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] shadow-sm'
                    : 'bg-white/75 dark:bg-[#072C42]/75 text-[#06283D] dark:text-[#CCFBF1] ring-1 ring-teal-500/20 dark:ring-teal-300/20 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {(() => {
            const visibleMedicines = medicines.filter((m) => {
              if (activeFilter === 'All') return true
              if (activeFilter === 'Rx Required') return Boolean(m.requires_prescription)
              if (activeFilter === 'Fever & Pain')
                return m.category === 'Fever & Pain' || m.category === 'Pain Relief'
              if (activeFilter === 'Skin & Eye')
                return m.category === 'Skin Care' || m.category === 'Eye Care'
              return m.category === activeFilter
            })
            if (loading) return <CardSkeleton count={4} />
            if (visibleMedicines.length === 0) {
              return (
                <div className="rounded-2xl bg-white/80 dark:bg-[#072C42]/80 p-8 text-center ring-1 ring-teal-500/20 dark:ring-teal-300/20 text-sm text-[#0B3954] dark:text-[#CCFBF1]">
                  No medicines matched your filter.
                </div>
              )
            }
            return (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {visibleMedicines.map((med) => {
                  const qty = cart[med.id]?.quantity || 0
                  return (
                    <article
                      key={med.id}
                      className="rounded-2xl bg-white/75 dark:bg-[#072C42]/70 backdrop-blur-md p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-lg flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        {med.image_url ? (
                          <img
                            src={med.image_url}
                            alt={med.name}
                            className="w-16 h-16 rounded-xl object-cover ring-1 ring-teal-500/25 dark:ring-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30] shrink-0"
                          />
                        ) : (
                          <div className="w-16 h-16 rounded-xl bg-teal-500/15 dark:bg-[#051F30] flex items-center justify-center shrink-0">
                            <Pill className="w-6 h-6 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#0E7C7B] dark:text-[#5EEAD4]">
                              {med.category}
                            </span>
                            <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white mt-0.5 leading-snug">
                              {med.name}
                            </h3>
                            <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                              {med.pack}
                            </p>
                          </div>
                          {med.requires_prescription ? (
                            <span className="shrink-0 rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-1 ring-[#D7263D]/30 dark:ring-[#FB7185]/45 px-2.5 py-0.5 text-[11px] font-bold">
                              Rx Required
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/25 dark:ring-[#2DD4BF]/30 px-2.5 py-0.5 text-[11px] font-semibold">
                              OTC
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-teal-500/15 dark:border-teal-300/15">
                        <span className="font-display font-black text-base text-[#06283D] dark:text-white">
                          INR {med.price}
                        </span>

                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => updateCart(med, 1)}
                            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] text-xs font-bold px-3.5 py-2 min-h-[36px] transition"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-2 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] px-2 py-1 ring-1 ring-teal-500/25 dark:ring-teal-300/25">
                            <button
                              type="button"
                              onClick={() => updateCart(med, -1)}
                              aria-label={`Decrease ${med.name}`}
                              className="p-1 rounded-lg bg-white dark:bg-[#0A3B57] text-[#06283D] dark:text-white min-h-[28px] min-w-[28px] flex items-center justify-center"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-bold text-[#06283D] dark:text-white w-5 text-center">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCart(med, 1)}
                              aria-label={`Increase ${med.name}`}
                              className="p-1 rounded-lg bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] min-h-[28px] min-w-[28px] flex items-center justify-center"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  )
                })}
              </div>
            )
          })()}
        </div>

        {/* Cart Panel */}
        <aside className="rounded-2xl bg-white/85 dark:bg-[#072C42]/85 backdrop-blur-xl p-5 ring-1 ring-teal-500/25 dark:ring-[#2DD4BF]/30 shadow-xl space-y-4 lg:sticky lg:top-24">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
              Your Cart
            </h2>
            <span className="text-xs font-semibold text-[#0E7C7B] dark:text-[#5EEAD4]">
              {cartItems.length} {cartItems.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {cartItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#0B3954]/75 dark:text-[#CCFBF1]/75 space-y-2">
              <Pill className="w-7 h-7 mx-auto text-[#0E7C7B]/50 dark:text-[#2DD4BF]/50" />
              <p>Add medicines from the catalog to schedule a 35-minute delivery.</p>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-teal-500/15 dark:divide-teal-300/15">
                {cartItems.map(({ medicine, quantity }) => (
                  <li key={medicine.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {medicine.image_url && (
                        <img
                          src={medicine.image_url}
                          alt={medicine.name}
                          className="w-9 h-9 rounded-lg object-cover ring-1 ring-teal-500/20 dark:ring-teal-300/20 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#06283D] dark:text-white truncate">
                          {medicine.name}
                        </p>
                        <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                          {quantity} × INR {medicine.price}
                          {medicine.requires_prescription && (
                            <span className="ml-1.5 text-[#D7263D] dark:text-[#FDA4AF] font-bold">
                              · Rx
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCart(medicine, -quantity)}
                      aria-label={`Remove ${medicine.name}`}
                      className="p-1.5 rounded-lg text-[#0E7C7B] dark:text-[#99F6E4] hover:text-[#D7263D] dark:hover:text-[#FB7185]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>

              {cartHasRx && (
                <div className="rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/20 p-3 text-xs text-[#D7263D] dark:text-[#FDA4AF] font-medium ring-1 ring-[#D7263D]/25 dark:ring-[#FB7185]/35">
                  Contains Rx medicine: after checkout you must upload a prescription for pharmacist
                  verification before dispatch.
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-teal-500/20 dark:border-teal-300/20">
                <label className="block text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1]">
                  Delivery Address
                  <textarea
                    rows={2}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House/Flat no, Street, Landmark, City"
                    className="mt-1 w-full rounded-xl border border-teal-500/25 dark:border-teal-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/80 px-3 py-2 text-sm font-normal text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/50 dark:placeholder:text-teal-200/45"
                  />
                </label>

                <div className="flex items-center justify-between text-sm font-bold text-[#06283D] dark:text-white pt-1">
                  <span>Total</span>
                  <span className="font-display text-lg text-[#0E7C7B] dark:text-[#5EEAD4]">
                    INR {totalAmount}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleCheckout}
                  className="w-full rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold py-3 text-sm disabled:opacity-60 transition min-h-[44px]"
                >
                  {submitting ? 'Placing Order...' : 'Schedule Delivery'}
                </button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  )
}
