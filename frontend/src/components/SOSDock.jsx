import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertOctagon,
  Ambulance,
  HeartPulse,
  MapPin,
  MessageSquare,
  PhoneCall,
  QrCode,
  Share2,
  X,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from './Toast'

export function SOSDock() {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState(null)
  const [medicalId, setMedicalId] = useState(null)
  const [locating, setLocating] = useState(false)

  const triggerSOS = useCallback(async () => {
    setOpen(true)
    setLocating(true)

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: Number(pos.coords.latitude.toFixed(5)),
            lng: Number(pos.coords.longitude.toFixed(5)),
          })
          setLocating(false)
        },
        () => {
          setLocating(false)
        },
        { timeout: 5000 }
      )
    } else {
      setLocating(false)
    }

    if (user) {
      try {
        const res = await api('/medical-id')
        setMedicalId(res.medical_id)
      } catch {
        // ignore if unavailable
      }
    }
  }, [user])

  useEffect(() => {
    const onOpenSos = () => {
      triggerSOS()
    }
    window.addEventListener('medipilot:open-sos', onOpenSos)
    return () => window.removeEventListener('medipilot:open-sos', onOpenSos)
  }, [triggerSOS])

  const mapsLink = coords
    ? `https://maps.google.com/?q=${coords.lat},${coords.lng}`
    : 'Location unavailable (enable GPS)'
  const cardUrl = medicalId?.share_token
    ? `${window.location.origin}/medical-id/card/${medicalId.share_token}`
    : ''

  const primaryContact = medicalId?.emergency_contacts?.[0]
  const cleanPhone = (primaryContact?.phone || '').replace(/[^\d+]/g, '')
  const sosMessage = [
    'URGENT SOS from MediPilot!',
    user?.full_name ? `Patient: ${user.full_name}` : null,
    medicalId?.blood_group ? `Blood Group: ${medicalId.blood_group}` : null,
    medicalId?.allergies ? `Allergies: ${medicalId.allergies}` : null,
    `Live Location: ${mapsLink}`,
    cardUrl ? `Medical ID Card: ${cardUrl}` : null,
  ]
    .filter(Boolean)
    .join(' | ')

  const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(sosMessage)}`
  const whatsappHref = `https://wa.me/${cleanPhone.replace(/^\+/, '')}?text=${encodeURIComponent(sosMessage)}`

  const openAmbulanceWithLocation = () => {
    setOpen(false)
    navigate('/ambulance', {
      state: {
        sosCoords: coords,
        sosAddress: coords ? `SOS GPS (${coords.lat}, ${coords.lng})` : '',
      },
    })
    pushToast('Opened ambulance dispatch with SOS context. Call 112 for urgent help.', 'info')
  }

  return (
    <>
      {/* Persistent Bottom-Left Dock: 1-Tap 112 Dialer + SOS Medical ID Panel on every screen */}
      <div className="fixed bottom-5 left-5 z-40 flex items-center gap-2">
        <a
          href="tel:112"
          aria-label="Direct Call 112"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#D7263D] hover:bg-[#c11f34] text-white font-black px-4 py-3.5 text-sm shadow-2xl shadow-[#D7263D]/50 ring-2 ring-white/50 transition hover:scale-105 min-h-[46px]"
        >
          <PhoneCall className="w-4 h-4 animate-pulse" aria-hidden="true" />
          <span>112</span>
        </a>
        <button
          type="button"
          onClick={triggerSOS}
          aria-label="Open One-Tap Emergency SOS and Medical ID"
          className="inline-flex items-center gap-1.5 rounded-full bg-[#06283D] hover:bg-[#0B3954] text-white font-bold px-4 py-3.5 text-sm shadow-2xl ring-2 ring-[#D7263D]/70 transition hover:scale-105 min-h-[46px]"
        >
          <AlertOctagon className="w-4 h-4 text-[#FB7185]" aria-hidden="true" />
          <span>SOS + ID</span>
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="One-Tap Emergency SOS"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#07283D] ring-2 ring-[#D7263D] shadow-2xl overflow-hidden">
            <div className="bg-[#D7263D] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertOctagon className="w-6 h-6" />
                <div>
                  <h2 className="font-display font-black text-lg leading-tight">
                    ONE-TAP EMERGENCY SOS
                  </h2>
                  <p className="text-xs text-white/90">
                    Call 112 · Share GPS to contacts · Request ambulance
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close SOS panel"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto text-[#06283D] dark:text-[#F0FDFA]">
              {/* Step 1: Primary 112 Call */}
              <a
                href="tel:112"
                className="w-full flex items-center justify-center gap-2.5 rounded-2xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-black py-4 text-base shadow-lg shadow-[#D7263D]/35"
              >
                <PhoneCall className="w-5 h-5" />
                CALL 112 IMMEDIATELY (TOLL-FREE)
              </a>

              {/* Live Location Status */}
              <div className="rounded-xl bg-[#EBF9F7] dark:bg-[#051F30] p-3.5 ring-1 ring-teal-500/20 dark:ring-teal-300/20 flex items-start gap-2.5 text-xs">
                <MapPin className="w-4 h-4 text-[#D7263D] dark:text-[#FB7185] shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-[#06283D] dark:text-white">
                    {locating
                      ? 'Capturing live GPS coordinates...'
                      : coords
                      ? `Live GPS Locked: ${coords.lat}, ${coords.lng}`
                      : 'GPS blocked — enter location manually on Ambulance tab'}
                  </strong>
                  <span className="text-[#0B3954]/80 dark:text-[#CCFBF1]/80">
                    {primaryContact
                      ? `Emergency contact ready: ${primaryContact.name} (${primaryContact.phone})`
                      : 'Add an emergency contact in Medical ID for instant SMS/WhatsApp pre-fill.'}
                  </span>
                </div>
              </div>

              {/* Step 2: Share Location via SMS / WhatsApp + Open Ambulance */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <a
                  href={smsHref}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#06283D] dark:bg-[#0B3954] text-white font-bold py-2.5 px-3 text-xs min-h-[42px]"
                >
                  <MessageSquare className="w-4 h-4 text-[#2DD4BF]" />
                  SMS Contacts
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0E7C7B] text-white font-bold py-2.5 px-3 text-xs min-h-[42px]"
                >
                  <Share2 className="w-4 h-4" />
                  WhatsApp SOS
                </a>
                <button
                  type="button"
                  onClick={openAmbulanceWithLocation}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-1 ring-[#D7263D]/40 font-bold py-2.5 px-3 text-xs min-h-[42px]"
                >
                  <Ambulance className="w-4 h-4" />
                  Ambulance Form
                </button>
              </div>

              {/* Paramedic Medical ID Quick Card */}
              <div className="rounded-2xl bg-[#EBF9F7] dark:bg-[#051F30]/90 p-4 ring-1 ring-teal-500/25 dark:ring-teal-300/25 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-display font-bold text-sm">
                    <HeartPulse className="w-4 h-4 text-[#D7263D]" />
                    Paramedic Medical ID
                  </div>
                  <Link
                    to="/medical-id"
                    onClick={() => setOpen(false)}
                    className="text-xs font-bold text-[#0E7C7B] dark:text-[#5EEAD4] underline"
                  >
                    Edit Medical ID
                  </Link>
                </div>

                {medicalId && (medicalId.blood_group || medicalId.allergies || medicalId.conditions) ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs space-y-1">
                      <p>
                        <strong>Blood Group:</strong>{' '}
                        <span className="text-[#D7263D] dark:text-[#FDA4AF] font-bold">
                          {medicalId.blood_group || 'Not set'}
                        </span>
                      </p>
                      <p>
                        <strong>Allergies:</strong> {medicalId.allergies || 'None listed'}
                      </p>
                      <p>
                        <strong>Conditions:</strong> {medicalId.conditions || 'None listed'}
                      </p>
                      <p>
                        <strong>Meds:</strong> {medicalId.current_medicines || 'None listed'}
                      </p>
                    </div>
                    {cardUrl && (
                      <div className="bg-white p-2 rounded-xl shrink-0 text-center">
                        <QRCodeSVG value={cardUrl} size={78} />
                        <span className="block text-[9px] font-bold text-[#06283D] mt-1">
                          SCAN FOR ID
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/80 flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-[#0E7C7B] shrink-0" />
                    <span>
                      {user
                        ? 'Fill out your blood group, allergies, and contacts in Medical ID to display a scannable QR card here.'
                        : 'Sign in and fill out your Medical ID to display allergies and emergency contacts for paramedics.'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
