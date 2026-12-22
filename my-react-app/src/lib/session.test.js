import { describe, test, expect, vi } from "vitest"
import { isNetworkError } from "./pendingWorkouts"
import { isSessionUnreachable, requireSession, signOut } from "./session"

const online = { onLine: true }
const unreachable = Object.assign(new Error("{}"), { name: "AuthRetryableFetchError" })
const client = (session, error = null) => ({ auth: { getSession: async () => ({ data: { session }, error }) } })

describe("requireSession", () => {
  test("passes for the signed-in user only", async () => {
    const supabase = client({ user: { id: "u1" } })
    await expect(requireSession(supabase, "u1")).resolves.toBeUndefined()
    await expect(requireSession(supabase, "u2")).rejects.toThrow(/přihlas se znovu/)
    await expect(requireSession(client(null), "u1")).rejects.toThrow(/přihlas se znovu/)
  })

  test("a session that can't be renewed offline counts as a lost connection", async () => {
    const err = await requireSession(client(null, unreachable), "u1").catch((e) => e)
    expect(isNetworkError(err, online)).toBe(true)
  })
})

test("isSessionUnreachable tells a lost connection from a signed-out user", () => {
  expect(isSessionUnreachable(unreachable, online)).toBe(true)
  expect(isSessionUnreachable(null, { onLine: false })).toBe(false)
  expect(isSessionUnreachable(new Error("Invalid Refresh Token"), online)).toBe(false)
})

describe("signOut", () => {
  const supabaseWith = (error) => ({ auth: { signOut: vi.fn(async () => ({ error })) } })

  test("online: everywhere, once", async () => {
    const supabase = supabaseWith(null)
    await signOut(supabase, online)
    expect(supabase.auth.signOut.mock.calls).toEqual([[]])
  })

  test("offline or when the server fails: at least this device", async () => {
    const offline = supabaseWith(null)
    await signOut(offline, { onLine: false })
    expect(offline.auth.signOut.mock.calls).toEqual([[{ scope: "local" }]])

    const failing = supabaseWith(new Error("Failed to fetch"))
    await signOut(failing, online)
    expect(failing.auth.signOut).toHaveBeenLastCalledWith({ scope: "local" })
  })
})
