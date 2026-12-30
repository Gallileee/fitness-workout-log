// Every page and dialog: readable by assistive technology, and never wider than the screen.
import { check, dialog, expect, PAGES, show, SQUAT, test } from './app.js'

test('the sign-in page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Heslo')).toBeVisible()
  await check(page)
})

for (const name of PAGES) {
  test(`page: ${name}`, async ({ app }) => {
    await show(app, name)
    await check(app)
  })
}

test('the workout form, and the history over it', async ({ app }) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByRole('button', { name: /^Další rozcvička/ }).click()
  await form.getByRole('button', { name: /^Série 1, / }).click()
  await check(app)
  await form.getByRole('button', { name: /^Série 1, / }).click()
  // Four warm-ups and three sets ticked off, then the question about the last one.
  for (let i = 0; i < 12 && !(await form.getByText('Všechny série hotové').isVisible()); i++) await form.getByRole('button', { name: / hotová, / }).click()
  await form.getByRole('radiogroup', { name: /^Kolik opakování ještě zbývalo/ }).getByRole('radio', { name: '2', exact: true }).check()
  await expect(form.getByText('v rezervě 2').first()).toBeVisible()
  await check(app)
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill('Leg Press')
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  const up = form.getByRole('button', { name: 'Posunout výš: Leg Press' })
  await up.click()
  await expect(form.getByRole('button', { name: 'Posunout níž: Leg Press' })).toBeFocused()
  await check(app)
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Historie' }).click()
  await check(app)
})
