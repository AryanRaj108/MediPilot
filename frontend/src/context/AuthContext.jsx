import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, getAccessToken, setDemoToken } from '../lib/api'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [backendInfo, setBackendInfo] = useState({ demo_mode: true, ai_configured: false })

  const refreshProfile = useCallback(async () => {
    try {
      const health = await api('/health')
      setBackendInfo(health)
    } catch {
      // backend might be starting up
    }

    const token = await getAccessToken()
    if (!token) {
      setUser(null)
      setLoading(false)
      return
    }

    try {
      const me = await api('/auth/me')
      setUser(me)
    } catch {
      setDemoToken('')
      setUser(null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshProfile()
    if (!supabase) return undefined
    const { data: listener } = supabase.auth.onAuthStateChange(() => {
      refreshProfile()
    })
    return () => listener?.subscription?.unsubscribe()
  }, [refreshProfile])

  const signInWithGoogle = async () => {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase Google OAuth is not configured. Use Email or Demo Sign-In below.')
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    })
    if (error) throw error
  }

  const signInWithEmail = async ({ email, password, fullName, isSignUp }) => {
    if (isSupabaseConfigured && supabase) {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName || email.split('@')[0] } },
        })
        if (error) throw error
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      }
      await refreshProfile()
      return
    }

    const role = email.toLowerCase().includes('pharmacist') ? 'pharmacist' : 'patient'
    await signInDemo({
      role,
      fullName: fullName || email.split('@')[0] || 'Patient',
      email,
    })
  }

  const signInDemo = async ({ role = 'patient', fullName = 'Aryan Sharma', email }) => {
    const resp = await api('/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify({
        role,
        full_name: fullName,
        email: email || (role === 'pharmacist' ? 'pharmacist@medipilot.local' : 'patient@medipilot.local'),
      }),
    })
    setDemoToken(resp.access_token)
    await refreshProfile()
    return resp.user
  }

  const signOut = async () => {
    setDemoToken('')
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        backendInfo,
        isSupabaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signInDemo,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
