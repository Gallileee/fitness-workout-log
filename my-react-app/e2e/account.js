// The app with an account, against a server played by the test: the answers of Supabase the app needs, over rows
// in memory. Like the real one, it shows and changes only the rows of whoever is signed in.
import { test as base, expect } from '@playwright/test'

export { expect }
export const SERVER = 'https://example.supabase.co' // VITE_SUPABASE_URL of the tested build

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
export const ME = { id: '00000000-0000-4000-8000-000000000001', email: 'me@example.com', password: 'moje heslo' }
export const OTHER = { id: '00000000-0000-4000-8000-000000000002', email: 'other@example.com', password: 'jiné heslo' }

export const session = ({ id, email }) => ({
  access_token: `token-${id}`,
  refresh_token: `refresh-${id}`,
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id, email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' },
})

const sorted = (value) =>
  Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])])) : value
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))

// rows: { workouts: [...], … }. before(request): runs before each one is answered, to hold it or to count it. It can
// return "lost" (it never arrived) or "unanswered" (it did what it should, and the answer got lost).
export async function playServer(context, { users = [ME, OTHER], rows = {}, before = () => {} } = {}) {
  const server = { rows: { workouts: [], ...rows }, before }

  const auth = (request, url) => {
    if (url.pathname.endsWith('/logout')) return { status: 204 }
    const { email, password, refresh_token: refresh } = request.postDataJSON() ?? {}
    const user = users.find((u) => (refresh ? refresh === `refresh-${u.id}` : u.email === email && u.password === password))
    return user ? { json: session(user) } : { status: 400, json: { code: 'invalid_credentials', msg: 'Invalid login credentials' } }
  }

  const table = async (request, url) => {
    const owner = /token-(\S+)/.exec((await request.headerValue('authorization')) ?? '')?.[1]
    const name = url.pathname.split('/').at(-1)
    const all = (server.rows[name] ??= [])
    const conditions = [...url.searchParams].filter(([, value]) => /^(eq|is|in)\./.test(value))
    const meets = (row) =>
      row.user_id === owner &&
      conditions.every(([column, condition]) => {
        const [, how, value] = /^(eq|is|in)\.([\s\S]*)$/.exec(condition)
        if (how === 'is') return row[column] == null
        if (how === 'in') return value.slice(1, -1).split(',').map((v) => v.replaceAll('"', '')).includes(String(row[column]))
        return row[column] !== null && typeof row[column] === 'object' ? same(row[column], JSON.parse(value)) : String(row[column]) === value
      })
    const method = request.method()
    if (method === 'GET') {
      const found = all.filter(meets).sort((a, b) => (a.date < b.date ? 1 : -1))
      return { json: found }
    }
    if (method === 'DELETE') {
      const gone = all.filter(meets)
      server.rows[name] = all.filter((row) => !gone.includes(row))
      return { json: gone }
    }
    if (method === 'PATCH') {
      const changed = all.filter(meets)
      for (const row of changed) Object.assign(row, request.postDataJSON())
      return { json: changed }
    }
    const wanted = [request.postDataJSON()].flat()
    if (wanted.some((row) => row.user_id !== owner)) return { status: 403, json: { code: '42501', message: 'new row violates row-level security policy' } }
    const keys = (url.searchParams.get('on_conflict') ?? 'id').split(',')
    const keep = /ignore-duplicates/.test((await request.headerValue('prefer')) ?? '')
    const written = []
    for (const row of wanted) {
      const old = all.find((r) => keys.every((key) => r[key] !== undefined && r[key] === row[key]))
      if (old && keep) continue
      if (old) written.push(Object.assign(old, row))
      else {
        const made = { id: crypto.randomUUID(), ...row }
        all.push(made)
        written.push(made)
      }
    }
    const single = /vnd\.pgrst\.object/.test((await request.headerValue('accept')) ?? '')
    return { status: 201, json: single ? written[0] : written }
  }

  await context.route(`${SERVER}/**`, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: HEADERS })
    const fate = await server.before(request)
    if (fate === 'lost') return route.abort('internetdisconnected')
    const url = new URL(request.url())
    const { status = 200, json } = url.pathname.startsWith('/auth/') ? auth(request, url) : await table(request, url)
    if (fate === 'unanswered') return route.abort('internetdisconnected')
    return route.fulfill({ status, headers: HEADERS, ...(json !== undefined && { json }) })
  })
  return server
}

export const workout = (values) => ({
  id: crypto.randomUUID(),
  user_id: ME.id,
  date: '2026-12-20',
  type: 'push',
  note: '',
  exercises: [{ id: 1, name: 'Bench Press (Barbell)', sets: 4, reps: 6, weight: 80 }],
  ...values,
})

export async function signIn(page, user = ME) {
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Heslo').fill(user.password)
  await page.getByRole('button', { name: 'Přihlásit se' }).click()
}

export async function signOut(page) {
  await page.getByRole('navigation', { name: 'Hlavní navigace' }).getByRole('button', { name: 'Nastavení' }).click()
  await page.getByRole('button', { name: 'Odhlásit se' }).click()
  await expect(page.getByLabel('Heslo')).toBeVisible()
}

// The list of workouts, which the phone has on a page of its own.
export async function showList(page) {
  const tab = page.getByRole('button', { name: 'Tréninky', exact: true })
  await page.getByRole('navigation', { name: 'Hlavní navigace' }).waitFor()
  if (await tab.isVisible()) await tab.click()
  else await page.getByRole('navigation', { name: 'Hlavní navigace' }).getByRole('button', { name: 'Přehled' }).click()
}

export const card = (page, text) => page.locator('.workout-card').filter({ hasText: text })

export async function log(page, note, { exercise = 'Bench Press (Barbell)' } = {}) {
  await page.getByRole('button', { name: 'Nový trénink' }).click()
  const form = page.getByRole('dialog', { name: 'Nový trénink' })
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(exercise)
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByLabel('Poznámka').fill(note)
  await form.getByRole('button', { name: 'Uložit trénink' }).click()
  await expect(form).toBeHidden()
  await page.getByRole('dialog', { name: 'Trénink uložený' }).getByRole('button', { name: 'Hotovo' }).click()
}

export const test = base.extend({
  // Most tests aren't about the installed app, and its worker would answer instead of the played server.
  serviceWorkers: 'block',
})
