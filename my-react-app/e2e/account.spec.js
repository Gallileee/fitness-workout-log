// The app with an account in a real browser. The server is played by account.js.
import { card, expect, log, ME, OTHER, playServer, showList, signIn, signOut, test, workout } from './account.js'

test('a wrong password says so, the right one opens the log, and signing out leaves nothing of it in the browser', async ({ page, context }) => {
  await playServer(context, { rows: { workouts: [workout({ note: 'moje tajná poznámka' }), workout({ user_id: OTHER.id, note: 'cizí trénink' })] } })
  await page.goto('/')
  await signIn(page, { ...ME, password: 'jiné' })
  await expect(page.getByRole('alert')).toContainText('Invalid login credentials')
  await signIn(page)
  await showList(page)
  await expect(card(page, 'moje tajná poznámka')).toBeVisible()
  await expect(card(page, 'cizí trénink')).toBeHidden()
  await page.reload()
  await showList(page)
  await expect(card(page, 'moje tajná poznámka')).toBeVisible()

  await signOut(page)
  const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }))
  for (const secret of ['tajná', ME.email, `token-${ME.id}`]) expect(kept).not.toContain(secret)
  await page.reload()
  await expect(page.getByLabel('Heslo')).toBeVisible()
})

test('a workout logged with no signal waits, survives a reload, and is sent once', async ({ page, context }) => {
  let signal = true
  const writes = []
  const server = await playServer(context, {
    before: (request) => {
      if (!signal) return 'lost'
      if (request.method() === 'POST' && request.url().includes('/workouts')) writes.push(request.url())
    },
  })
  await page.goto('/')
  await signIn(page)
  await showList(page)
  await expect(page.getByText('Zatím žádné tréninky. Přidej první!')).toBeVisible()

  signal = false
  await log(page, 've sklepě')
  await showList(page)
  await expect(card(page, 've sklepě')).toContainText('Čeká na připojení')
  await page.reload()
  await showList(page)
  await expect(card(page, 've sklepě')).toContainText('Čeká na připojení')
  expect(server.rows.workouts).toEqual([])

  signal = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(card(page, 've sklepě').getByText('Čeká na připojení')).toBeHidden()
  await expect(card(page, 've sklepě')).toBeVisible()
  expect(server.rows.workouts.map((w) => w.note)).toEqual(['ve sklepě'])
  expect(writes).toHaveLength(1)
})

test('changed on two devices: the app asks, and keeps what is chosen', async ({ page, context }) => {
  const mine = workout({ note: 'původní' })
  let signal = true
  const server = await playServer(context, { rows: { workouts: [mine] }, before: () => (signal ? undefined : 'lost') })
  await page.goto('/')
  await signIn(page)
  await showList(page)

  signal = false
  await card(page, 'původní').getByRole('button', { name: /^Upravit trénink/ }).click()
  const form = page.getByRole('dialog', { name: 'Upravit trénink' })
  await form.getByLabel('Poznámka').fill('z telefonu')
  await form.getByRole('button', { name: 'Uložit změny' }).click()
  await expect(card(page, 'z telefonu')).toContainText('Úprava čeká na připojení')

  server.rows.workouts[0].note = 'z počítače' // meanwhile, somewhere else
  signal = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const conflict = page.getByRole('group', { name: 'Dvě verze tréninku' })
  await expect(conflict).toContainText('z počítače')
  expect(server.rows.workouts[0].note).toBe('z počítače')
  await conflict.getByRole('button', { name: 'Nechat tuhle' }).click()
  await expect(conflict).toBeHidden()
  await expect.poll(() => server.rows.workouts[0].note).toBe('z telefonu')
  await expect(card(page, 'z telefonu')).toBeVisible()
})

test('two people on one phone never see or send each other\'s workouts', async ({ page, context }) => {
  let signal = true
  const server = await playServer(context, { rows: { workouts: [workout({ note: 'můj starý' }), workout({ user_id: OTHER.id, note: 'jeho starý' })] }, before: () => (signal ? undefined : 'lost') })
  await page.goto('/')
  await signIn(page)
  await showList(page)
  await expect(card(page, 'můj starý')).toBeVisible()
  signal = false
  await log(page, 'můj čekající')
  await showList(page)
  await expect(card(page, 'můj čekající')).toBeVisible()
  signal = true
  // Signed out before anything was sent.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key === 'user' || key.startsWith('sb-')) localStorage.removeItem(key)
  })
  await page.reload()
  await signIn(page, OTHER)
  await showList(page)
  await expect(card(page, 'jeho starý')).toBeVisible()
  await expect(page.getByText(/^můj/)).toHaveCount(0)
  await page.waitForTimeout(300)
  expect(server.rows.workouts.map((w) => w.note).sort()).toEqual(['jeho starý', 'můj starý'])

  await signOut(page)
  await signIn(page)
  await showList(page)
  await expect(card(page, 'můj čekající')).toBeVisible()
  await expect.poll(() => server.rows.workouts.find((w) => w.note === 'můj čekající')?.user_id).toBe(ME.id)
})

test('what someone types stays text everywhere', async ({ page, context }) => {
  const evil = '<img src=x onerror="window.gotIn=1"><b>x</b>'
  await playServer(context, { rows: { workouts: [workout({ note: evil, exercises: [{ id: 1, name: evil, sets: 3, reps: 5, weight: 100 }] })] } })
  await page.goto('/')
  await signIn(page)
  await showList(page)
  await expect(card(page, evil)).toHaveCount(1)
  await page.getByRole('button', { name: evil }).first().click()
  await expect(page.getByRole('dialog').getByRole('heading', { level: 2 })).toHaveText(evil)
  expect(await page.evaluate(() => [window.gotIn, document.querySelectorAll('main b, dialog b, main img').length])).toEqual([undefined, 0])
})

test.describe('the installed app', () => {
  test.use({ serviceWorkers: 'allow' })
  test.skip(({ browserName }) => browserName !== 'chromium', "Playwright's WebKit has no service workers that outlive a page")

  test('opens with no connection at all, shows the log, and sends later what was logged', async ({ page, context }) => {
    const server = await playServer(context, { rows: { workouts: [workout({ note: 'z minula' })] } })
    await page.goto('/')
    await signIn(page)
    await showList(page)
    await expect(card(page, 'z minula')).toBeVisible()
    await page.evaluate(() => navigator.serviceWorker.ready)
    await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)

    server.before = () => 'lost'
    await context.setOffline(true)
    await page.reload()
    await showList(page)
    await expect(card(page, 'z minula')).toBeVisible()
    await expect(page.getByText('Nejde se připojit.').first()).toBeVisible()
    await log(page, 'bez signálu')
    await showList(page)
    await expect(card(page, 'bez signálu')).toContainText('Čeká na připojení')

    server.before = () => {}
    await context.setOffline(false)
    await expect(card(page, 'bez signálu').getByText('Čeká na připojení')).toBeHidden()
    await expect.poll(() => server.rows.workouts.map((w) => w.note).sort()).toEqual(['bez signálu', 'z minula'])
  })
})
