import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useState } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { ToastProvider } from './components/Toast'
import { EmergencyBar } from './components/EmergencyBar'
import { Navbar } from './components/Navbar'
import { Footer } from './components/Footer'
import { ChatConcierge } from './components/ChatConcierge'
import { SOSDock } from './components/SOSDock'
import { MedicalLiveBackground } from './components/MedicalLiveBackground'
import { HomePage } from './pages/HomePage'
import { BookPage } from './pages/BookPage'
import { MedicinesPage } from './pages/MedicinesPage'
import { AmbulancePage } from './pages/AmbulancePage'
import { MyActivityPage } from './pages/MyActivityPage'
import { PharmacistPage } from './pages/PharmacistPage'
import { LoginPage } from './pages/LoginPage'
import { MedicalIdPage } from './pages/MedicalIdPage'
import { PublicMedicalIdPage } from './pages/PublicMedicalIdPage'
import { CareHubPage } from './pages/CareHubPage'

function RequireAuth({ children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center text-sm font-semibold text-[#0E7C7B] dark:text-[#5EEAD4]">
        Loading MediPilot...
      </div>
    )
  }

  if (!user) {
    return (
      <Navigate
        to="/login"
        state={{ from: `${location.pathname}${location.search}` }}
        replace
      />
    )
  }

  return children
}

function AppRoutes({ cart, setCart }) {
  return (
    <Routes>
      {/* Landing overview & public QR medical ID card */}
      <Route path="/" element={<HomePage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/medical-id/card/:token" element={<PublicMedicalIdPage />} />

      {/* Protected features ask for login first */}
      <Route
        path="/book"
        element={
          <RequireAuth>
            <BookPage />
          </RequireAuth>
        }
      />
      <Route
        path="/medicines"
        element={
          <RequireAuth>
            <MedicinesPage cart={cart} setCart={setCart} />
          </RequireAuth>
        }
      />
      <Route
        path="/ambulance"
        element={
          <RequireAuth>
            <AmbulancePage />
          </RequireAuth>
        }
      />
      <Route
        path="/care"
        element={
          <RequireAuth>
            <CareHubPage setCart={setCart} />
          </RequireAuth>
        }
      />
      <Route
        path="/medical-id"
        element={
          <RequireAuth>
            <MedicalIdPage />
          </RequireAuth>
        }
      />
      <Route
        path="/activity"
        element={
          <RequireAuth>
            <MyActivityPage />
          </RequireAuth>
        }
      />
      <Route
        path="/pharmacist"
        element={
          <RequireAuth>
            <PharmacistPage />
          </RequireAuth>
        }
      />
    </Routes>
  )
}

export default function App() {
  const [cart, setCart] = useState({})
  const cartCount = Object.values(cart).reduce((sum, item) => sum + item.quantity, 0)

  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <div className="relative min-h-screen flex flex-col text-[#06283D] dark:text-[#F0FDFA] transition-colors duration-300">
              <MedicalLiveBackground />
              <div className="relative z-10 min-h-screen flex flex-col">
                <EmergencyBar />
                <Navbar cartCount={cartCount} />

                <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-7">
                  <AppRoutes cart={cart} setCart={setCart} />
                </main>

                <Footer />
                <SOSDock />
                <ChatConcierge />
              </div>
            </div>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}
