import { check, dialog, expect, show, test } from './app.js'

const BENCH = 'Bench Press (Barbell)'

test('a goal: Escape closes only its form, and the chart draws a line for it', async ({ app }) => {
  await show(app, 'list')
  await app.getByRole('button', { name: BENCH }).first().click()
  const history = dialog(app, BENCH)
  await expect(history.getByText('na to už máš')).toBeVisible()
  const button = history.getByRole('button', { name: 'Změnit cíl' })
  await button.click()
  await expect(history.getByRole('spinbutton', { name: 'Váha (kg)' })).toBeFocused()
  await check(app)
  await app.keyboard.press('Escape')
  await expect(history).toBeVisible()
  await expect(button).toBeFocused()

  await button.click()
  await history.getByRole('spinbutton', { name: 'Váha (kg)' }).fill('120')
  await history.getByRole('button', { name: 'Uložit cíl' }).click()
  await expect(history.getByRole('heading', { name: 'Cíl: 120 kg na 1 opakování' })).toBeVisible()
  await expect(history.getByText('Při současném tempu')).toBeVisible()
  await expect(history.locator('.is-goal')).toContainText('120')
  await check(app)
})
