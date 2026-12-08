import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Lock, LogIn, Mail, ShieldCheck, Sparkles, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../components/Toast'

function featureLabel(path) {
  if (!path) return null
  if (path.startsWith('/book')) return 'Doctor Appointments'
  if (path.startsWith('/medicines')) return 'Pharmacy & Medicine Delivery'
  if (path.startsWith('/ambulance')) return 'Ambulance Dispatch'
  if (path.startsWith('/activity')) return 'My Orders & Visits'
  if (path.startsWith('/pharmacist')) return 'Pharmacist Review Console'
  return 'MediPilot Features'
}

export function LoginPage() {
  const { isSupabaseConfigured, backendInfo, signInWithGoogle, signInWithEmail, signInDemo } =
    useAuth()
  const { pushToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const redirectTo = location.state?.from || ''
  const targetFeature = featureLabel(redirectTo)

  const [mode, setMode] = useState('signin')
  const [fullName, setFullName] = useState('Aryan Sharma')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)

  const handleGoogle = async () => {
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      pushToast(err.message || 'Google sign-in failed.', 'error')
      setBusy(false)
    }
  }

  const handleEmailAuth = async () => {
    if (!email.trim() || !password.trim()) {
      pushToast('Please enter both email and password.', 'error')
      return
    }
    setBusy(true)
    try {
      await signInWithEmail({
        email: email.trim(),
        password,
        fullName: fullName.trim(),
        isSignUp: mode === 'signup',
      })
      pushToast(
        mode === 'signup' ? 'Account created and signed in!' : 'Welcome back to MediPilot!',
        'success'
      )
      navigate(redirectTo || '/', { replace: true })
    } catch (err) {
      pushToast(err.message || 'Authentication failed.', 'error')
    } finally {
      setBusy(false)
    }
  }

  const handleDemo = async (role) => {
    setBusy(true)
    try {
      await signInDemo({
        role,
        fullName:
          role === 'pharmacist' ? 'Dr. Priya Nair (Pharmacist)' : fullName.trim() || 'Aryan Sharma',
      })
      pushToast(`Signed in as ${role} (Demo Mode).`, 'success')
      const destination =
        redirectTo || (role === 'pharmacist' ? '/pharmacist' : '/')
      navigate(destination, { replace: true })
    } catch (err) {
      pushToast(err.message || 'Demo login failed. Is the backend running?', 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-[72vh] flex flex-col items-center justify-center py-4 space-y-4">
      <div className="w-full max-w-md rounded-2xl bg-white/88 dark:bg-[#072C42]/88 backdrop-blur-xl p-6 sm:p-8 ring-1 ring-[#F59E0B]/45 dark:ring-[#FBBF24]/45 shadow-2xl space-y-5">
        <div className="text-center space-y-2">
          <div className="w-16 h-16 rounded-2xl overflow-hidden mx-auto shadow-lg shadow-teal-500/25 ring-1 ring-[#F59E0B]/40 bg-[#031633]">
            <img
              src="/medipilot-logo.jpg"
              alt="MediPilot Logo"
              className="w-full h-full object-cover scale-[1.14]"
            />
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 dark:bg-amber-400/15 text-amber-700 dark:text-[#FDE047] px-3 py-1 text-[11px] font-bold tracking-wide uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            MediPilot Patient &amp; Staff Portal
          </div>
          <h1 className="font-display font-black text-2xl sm:text-3xl text-[#06283D] dark:text-white">
            {mode === 'signin' ? 'Sign In to Continue' : 'Create Account'}
          </h1>
          <p className="text-xs sm:text-sm text-[#0B3954] dark:text-[#CCFBF1]/85">
            {targetFeature ? (
              <>
                Please sign in before accessing{' '}
                <strong className="text-[#0E7C7B] dark:text-[#FDE047]">{targetFeature}</strong>.
              </>
            ) : (
              'Sign in to book doctors, order Rx medicines, request ambulances, or chat with our AI concierge.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-2 rounded-xl bg-[#EBF9F7] dark:bg-[#051F30]/90 p-1 ring-1 ring-teal-500/20 dark:ring-teal-300/20">
          <button
            type="button"
            onClick={() => setMode('signin')}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === 'signin'
                ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#042030] shadow'
                : 'text-[#0B3954] dark:text-[#CCFBF1]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`py-2 rounded-lg text-xs font-bold transition ${
              mode === 'signup'
                ? 'bg-gradient-to-r from-[#F59E0B] to-[#FBBF24] text-[#042030] shadow'
                : 'text-[#0B3954] dark:text-[#CCFBF1]'
            }`}
          >
            Create Account
          </button>
        </div>

        <div className="space-y-3">
          {mode === 'signup' && (
            <div className="relative">
              <User className="w-4 h-4 text-[#0E7C7B] dark:text-[#FBBF24] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Full name"
                aria-label="Full name"
                className="w-full rounded-xl border border-teal-500/25 dark:border-amber-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/85 pl-10 pr-3.5 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/55 dark:placeholder:text-teal-200/45 min-h-[42px]"
              />
            </div>
          )}

          <div className="relative">
            <Mail className="w-4 h-4 text-[#0E7C7B] dark:text-[#FBBF24] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address (e.g., aryan@example.com)"
              aria-label="Email address"
              className="w-full rounded-xl border border-teal-500/25 dark:border-amber-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/85 pl-10 pr-3.5 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/55 dark:placeholder:text-teal-200/45 min-h-[42px]"
            />
          </div>

          <div className="relative">
            <Lock className="w-4 h-4 text-[#0E7C7B] dark:text-[#FBBF24] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleEmailAuth()
                }
              }}
              placeholder="Password"
              aria-label="Password"
              className="w-full rounded-xl border border-teal-500/25 dark:border-amber-300/25 bg-[#EBF9F7] dark:bg-[#051F30]/85 pl-10 pr-3.5 py-2.5 text-sm text-[#06283D] dark:text-white placeholder:text-[#0E7C7B]/55 dark:placeholder:text-teal-200/45 min-h-[42px]"
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleEmailAuth}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F59E0B] via-[#FBBF24] to-[#D97706] hover:brightness-110 text-[#042030] font-bold py-3 text-sm transition shadow-lg shadow-amber-500/25 min-h-[44px]"
          >
            <LogIn className="w-4 h-4" />
            {busy ? 'Please wait...' : mode === 'signin' ? 'Sign In' : 'Create Account'}
          </button>
        </div>

        {isSupabaseConfigured && (
          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold py-2.5 text-sm transition min-h-[42px]"
          >
            Continue with Google
          </button>
        )}

        {backendInfo?.demo_mode !== false && (
          <div className="rounded-2xl bg-[#EBF9F7] dark:bg-[#051F30]/80 p-3.5 space-y-2 border border-teal-500/20 dark:border-teal-300/20">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#0E7C7B] dark:text-[#5EEAD4]">
              One-Click Portfolio Demo Access
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('patient')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] font-bold py-2 px-3 text-xs min-h-[38px]"
              >
                <User className="w-3.5 h-3.5" />
                Patient Demo
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemo('pharmacist')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white dark:bg-[#0A3B57] ring-1 ring-teal-500/30 dark:ring-teal-300/30 hover:ring-[#FBBF24] text-[#06283D] dark:text-white font-semibold py-2 px-3 text-xs min-h-[38px]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#0E7C7B] dark:text-[#2DD4BF]" />
                Pharmacist Demo
              </button>
            </div>
          </div>
        )}

        <div className="text-center pt-1">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E7C7B] dark:text-[#FDE047] hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to MediPilot Overview
          </Link>
        </div>
      </div>
    </div>
  )
}
