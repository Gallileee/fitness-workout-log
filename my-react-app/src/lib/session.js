// src/lib/session.js
// Supabase's access token lasts an hour. With no connection an older one can't be renewed,
// and then Supabase reports "no session" although the user never signed out.
import { isNetworkError } from "./pendingWorkouts"
import { t } from "./i18n.js"

// The session couldn't be renewed for lack of a connection (or a server that is down):
// it is still stored and is renewed later.
export function isSessionUnreachable(error, nav = globalThis.navigator) {
  return Boolean(error) && (error.name === "AuthRetryableFetchError" || isNetworkError(error, nav))
}

// Throws unless `userId` is signed in with a valid session. Without this check supabase-js
// sends the request with the anonymous key: a load then "succeeds" with no rows, and a
// save is refused as if something were wrong with the workout.
export async function requireSession(supabase, userId) {
  const { data, error } = await supabase.auth.getSession()
  if (data?.session?.user?.id === userId) return
  if (isSessionUnreachable(error)) throw new Error("Failed to fetch", { cause: error })
  throw new Error(t("přihlášení vypršelo, přihlas se znovu"))
}

// Signs out on the server too when it can be reached; this device's session goes either way.
export async function signOut(supabase, nav = globalThis.navigator) {
  if (nav?.onLine !== false) {
    const { error } = (await supabase.auth.signOut()) ?? {}
    if (!error) return
  }
  await supabase.auth.signOut({ scope: "local" })
}
