// src/lib/useUser.js
// Who is signed in: { user: { userId, email } | null, login, logout, loggingOut }. The last one is kept in the browser, so
// that the app opens at once and with no connection too.
import { useState, useEffect } from "react"
import { supabase } from "../supabaseClient"
import { DEMO_USER, isDemo } from "./demoMode.js"
import { browserStorage } from "./preferences.js"
import { clearCopies } from "./deviceCopy.js"
import { isSessionUnreachable, signOut } from "./session.js"

// The user is gone from this device, and the copies of the account with them.
function forgetUser() {
  browserStorage()?.removeItem("user")
  clearCopies(browserStorage())
}

// The last signed-in user from localStorage, so a reload shows the dashboard
// straight away. Read once when App mounts (not in an effect, which would render
// the login screen first). Corrupt or blocked storage means "not signed in".
function loadStoredUser() {
  if (isDemo()) return DEMO_USER
  try {
    const stored = browserStorage().getItem("user")
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

export function useUser() {
  const [user, setUser] = useState(loadStoredUser)
  const [loggingOut, setLoggingOut] = useState(false)

  // The stored user is read above, and Supabase confirms or clears it here.
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) {
        const u = data.session.user
        const userInfo = { userId: u.id, email: u.email }
        setUser(userInfo)
        browserStorage()?.setItem("user", JSON.stringify(userInfo))
      } else if (!isSessionUnreachable(error)) {
        setUser(null)
        forgetUser()
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session?.user) {
          const u = session.user
          const userInfo = { userId: u.id, email: u.email }
          setUser(userInfo)
          browserStorage()?.setItem("user", JSON.stringify(userInfo))
        } else if (event !== "INITIAL_SESSION") {
          // INITIAL_SESSION has no session also when an old one can't be renewed offline;
          // getSession above says which it is.
          setUser(null)
          forgetUser()
        }
      }
    )

    return () => listener.subscription.unsubscribe()
  }, [])

  const login = (userInfo) => {
    setUser(userInfo)
    browserStorage()?.setItem("user", JSON.stringify(userInfo))
  }

  // afterwards(): what else goes with the user, before the copies of the account do.
  const logout = async (afterwards) => {
    setLoggingOut(true)
    try {
      await signOut(supabase)
    } finally {
      setLoggingOut(false)
    }
    setUser(null)
    afterwards()
    forgetUser()
  }

  return { user, login, logout, loggingOut }
}
