// The app with an account, in two tabs of one browser. The server is played by the test: the few answers of
// Supabase the app needs, over a list of workouts.
import { expect, test } from '@playwright/test'

const SERVER = 'https://example.supabase.co' // VITE_SUPABASE_URL of the tested build
const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'me@example.com' }
const WORKOUT = {
  id: '00000000-0000-4000-8000-0000000000aa',
  date: '2026-12-20',
  type: 'push',
  exercises: [{ id: 1, name: 'Bench Press (Barbell)', sets: 4, reps: 6, weight: 80 }],
  note: 'z tělocvičny bez signálu',
}
const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }

test.use({ serviceWorkers: 'block' })

test('a workout sent by two tabs at once and then deleted stays deleted', async ({ context, page: first }) => {
  let rows = []
  const sending = [] // new workouts on their way: { from, arrive() }
  await context.route(`${SERVER}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const answer = (json, status = 200) => route.fulfill({ status, json, headers: HEADERS })
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: HEADERS })
    if (url.pathname !== '/rest/v1/workouts') return answer([])
    const id = url.searchParams.get('id')?.replace('eq.', '')
    const matching = rows.filter((row) => !id || row.id === id)
    if (request.method() === 'GET') return answer(matching)
    if (request.method() === 'DELETE') {
      rows = rows.filter((row) => !matching.includes(row))
      return answer(matching)
    }
    await new Promise((arrive) => sending.push({ from: request.frame().page(), arrive }))
    const fresh = [request.postDataJSON()].flat().filter((row) => !rows.some((old) => old.id === row.id))
    rows.push(...fresh)
    return answer(fresh, 201)
  })
  await context.addInitScript(
    ({ user, workout }) => {
      if (localStorage.getItem('seeded')) return
      const session = { access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user }
      localStorage.setItem('sb-example-auth-token', JSON.stringify(session))
      localStorage.setItem('user', JSON.stringify({ userId: user.id, email: user.email }))
      localStorage.setItem(`fitness.pendingWorkouts.${user.id}`, JSON.stringify([workout]))
      localStorage.setItem('seeded', 'yes')
    },
    { user: USER, workout: WORKOUT },
  )
  const list = async (page) => {
    const tab = page.getByRole('button', { name: 'Tréninky', exact: true })
    if (await tab.isVisible()) await tab.click()
  }

  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.goto('/')
  await list(second)
  await expect(second.getByText(WORKOUT.note)).toBeVisible()
  await second.waitForTimeout(700) // time to send it as well

  sending[0].arrive()
  await list(first)
  await expect(first.getByText('Čeká na připojení')).toBeHidden()
  expect(rows).toHaveLength(1)
  await first.getByRole('button', { name: /^Smazat trénink/ }).click()
  await first.getByRole('button', { name: 'Smazat', exact: true }).click()
  await expect(first.getByText(WORKOUT.note)).toBeHidden()
  expect(rows).toHaveLength(0)

  for (const { arrive } of sending) arrive()
  await second.waitForTimeout(700)
  expect(rows).toHaveLength(0)
  await second.reload()
  await list(second)
  await expect(second.getByText('Zatím žádné tréninky.')).toBeVisible()
})
