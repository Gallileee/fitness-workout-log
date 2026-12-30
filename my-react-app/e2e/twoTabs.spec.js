// Two tabs of one browser, with an account.
import { card, expect, ME, playServer, session, showList, test, workout } from './account.js'

test('a workout sent by two tabs at once and then deleted stays deleted', async ({ context, page: first }) => {
  const { user_id: _, ...waiting } = workout({ note: 'z tělocvičny bez signálu' })
  const sending = [] // new workouts on their way: arrive() lets one through
  const server = await playServer(context, {
    before: (request) => request.method() === 'POST' && request.url().includes('/workouts') && new Promise((arrive) => sending.push(() => arrive())),
  })
  await context.addInitScript(
    ({ me, mySession, item }) => {
      if (localStorage.getItem('seeded')) return
      localStorage.setItem('sb-example-auth-token', JSON.stringify(mySession))
      localStorage.setItem('user', JSON.stringify({ userId: me.id, email: me.email }))
      localStorage.setItem(`fitness.pendingWorkouts.${me.id}`, JSON.stringify([item]))
      localStorage.setItem('seeded', 'yes')
    },
    { me: ME, mySession: session(ME), item: waiting },
  )

  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.goto('/')
  await showList(second)
  await expect(card(second, waiting.note)).toBeVisible()
  await second.waitForTimeout(700) // time to send it as well

  sending[0]()
  await showList(first)
  await expect(first.getByText('Čeká na připojení')).toBeHidden()
  expect(server.rows.workouts).toHaveLength(1)
  await first.getByRole('button', { name: /^Smazat trénink/ }).click()
  await first.getByRole('button', { name: 'Smazat', exact: true }).click()
  await expect(card(first, waiting.note)).toBeHidden()
  expect(server.rows.workouts).toHaveLength(0)

  for (const arrive of sending) arrive()
  await second.waitForTimeout(700)
  expect(server.rows.workouts).toHaveLength(0)
  await second.reload()
  await showList(second)
  await expect(second.getByText('Zatím žádné tréninky.')).toBeVisible()
})
