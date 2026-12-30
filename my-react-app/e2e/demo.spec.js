import { check, expect, SQUAT, test } from './app.js'

test('the sign-in page leads to the filled app, and back', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Vyzkoušet s ukázkovými daty' }).click()
  await expect(page).toHaveURL(/\/\?demo$/)
  await expect(page.getByRole('note')).toContainText('vymyšlenými daty')
  await page.getByRole('note').getByRole('link', { name: 'Přihlásit se' }).click()
  await expect(page.getByLabel('Heslo')).toBeVisible()
})

test('leaves what the browser keeps for a real account alone', async ({ page }) => {
  await page.goto('/')
  // The sign-in page saves the default settings once it is drawn; the demo mustn't add anything after that.
  await page.waitForFunction(() => localStorage.getItem('preferences'))
  const before = await page.evaluate(() => {
    localStorage.setItem('fitness.pendingWorkouts.me', '[{"id":"waiting"}]')
    return JSON.stringify({ ...localStorage })
  })
  await page.goto('/?demo')
  await page.getByRole('button', { name: 'Nový trénink' }).click()
  await page.getByLabel('Poznámka').fill('jen zkouška')
  await page.getByRole('button', { name: 'Zavřít' }).click()
  await page.reload()
  await expect(page.getByRole('note')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).toBe(before)
})

// Everything that is asked for in advance is used, and nothing a page doesn't need is downloaded.
for (const [address, needed, notNeeded] of [
  ['/?lang=cs', ['account'], ['publicDemo', 'english']],
  ['/?lang=en', ['account', 'english'], ['publicDemo']],
  ['/?demo&lang=cs', ['publicDemo'], ['account', 'english']],
  ['/?demo&lang=en', ['publicDemo', 'english'], ['account']],
]) {
  test(`what ${address} downloads`, async ({ page }) => {
    const files = []
    page.on('request', (request) => files.push(new URL(request.url()).pathname))
    await page.goto(address)
    await expect(page.locator('.auth-card, .workout-card, .today-card').first()).toBeVisible()
    const account = await page.evaluate(() => /"account":"([^"]+)"/.exec(document.head.innerHTML)[1])
    const count = (name) => files.filter((file) => (name === 'account' ? file === account : file.includes(name))).length
    expect(needed.map((name) => [name, count(name)])).toEqual(needed.map((name) => [name, 1]))
    expect(notNeeded.map((name) => [name, count(name)])).toEqual(notNeeded.map((name) => [name, 0]))
  })
}

test('a record from the form to the history of the exercise', async ({ app }) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = app.getByRole('dialog', { name: 'Nový trénink' })
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByLabel('Opakování', { exact: true }).fill('5')
  await form.getByRole('spinbutton', { name: /^Váha/ }).fill('200')
  await expect(form.getByText('nově 200 kg')).toBeVisible()
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByRole('button', { name: 'Uložit trénink' }).click()
  await expect(form).toBeHidden()
  const summary = app.getByRole('dialog', { name: 'Trénink uložený' })
  await expect(summary.getByRole('button', { name: 'Hotovo' })).toBeFocused()
  await expect(summary).toContainText('lepší než minule')
  await expect(summary).toContainText('Rekord, dosud 130 kg')
  await expect(summary).toContainText('Splněný cíl: 140 kg')
  await check(app)
  await app.keyboard.press('Enter')
  await expect(summary).toBeHidden()

  await app.getByRole('button', { name: SQUAT }).first().click()
  const history = app.getByRole('dialog', { name: SQUAT })
  await expect(history.getByRole('row').nth(1)).toContainText('200 kg')
  await expect(history.getByRole('listitem').first()).toContainText('Rekord')
})
