import { NavLink, Link } from 'react-router-dom'
import {
  Ambulance,
  CalendarCheck,
  ClipboardList,
  HeartPulse,
  Home,
  Hospital,
  LogIn,
  LogOut,
  Moon,
  PhoneCall,
  Pill,
  ShieldCheck,
  Sun,
  WifiOff,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { NotificationBell } from './NotificationBell'

export function Navbar({ cartCount = 0 }) {
  const { user, signOut } = useAuth()
  const { isDark, toggleTheme, largeText, toggleLargeText, lowBandwidth, toggleLowBandwidth } =
    useTheme()

  const navItems = [
    { to: '/', label: 'Home', icon: Home },
    { to: '/book', label: 'Book', icon: CalendarCheck },
    {
      to: '/medicines',
      label: cartCount > 0 ? `Medicines (${cartCount})` : 'Medicines',
      icon: Pill,
    },
    { to: '/ambulance', label: 'Ambulance', icon: Ambulance },
    { to: '/care', label: 'Care Hub', icon: Hospital },
    { to: '/medical-id', label: 'Medical ID', icon: HeartPulse },
    { to: '/activity', label: 'Orders', icon: ClipboardList },
  ]

  if (user?.is_pharmacist) {
    navItems.push({ to: '/pharmacist', label: 'Rx Staff', icon: ShieldCheck })
  }

  return (
    <header className="sticky top-0 z-40 bg-white/75 dark:bg-[#051F30]/80 backdrop-blur-xl border-b border-teal-500/20 dark:border-teal-300/20 transition-colors">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="w-9 h-9 rounded-xl overflow-hidden shadow-md shadow-teal-500/25 ring-1 ring-teal-400/35 bg-[#031633] shrink-0">
            <img
              src="/medipilot-logo.jpg"
              alt="MediPilot Logo"
              className="w-full h-full object-cover scale-[1.14]"
            />
          </div>
          <div className="hidden sm:block">
            <span className="font-display font-black text-base tracking-tight text-[#06283D] dark:text-white block leading-none">
              Medi<span className="text-[#0E7C7B] dark:text-[#2DD4BF]">Pilot</span>
            </span>
            <span className="text-[10px] font-semibold text-[#0E7C7B] dark:text-[#5EEAD4] block mt-0.5">
              Care &amp; Dispatch
            </span>
          </div>
        </Link>

        <nav className="hidden xl:flex items-center gap-1" aria-label="Main navigation">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition min-h-[34px] whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030] shadow-md shadow-teal-500/25'
                    : 'text-[#0B3954] dark:text-[#CCFBF1] hover:bg-teal-500/10 dark:hover:bg-white/10'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleLargeText}
            aria-label="Toggle elderly large text mode"
            title="Elderly Large Text Mode (A+)"
            className={`inline-flex items-center justify-center rounded-full border px-2.5 py-1.5 text-xs font-black transition min-h-[36px] ${
              largeText
                ? 'bg-[#0E7C7B] text-white border-[#0E7C7B]'
                : 'bg-teal-500/15 dark:bg-[#09344E]/90 border-teal-500/30 dark:border-teal-300/25 text-[#06283D] dark:text-[#5EEAD4]'
            }`}
          >
            A+
          </button>

          <button
            type="button"
            onClick={toggleLowBandwidth}
            aria-label="Toggle low-bandwidth lite mode"
            title="Low-Bandwidth Lite Mode (saves battery/data)"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-semibold transition min-h-[36px] ${
              lowBandwidth
                ? 'bg-amber-500 text-[#042030] border-amber-500 font-bold'
                : 'bg-teal-500/15 dark:bg-[#09344E]/90 border-teal-500/30 dark:border-teal-300/25 text-[#06283D] dark:text-[#5EEAD4]'
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Lite</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex items-center justify-center rounded-full bg-teal-500/15 dark:bg-[#09344E]/90 border border-teal-500/30 dark:border-teal-300/25 text-[#06283D] dark:text-[#5EEAD4] hover:bg-teal-500/25 w-[36px] h-[36px] transition"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-[#FDE047]" aria-hidden="true" />
            ) : (
              <Moon className="w-4 h-4 text-[#0E7C7B]" aria-hidden="true" />
            )}
          </button>

          <NotificationBell />

          <a
            href="tel:112"
            className="inline-flex items-center gap-1 rounded-full bg-[#D7263D] hover:bg-[#c11f34] text-white font-bold px-3 py-1.5 text-xs transition min-h-[36px] shadow-md shadow-[#D7263D]/30"
          >
            <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
            <span>112</span>
          </a>

          {user ? (
            <div className="flex items-center gap-1.5">
              <div className="hidden lg:flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-full bg-teal-500/15 dark:bg-[#09344E]/90 border border-teal-500/30 dark:border-teal-300/25">
                <div className="w-5 h-5 rounded-full bg-[#0E7C7B] dark:bg-[#14B8A6] text-white dark:text-[#042030] font-bold text-[11px] flex items-center justify-center">
                  {(user.full_name || 'U')[0].toUpperCase()}
                </div>
                <span className="text-xs font-semibold text-[#06283D] dark:text-white max-w-[90px] truncate">
                  {user.full_name}
                </span>
              </div>
              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-teal-500/30 dark:border-teal-300/25 text-xs font-semibold text-[#06283D] dark:text-[#CCFBF1] hover:bg-teal-500/10 min-h-[36px]"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] hover:brightness-110 text-white dark:text-[#042030] text-xs font-bold transition min-h-[36px]"
            >
              <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </div>

      {/* Horizontal scroll navigation bar for tablet & mobile */}
      <nav
        className="xl:hidden border-t border-teal-500/20 dark:border-teal-300/20 px-3 py-2 flex items-center gap-1.5 overflow-x-auto"
        aria-label="Mobile navigation"
      >
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition min-h-[34px] ${
                isActive
                  ? 'bg-gradient-to-r from-[#0E7C7B] to-[#0891B2] dark:from-[#14B8A6] dark:to-[#06B6D4] text-white dark:text-[#042030]'
                  : 'bg-teal-500/10 dark:bg-[#09344E]/80 text-[#06283D] dark:text-[#CCFBF1]'
              }`
            }
          >
            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  )
}
