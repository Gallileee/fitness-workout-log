import { check, dialog, expect, show, test } from './app.js'

test('a note written in the history is at the exercise in the form', async ({ app }) => {
  await show(app, 'list')
  await app.getByRole('button', { name: 'Seated Cable Row' }).first().click()
  const history = dialog(app, 'Seated Cable Row')
  await history.getByLabel('Poznámka ke cviku').fill('sedák na 4\núzký úchop')
  await history.getByLabel('Pauza u tohoto cviku').selectOption('2:00')
  await check(app)
  await history.getByRole('button', { name: 'Zavřít historii' }).click()

  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill('Seated Cable Row')
  await expect(form.getByText('sedák na 4')).toBeVisible()
  await check(app)
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await expect(form.getByRole('timer')).toHaveText(/^(2:00|1:5\d)$/)
})
