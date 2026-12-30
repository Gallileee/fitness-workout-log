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

test('the plan changed with no connection is kept over a reload, and saved when the signal is back', async ({ page, context }) => {
  let signal = true
  const days = ['push', 'off', 'pull', 'off', 'legs', 'off', 'off']
  const server = await playServer(context, { rows: { weekly_plans: [{ user_id: ME.id, days }] }, before: () => (signal ? undefined : 'lost') })
  const monday = page.getByRole('combobox', { name: 'Plán na Pondělí' })
  const showPlan = async () => {
    await page.getByRole('navigation', { name: 'Hlavní navigace' }).waitFor()
    const tab = page.getByRole('button', { name: 'Plán', exact: true })
    if (await tab.isVisible()) await tab.click()
  }
  await page.goto('/')
  await signIn(page)
  await showPlan()
  await expect(monday).toHaveValue('push')
  await expect(monday).toBeEnabled()

  signal = false
  await monday.selectOption('core')
  await expect(page.getByText('Změna plánu je v zařízení')).toBeVisible()
  await page.reload()
  await showPlan()
  await expect(monday).toHaveValue('core')
  await expect(monday).toBeEnabled()
  await page.getByRole('combobox', { name: 'Plán na Neděle' }).selectOption('legs')
  expect(server.rows.weekly_plans[0].days).toEqual(days)

  signal = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => server.rows.weekly_plans[0].days).toEqual(['core', 'off', 'pull', 'off', 'legs', 'off', 'legs'])
  await page.reload()
  await showPlan()
  await expect(monday).toHaveValue('core')
  expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.includes('pendingPlan')))).toEqual([])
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

test('an exercise renamed into another one: every workout, in order, and an interruption is finished by trying again', async ({ page, context }) => {
  const press = (name, n) => workout({ date: `2026-12-${String(n).padStart(2, '0')}`, exercises: [{ id: n, name, sets: 3, reps: 5, weight: 60 + n }] })
  let left = Infinity
  const server = await playServer(context, {
    rows: { workouts: [...[1, 3, 5, 7].map((n) => press('Benchpres', n)), ...[2, 4].map((n) => press('Bench Press (Barbell)', n)), workout({ user_id: OTHER.id, exercises: [{ id: 1, name: 'Benchpres', sets: 1, reps: 1, weight: 1 }] })] },
    before: (request) => {
      if (request.method() === 'PATCH' && left-- <= 0) return 'lost'
    },
  })
  await page.goto('/')
  await signIn(page)
  await showList(page)
  await page.getByRole('button', { name: 'Benchpres' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Přejmenovat cvik' }).click()
  const field = page.getByLabel('Nový název cviku')
  await expect(field).toBeFocused()
  await expect(page.getByRole('button', { name: 'Zrušit', exact: true })).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Přejmenovat cvik' }).click()
  await field.fill('Bench Press (Barbell)')
  await expect(page.getByText('Spojí se s cvikem Bench Press (Barbell) (2 tréninky).')).toBeVisible()

  left = 2
  await page.getByRole('button', { name: 'Spojit cviky' }).click()
  await expect(page.getByRole('alert')).toContainText('Přejmenováno 2 z 4')
  // The third one waits, as any change without an answer; nothing is lost and nothing goes on by itself.
  left = Infinity
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  const names = () => server.rows.workouts.filter((w) => w.user_id === ME.id).map((w) => w.exercises[0].name)
  await expect.poll(() => names().filter((name) => name === 'Benchpres').length).toBe(1)
  await page.getByRole('button', { name: 'Spojit cviky' }).click()
  await expect(page.getByRole('dialog', { name: 'Bench Press (Barbell)' })).toBeVisible()
  await expect(page.getByText('Hotovo, přejmenováno: 1 trénink.')).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/^6 tréninků, první/)).toBeVisible()
  expect(new Set(names())).toEqual(new Set(['Bench Press (Barbell)']))
  expect(server.rows.workouts.map((w) => w.exercises[0].weight).sort((a, b) => a - b)).toEqual([1, 61, 62, 63, 64, 65, 67])
  expect(server.rows.workouts.find((w) => w.user_id === OTHER.id).exercises[0].name).toBe('Benchpres')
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
