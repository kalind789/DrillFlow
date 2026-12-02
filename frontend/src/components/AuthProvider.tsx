import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext } from '../authContext'
import { supabase } from '../supabase'

// Log out after this long without a click, tap or key press. Supabase alone keeps a login alive for weeks.
const IDLE_LIMIT_MS = 24 * 60 * 60 * 1000
const LAST_ACTIVE_KEY = 'drillflow:last-active' // In localStorage, so every open tab shares it.

const lastActive = () => Number(localStorage.getItem(LAST_ACTIVE_KEY) ?? 0)
const markActive = () => localStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()))

// Keeps track of who is logged in and shares it with every component.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    // Called once right away with the saved login (or null), then on every log in, log out and token refresh.
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Logging out clears the clock, so the next log in starts a new one. A saved login from a long
      // idle spell is ended before the app shows. (A login saved before this existed has no clock yet.)
      if (event === 'SIGNED_OUT') localStorage.removeItem(LAST_ACTIVE_KEY)
      else if (newSession && !localStorage.getItem(LAST_ACTIVE_KEY)) markActive()
      if (newSession && Date.now() - lastActive() > IDLE_LIMIT_MS) {
        void supabase.auth.signOut()
        return
      }
      setSession(newSession)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const loggedIn = !!session
  useEffect(() => {
    if (!loggedIn) return
    let lastWrite = 0
    const onActivity = () => {
      // Writing on every mouse move would be wasteful: once every 30 seconds is plenty.
      if (Date.now() - lastWrite > 30_000) {
        lastWrite = Date.now()
        markActive()
      }
    }
    const check = () => {
      if (Date.now() - lastActive() > IDLE_LIMIT_MS) void supabase.auth.signOut()
    }
    onActivity()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((name) => window.addEventListener(name, onActivity, { passive: true }))
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 60_000)
    return () => {
      events.forEach((name) => window.removeEventListener(name, onActivity))
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [loggedIn])

  return <AuthContext.Provider value={session}>{children}</AuthContext.Provider>
}
