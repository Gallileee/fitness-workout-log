// Two tabs of one browser, with an account.
import { card, expect, ME, playServer, session, showList, test, workout } from './account.js'

const NOTE = 'z tělocvičny bez signálu'

// An account with a new workout waiting in the browser (waits). sending: new workouts on their way, each a function that lets
// it through. deletions(): how many requests to delete one came.
async function withWaiting(context, { locks = true, waits = true } = {}) {
  const { user_id: _, ...waiting } = workout({ note: NOTE })
  const sending = []
  let deletions = 0
  const server = await playServer(context, {
    before: (request) => {
      if (!request.url().includes('/workouts')) return
      if (request.method() === 'DELETE') deletions++
      if (request.method() === 'POST') return new Promise((arrive) => sending.push(() => arrive()))
    },
  })
  await context.addInitScript(
    ({ me, mySession, item, hasLocks }) => {
      if (!hasLocks) Object.defineProperty(Navigator.prototype, 'locks', { configurable: true, value: undefined })
      if (localStorage.getItem('seeded')) return
      localStorage.setItem('sb-example-auth-token', JSON.stringify(mySession))
      localStorage.setItem('user', JSON.stringify({ userId: me.id, email: me.email }))
      if (item) localStorage.setItem(`fitness.pendingWorkouts.${me.id}`, JSON.stringify([item]))
      localStorage.setItem('seeded', 'yes')
    },
    { me: ME, mySession: session(ME), item: waits && waiting, hasLocks: locks },
  )
  return { server, sending, deletions: () => deletions }
}

async function deleteIt(page, server) {
  await showList(page)
  await expect(page.getByText('Čeká na připojení', { exact: true })).toBeHidden()
  expect(server.rows.workouts).toHaveLength(1)
  await page.getByRole('button', { name: /^Smazat trénink/ }).click()
  await page.getByRole('button', { name: 'Smazat', exact: true }).click()
  await expect(card(page, NOTE)).toBeHidden()
  await expect.poll(() => server.rows.workouts.length).toBe(0)
}

async function expectNone(page, server) {
  expect(server.rows.workouts).toHaveLength(0)
  await page.reload()
  await showList(page)
  await expect(page.getByText('Zatím žádné tréninky.')).toBeVisible()
}

test('a workout sent by two tabs at once and then deleted stays deleted', async ({ context, page: first }) => {
  const { server, sending } = await withWaiting(context)
  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.goto('/')
  await showList(second)
  await expect(card(second, NOTE)).toBeVisible()
  await second.waitForTimeout(700) // time to send it as well

  sending[0]()
  await deleteIt(first, server)
  for (const arrive of sending) arrive()
  await second.waitForTimeout(700)
  await expectNone(second, server)
})

test('it stays deleted in a browser where the tabs cannot wait for each other', async ({ context, page: first }) => {
  const { server, sending, deletions } = await withWaiting(context, { locks: false })
  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.goto('/')
  await expect.poll(() => sending.length).toBe(2)

  sending[1]()
  await deleteIt(second, server)
  sending[0]() // the slower one puts it back, and its tab takes it out again
  await expect.poll(deletions).toBe(2)
  await expect.poll(() => server.rows.workouts.length).toBe(0)
  await expectNone(first, server)
})

test('it stays deleted when the first tab took so long that the second went ahead', async ({ context, page: first }) => {
  const { server, sending, deletions } = await withWaiting(context)
  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.clock.install()
  await second.goto('/')
  await showList(second)
  await expect(card(second, NOTE)).toBeVisible()
  await second.waitForTimeout(700)
  expect(sending).toHaveLength(1)
  await second.clock.fastForward(21_000)
  await expect.poll(() => sending.length).toBe(2)

  sending[1]()
  await deleteIt(second, server)
  sending[0]()
  await expect.poll(deletions).toBe(2)
  await expect.poll(() => server.rows.workouts.length).toBe(0)
  await expectNone(first, server)
})

test('a workout brought back by a tab that is closed by now asks, and is not counted until then', async ({ context, page: first }) => {
  const { server, sending } = await withWaiting(context)
  await first.goto('/')
  await expect.poll(() => sending.length).toBe(1)
  const second = await context.newPage()
  await second.goto('/')
  await first.close()
  await expect.poll(() => sending.length).toBe(2)
  const sent = workout({ note: NOTE })
  sending[1]()
  await expect.poll(() => server.rows.workouts.length).toBe(1)
  Object.assign(sent, server.rows.workouts[0])
  await deleteIt(second, server)

  server.rows.workouts.push(sent) // the request of the closed tab gets there
  await second.reload()
  await showList(second)
  const choice = second.getByRole('group', { name: 'Dvě verze tréninku' })
  await expect(choice).toContainText('opožděné odeslání')
  await choice.getByRole('button', { name: 'Přesto smazat' }).click()
  await expect(choice).toBeHidden()
  await expect.poll(() => server.rows.workouts.length).toBe(0)
  await expectNone(second, server)
})

test('a workout saved from the form in two tabs and then deleted stays deleted', async ({ context, page: first }) => {
  const { server, sending, deletions } = await withWaiting(context, { waits: false })
  await first.goto('/')
  await first.getByRole('button', { name: 'Nový trénink' }).click()
  const form = first.getByRole('dialog', { name: 'Nový trénink' })
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill('Bench')
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByLabel('Poznámka').fill(NOTE)
  await form.getByRole('button', { name: 'Uložit trénink' }).click()
  await expect.poll(() => sending.length).toBe(1)

  // It takes long, so the lifter goes on in another tab, where the unsaved workout is offered.
  const second = await context.newPage()
  await second.goto('/')
  await second.getByRole('button', { name: 'Nový trénink' }).click()
  await second.getByRole('dialog', { name: 'Nový trénink' }).getByRole('button', { name: 'Uložit trénink' }).click()
  await expect.poll(() => sending.length).toBe(2)
  sending[1]()
  await second.getByRole('dialog', { name: 'Trénink uložený' }).getByRole('button', { name: 'Hotovo' }).click()
  await deleteIt(second, server)

  sending[0]()
  await expect.poll(deletions).toBe(2)
  await expect.poll(() => server.rows.workouts.length).toBe(0)
  await expectNone(second, server)
})
