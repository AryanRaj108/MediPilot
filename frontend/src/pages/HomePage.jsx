import { Link, useNavigate } from 'react-router-dom'
import {
  AlertOctagon,
  Ambulance,
  ArrowRight,
  Baby,
  Bone,
  Bot,
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  HeartPulse,
  Languages,
  Lock,
  LogIn,
  MapPin,
  PhoneCall,
  Pill,
  QrCode,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const SPECIALTIES = [
  { id: 'general', name: 'General Physician', desc: 'Fevers, checkups & primary care', icon: Stethoscope },
  { id: 'cardiology', name: 'Cardiology', desc: 'Heart health & ECG consultations', icon: HeartPulse },
  { id: 'pediatrics', name: 'Pediatrics', desc: 'Child & adolescent care', icon: Baby },
  { id: 'ortho', name: 'Orthopedics', desc: 'Joints, fractures & sports care', icon: Bone },
  { id: 'derma', name: 'Dermatology', desc: 'Skin, hair & allergy specialists', icon: Sparkles },
  { id: 'eye', name: 'Ophthalmology', desc: 'Vision & eye health exams', icon: Eye },
]

const STEPS = [
  {
    num: '01',
    title: 'SOS + QR Medical ID Ready',
    desc: 'Save blood group, allergies, ABHA ID & emergency contacts once. One tap opens 112, shares GPS via SMS/WhatsApp, and shows paramedics your scannable Medical ID.',
    icon: QrCode,
  },
  {
    num: '02',
    title: 'Triage in Your Own Language',
    desc: 'Speak or type across 23 Indian languages from Kashmir to Kanyakumari. Hard-coded red flags push immediately to 112; otherwise the AI strictly routes, books, or orders.',
    icon: Languages,
  },
  {
    num: '03',
    title: 'Live Tracking & Pharmacist Gate',
    desc: 'Track ambulance dispatch and medicine delivery live on Leaflet + OpenStreetMap with ETA updates while Rx orders stay gated for licensed pharmacist approval.',
    icon: MapPin,
  },
]

const SAFETY_PILLARS = [
  {
    title: '112 Always One Tap Away',
    desc: 'Every screen keeps a direct 112 call link in the top banner, navbar, and floating SOS bar—no sign-in required.',
    icon: PhoneCall,
  },
  {
    title: 'Routes, Books & Orders Only',
    desc: 'The AI never diagnoses or gives treatment advice. Red-flag symptoms always trigger immediate 112 escalation.',
    icon: Bot,
  },
  {
    title: 'Zero Auto-Approved Rx',
    desc: 'Medical ID conflict checks flag allergies while licensed pharmacists keep final approval authority via signed URLs.',
    icon: FileCheck2,
  },
  {
    title: 'Private Health Storage & RLS',
    desc: 'Prescriptions, Medical IDs, and family health vaults are protected with Row Level Security and Fernet encryption.',
    icon: ShieldCheck,
  },
]

export function HomePage() {
  const navigate = useNavigate()
  const { user } = useAuth()

  const openSosModal = () => window.dispatchEvent(new CustomEvent('medipilot:open-sos'))
  const openTriage = (lang = 'en') =>
    window.dispatchEvent(new CustomEvent('medipilot:open-triage', { detail: { language: lang } }))

  return (
    <div className="space-y-12 animate-entrance">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-white/82 dark:bg-gradient-to-br dark:from-[#072E46]/88 dark:via-[#09435E]/88 dark:to-[#0A5769]/88 backdrop-blur-xl p-6 sm:p-10 ring-1 ring-teal-500/25 dark:ring-[#2DD4BF]/35 shadow-2xl">
        <div className="max-w-3xl space-y-5 relative z-10">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/25 text-[#D7263D] dark:text-[#FDA4AF] ring-1 ring-[#D7263D]/35 px-3.5 py-1.5 text-xs font-bold tracking-wide uppercase">
            <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />
            Emergency-First Healthcare · SOS + Medical ID · Multilingual AI Triage
          </div>

          <h1 className="font-display font-black text-3xl sm:text-5xl tracking-tight text-[#06283D] dark:text-white leading-[1.08]">
            Right care fast,{' '}
            <span className="bg-gradient-to-r from-[#0E7C7B] via-[#0891B2] to-[#0284C7] dark:from-[#5EEAD4] dark:via-[#2DD4BF] dark:to-[#38BDF8] bg-clip-text text-transparent">
              in your own language
            </span>
            —with 112 one tap away.
          </h1>

          <p className="text-base sm:text-lg text-[#0B3954] dark:text-[#CCFBF1]/90 leading-relaxed">
            An emergency-first healthcare app combining <strong>One-Tap SOS &amp; QR Medical ID</strong>,{' '}
            <strong>voice &amp; multilingual AI triage</strong> across all 23 Indian languages from
            Kashmir to Kanyakumari, and <strong>live Leaflet ambulance &amp; medicine tracking</strong>.
            Our AI strictly routes, books, and orders—it <strong>never diagnoses or gives treatment advice</strong>.
          </p>

          {!user && (
            <div className="inline-flex items-center gap-2 rounded-xl bg-amber-500/15 dark:bg-amber-400/15 text-amber-800 dark:text-[#FDE047] ring-1 ring-amber-500/35 px-3.5 py-2 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              112 &amp; SOS GPS sharing work immediately. Sign in to run AI triage, save Medical ID,
              book doctors, or order medicines.
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={openSosModal}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-black px-5 py-3 text-sm transition hover:-translate-y-0.5 shadow-lg shadow-[#D7263D]/35 min-h-[44px]"
            >
              <AlertOctagon className="w-4 h-4" aria-hidden="true" />
              One-Tap SOS &amp; Medical ID
            </button>
            <button
              type="button"
              onClick={() => openTriage('en')}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold px-5 py-3 text-sm transition hover:-translate-y-0.5 shadow-lg shadow-teal-500/25 min-h-[44px]"
            >
              <Languages className="w-4 h-4" aria-hidden="true" />
              Voice &amp; AI Triage (23 Indian Languages)
            </button>
            <Link
              to="/ambulance"
              className="inline-flex items-center gap-2 rounded-xl bg-[#06283D] dark:bg-[#0B3954]/90 hover:bg-[#0B3954] dark:hover:bg-[#104B6E] text-white ring-1 ring-[#0891B2]/40 dark:ring-[#38BDF8]/40 font-semibold px-5 py-3 text-sm transition hover:-translate-y-0.5 shadow-lg min-h-[44px]"
            >
              <Ambulance className="w-4 h-4 text-[#FB7185]" aria-hidden="true" />
              Live Ambulance Map
            </Link>
            {!user ? (
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#042030] font-bold px-5 py-3 text-sm transition hover:-translate-y-0.5 shadow-lg shadow-amber-500/25 min-h-[44px]"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                Sign In
              </Link>
            ) : (
              <Link
                to="/medical-id"
                className="inline-flex items-center gap-2 rounded-xl bg-white/90 dark:bg-[#0B3954]/80 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30 font-bold px-5 py-3 text-sm transition hover:-translate-y-0.5 min-h-[44px]"
              >
                <QrCode className="w-4 h-4" aria-hidden="true" />
                Edit Medical ID QR
              </Link>
            )}
          </div>
        </div>

        {/* 4-Card Key Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-8 pt-8 border-t border-teal-500/20 dark:border-teal-300/20">
          <a
            href="tel:112"
            className="flex items-center gap-3.5 rounded-2xl bg-[#FFF0F2] dark:bg-[#D7263D]/20 p-4 ring-1 ring-[#D7263D]/35 dark:ring-[#FB7185]/45 hover:ring-[#D7263D] transition"
          >
            <div className="w-11 h-11 rounded-full bg-[#D7263D] text-white flex items-center justify-center shrink-0 shadow-md shadow-[#D7263D]/40">
              <PhoneCall className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display font-black text-xl text-[#D7263D] dark:text-[#FDA4AF]">
                112 · 1-Tap
              </div>
              <div className="text-xs text-[#06283D] dark:text-white/90 font-medium">
                Always reachable on every screen
              </div>
            </div>
          </a>

          <div className="flex items-center gap-3.5 rounded-2xl bg-[#EBF9F7] dark:bg-[#052336]/75 ring-1 ring-teal-500/20 dark:ring-teal-300/20 p-4">
            <div className="w-11 h-11 rounded-full bg-[#FFF0F2] dark:bg-[#D7263D]/20 text-[#D7263D] dark:text-[#FB7185] ring-1 ring-[#D7263D]/25 dark:ring-[#FB7185]/30 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display font-black text-xl text-[#06283D] dark:text-white">
                8 min Live ETA
              </div>
              <div className="text-xs text-[#0B3954] dark:text-[#99F6E4]">
                Leaflet OSM dispatch map
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl bg-[#EBF9F7] dark:bg-[#052336]/75 ring-1 ring-teal-500/20 dark:ring-teal-300/20 p-4">
            <div className="w-11 h-11 rounded-full bg-teal-500/15 dark:bg-[#14B8A6]/25 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/30 dark:ring-[#2DD4BF]/35 flex items-center justify-center shrink-0">
              <Languages className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display font-black text-xl text-[#06283D] dark:text-white">
                23 Languages
              </div>
              <div className="text-xs text-[#0B3954] dark:text-[#99F6E4]">
                Kashmir to Kanyakumari · Voice &amp; Text
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3.5 rounded-2xl bg-[#EBF9F7] dark:bg-[#052336]/75 ring-1 ring-teal-500/20 dark:ring-teal-300/20 p-4">
            <div className="w-11 h-11 rounded-full bg-sky-500/15 dark:bg-[#38BDF8]/20 text-[#0284C7] dark:text-[#38BDF8] ring-1 ring-sky-500/30 dark:ring-[#38BDF8]/35 flex items-center justify-center shrink-0">
              <Pill className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="font-display font-black text-xl text-[#06283D] dark:text-white">
                28+ Rx/OTC
              </div>
              <div className="text-xs text-[#0B3954] dark:text-[#99F6E4]">
                Rx Scan + Pharmacist Gate
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Emergency-First Architecture Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-2xl text-[#06283D] dark:text-white">
              Emergency-First Care Pillars
            </h2>
            <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
              SOS + Medical ID, multilingual AI routing, live map tracking, and safe care fulfillment.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={openSosModal}
            className="text-left group rounded-2xl bg-white/80 hover:bg-white/95 dark:bg-[#072C42]/80 dark:hover:bg-[#0B3C59]/90 backdrop-blur-md p-5 ring-1 ring-[#D7263D]/30 hover:ring-[#D7263D] transition shadow-lg flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFF0F2] dark:bg-[#D7263D]/20 text-[#D7263D] dark:text-[#FB7185] flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                SOS + QR Medical ID
              </h3>
              <p className="text-xs text-[#0B3954]/85 dark:text-[#CCFBF1]/80 leading-relaxed">
                1-tap 112 call, GPS SMS/WhatsApp alert, and a public QR Medical ID showing blood
                group, allergies, medications &amp; ABHA ID.
              </p>
            </div>
            <span className="text-xs font-bold text-[#D7263D] dark:text-[#FDA4AF] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
              Launch SOS Panel <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => openTriage('hi')}
            className="text-left group rounded-2xl bg-white/80 hover:bg-white/95 dark:bg-[#072C42]/80 dark:hover:bg-[#0B3C59]/90 backdrop-blur-md p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/25 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF] transition shadow-lg flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#2DD4BF] flex items-center justify-center">
                <Languages className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                Multilingual AI Triage
              </h3>
              <p className="text-xs text-[#0B3954]/85 dark:text-[#CCFBF1]/80 leading-relaxed">
                Voice &amp; text routing across 23 Indian languages (Kashmir to Kanyakumari). Escalates
                red flags to 112; routes, books &amp; orders without diagnosing.
              </p>
            </div>
            <span className="text-xs font-bold text-[#0E7C7B] dark:text-[#5EEAD4] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
              Try All 23 Languages <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </button>

          <Link
            to="/ambulance"
            className="group rounded-2xl bg-white/80 hover:bg-white/95 dark:bg-[#072C42]/80 dark:hover:bg-[#0B3C59]/90 backdrop-blur-md p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/25 hover:ring-[#0891B2] dark:hover:ring-[#38BDF8] transition shadow-lg flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-sky-500/15 dark:bg-[#38BDF8]/20 text-[#0891B2] dark:text-[#38BDF8] flex items-center justify-center">
                <MapPin className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                Live Leaflet Tracking
              </h3>
              <p className="text-xs text-[#0B3954]/85 dark:text-[#CCFBF1]/80 leading-relaxed">
                Real-time moving ambulance and pharmacy delivery map on OpenStreetMap with live ETA
                and notification bell updates.
              </p>
            </div>
            <span className="text-xs font-bold text-[#0891B2] dark:text-[#38BDF8] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
              Open Live Dispatch <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>

          <Link
            to="/medicines"
            className="group rounded-2xl bg-white/80 hover:bg-white/95 dark:bg-[#072C42]/80 dark:hover:bg-[#0B3C59]/90 backdrop-blur-md p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/25 hover:ring-[#F59E0B] dark:hover:ring-[#FBBF24] transition shadow-lg flex flex-col justify-between gap-3"
          >
            <div className="space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 dark:bg-[#FBBF24]/20 text-[#D97706] dark:text-[#FBBF24] flex items-center justify-center">
                <Pill className="w-5 h-5" />
              </div>
              <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                Rx Scan, Booking &amp; Care Hub
              </h3>
              <p className="text-xs text-[#0B3954]/85 dark:text-[#CCFBF1]/80 leading-relaxed">
                Scan prescriptions into cart with Medical ID conflict checks, generic options,
                hospitals, blood banks &amp; doctor booking.
              </p>
            </div>
            <span className="text-xs font-bold text-[#D97706] dark:text-[#FBBF24] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition">
              Open Pharmacy &amp; Care <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        </div>
      </section>

      {/* How MediPilot Works (3-Step Journey) */}
      <section className="rounded-3xl bg-white/80 dark:bg-[#072C42]/80 backdrop-blur-xl p-6 sm:p-8 ring-1 ring-teal-500/25 dark:ring-teal-300/25 shadow-xl space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#2DD4BF]">
              End-to-End Care Workflow
            </span>
            <h2 className="font-display font-bold text-2xl text-[#06283D] dark:text-white mt-0.5">
              How MediPilot Works in 3 Steps
            </h2>
          </div>
          {!user && (
            <Link
              to="/login"
              className="text-xs font-bold text-[#0E7C7B] dark:text-[#FDE047] hover:underline inline-flex items-center gap-1"
            >
              Start with Sign In <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {STEPS.map(({ num, title, desc, icon: Icon }) => (
            <div
              key={num}
              className="rounded-2xl bg-[#EBF9F7] dark:bg-[#051F30]/80 p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/20 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-black text-2xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#5EEAD4] dark:to-[#38BDF8] bg-clip-text text-transparent">
                  {num}
                </span>
                <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#09344E] text-[#0E7C7B] dark:text-[#2DD4BF] flex items-center justify-center ring-1 ring-teal-500/20 dark:ring-teal-300/20">
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                {title}
              </h3>
              <p className="text-xs text-[#0B3954]/85 dark:text-[#CCFBF1]/80 leading-relaxed">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Safety & Engineering Guarantees */}
      <section className="space-y-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-[#06283D] dark:text-white">
            Safety, Privacy &amp; Compliance Guardrails
          </h2>
          <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
            Built with strict healthcare boundaries, Row Level Security, and encrypted credentials.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SAFETY_PILLARS.map(({ title, desc, icon: Icon }) => (
            <div
              key={title}
              className="rounded-2xl bg-white/75 dark:bg-[#072C42]/75 backdrop-blur-md p-4 ring-1 ring-teal-500/20 dark:ring-teal-300/20 flex items-start gap-3 shadow"
            >
              <div className="w-9 h-9 rounded-xl bg-teal-500/15 dark:bg-[#14B8A6]/20 text-[#0E7C7B] dark:text-[#5EEAD4] flex items-center justify-center shrink-0 mt-0.5">
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display font-bold text-sm text-[#06283D] dark:text-white flex items-center gap-1">
                  {title}
                </h3>
                <p className="text-xs text-[#0B3954]/80 dark:text-[#CCFBF1]/75 mt-1 leading-relaxed">
                  {desc}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Specialty Directory */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-2xl text-[#06283D] dark:text-white">
              Browse by Specialty
            </h2>
            <p className="text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
              Select a department to view available doctors, portraits, and live time slots.
            </p>
          </div>
          <Link
            to="/book"
            className="text-sm font-semibold text-[#0E7C7B] dark:text-[#5EEAD4] hover:underline inline-flex items-center gap-1"
          >
            All doctors <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SPECIALTIES.map(({ id, name, desc, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => navigate(`/book?specialty=${id}`)}
              className="text-left rounded-2xl bg-white/80 hover:bg-white/95 dark:bg-[#072C42]/80 dark:hover:bg-[#0B3C59]/90 backdrop-blur-md p-5 ring-1 ring-teal-500/20 dark:ring-teal-300/25 hover:ring-[#0E7C7B] dark:hover:ring-[#2DD4BF] hover:-translate-y-0.5 transition shadow-lg flex items-start gap-4 group"
            >
              <div className="w-11 h-11 rounded-xl bg-teal-500/15 dark:bg-gradient-to-br dark:from-[#14B8A6]/30 dark:to-[#06B6D4]/30 text-[#0E7C7B] dark:text-[#5EEAD4] ring-1 ring-teal-500/25 dark:ring-[#2DD4BF]/30 flex items-center justify-center shrink-0 group-hover:bg-[#0E7C7B] group-hover:text-white dark:group-hover:from-[#14B8A6] dark:group-hover:to-[#06B6D4] dark:group-hover:text-[#042030] transition">
                <Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="flex-1">
                <h3 className="font-display font-bold text-base text-[#06283D] dark:text-white">
                  {name}
                </h3>
                <p className="text-xs text-[#0B3954]/80 dark:text-[#99F6E4]/80 mt-1">{desc}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-[#0E7C7B]/70 dark:text-[#5EEAD4]/70 group-hover:text-[#0E7C7B] dark:group-hover:text-[#5EEAD4] mt-1" />
            </button>
          ))}
        </div>
      </section>

      {/* Emergency Support Callout */}
      <section className="rounded-2xl bg-gradient-to-r from-[#D7263D]/15 via-[#FFF0F2]/85 to-[#EBF9F7]/85 dark:from-[#D7263D]/25 dark:via-[#3A0A1E]/75 dark:to-[#072C42]/85 backdrop-blur-md p-6 ring-1 ring-[#D7263D]/35 dark:ring-[#FB7185]/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-lg">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-[#D7263D] dark:text-[#FDA4AF] shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display font-bold text-lg text-[#06283D] dark:text-white">
              Need immediate emergency assistance?
            </h2>
            <p className="text-xs sm:text-sm text-[#0B3954] dark:text-[#CCFBF1]/90">
              In-app dispatch is a prototype. For urgent life-threatening symptoms, always dial 112
              directly—no sign-in required.
            </p>
          </div>
        </div>
        <a
          href="tel:112"
          className="inline-flex items-center gap-2 rounded-xl bg-[#D7263D] hover:bg-[#c11f34] text-white font-bold px-5 py-3 text-sm shrink-0 shadow-md shadow-[#D7263D]/30 min-h-[44px]"
        >
          <PhoneCall className="w-4 h-4" />
          Dial 112 Now
        </a>
      </section>
    </div>
  )
}
