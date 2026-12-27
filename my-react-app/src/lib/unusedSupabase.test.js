import { afterEach, expect, test, vi } from "vitest"
import { createClient } from "@supabase/supabase-js"
import { RealtimeClient } from "./unusedSupabase"

// The real supabase-js, with the unused parts replaced as in the build (vite.config.js).
const URL_BASE = "https://project.supabase.co"
const USER = { id: "u1", email: "a@example.com", aud: "authenticated" }

const answer = (body, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { "content-type": "application/json" } })

function start() {
  const requests = []
  const fetch = vi.fn(async (input, init = {}) => {
    const url = new URL(String(input))
    requests.push({ method: init.method ?? "GET", path: url.pathname + url.search, token: new Headers(init.headers).get("authorization") })
    if (url.pathname === "/auth/v1/token") {
      return answer({ access_token: "user-token", refresh_token: "r", token_type: "bearer", expires_in: 3600, user: USER })
    }
    if (url.pathname === "/auth/v1/logout") return answer(null, 204)
    return answer([{ id: 1 }])
  })
  const client = createClient(URL_BASE, "anon-key", { global: { fetch } })
  return { client, requests }
}

afterEach(() => localStorage.clear())

test("the client is built without the real Realtime, Storage and Edge Functions", () => {
  const { client } = start()
  expect(client.realtime).toBeInstanceOf(RealtimeClient)
  expect(() => client.channel("x")).toThrow(/Realtime is left out/)
  expect(() => client.storage.from("x")).toThrow(/Storage is left out/)
  expect(() => client.functions).toThrow(/Edge Functions is left out/)
})

test("sign-in, reading and writing rows, and sign-out work without them", async () => {
  const { client, requests } = start()
  const events = []
  client.auth.onAuthStateChange((event) => events.push(event))
  await client.auth.getSession()

  const { data, error } = await client.auth.signInWithPassword({ email: USER.email, password: "test-password" })
  expect(error).toBeNull()
  expect(data.session.user.id).toBe("u1")

  const read = await client.from("workouts").select("*").eq("user_id", "u1").order("date", { ascending: false })
  expect(read.data).toEqual([{ id: 1 }])
  await client.from("workouts").upsert({ id: 1 }).select()
  expect((await client.auth.signOut()).error).toBeNull()
  await client.from("workouts").select("*")

  expect(requests.filter((r) => r.path.startsWith("/rest/"))).toEqual([
    { method: "GET", path: "/rest/v1/workouts?select=*&user_id=eq.u1&order=date.desc", token: "Bearer user-token" },
    { method: "POST", path: "/rest/v1/workouts?select=*", token: "Bearer user-token" },
    { method: "GET", path: "/rest/v1/workouts?select=*", token: "Bearer anon-key" },
  ])
  expect(events).toEqual(["INITIAL_SESSION", "SIGNED_IN", "SIGNED_OUT"])
})
