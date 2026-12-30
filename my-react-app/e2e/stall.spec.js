import { dialog, expect, show, test } from './app.js'

test('a stuck lift: marked in the records, explained in its history, and the form offers the same lighter workout', async ({ app }) => {
  await show(app, 'records')
  await expect(app.getByRole('rowheader', { name: /Overhead Press/ })).toContainText('Stojí')
  await app.getByRole('table').getByRole('button', { name: /Overhead Press/ }).click()
  const history = dialog(app, 'Overhead Press (Barbell)')
  const advice = /lehčí trénink, (.+?), a pak/.exec(await history.getByText('bez zlepšení').textContent())[1]
  await app.keyboard.press('Escape')

  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill('Overhead Press (Barbell)')
  await expect(form.getByText('jednou zlehka')).toBeVisible()
  await expect(form.getByText('Návrh:').locator('..')).toContainText(advice)
})
