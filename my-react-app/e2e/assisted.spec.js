import { check, dialog, expect, test } from './app.js'

test('an assisted pull-up: help in the form and in the summary', async ({ app }, info) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Typ tréninku').selectOption('other')
  await form.getByLabel('Cvik', { exact: true }).selectOption('Pull-up (Assisted)')
  await form.getByRole('button', { name: 'Dopomoc (kg): přidat 2,5' }).click()
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByRole('button', { name: /^Série 1, Pull-up/ }).click()
  await check(app)
  if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}/assisted-${info.project.name}.png` })
  await form.getByRole('button', { name: 'Uložit trénink' }).click()
  await expect(app.getByRole('dialog').getByText('3×10 · dopomoc 22,5 kg')).toBeVisible()
  await check(app)
})
