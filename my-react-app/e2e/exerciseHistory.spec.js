// The browser's part of the history's <dialog>, which jsdom doesn't have.
import { dialog, expect, show, SQUAT, test } from './app.js'

test('Escape closes it and the focus goes back to the name', async ({ app }) => {
  await show(app, 'list')
  const name = app.getByRole('button', { name: SQUAT }).first()
  await name.focus()
  await app.keyboard.press('Enter')
  await expect(dialog(app, SQUAT)).toBeVisible()
  await app.keyboard.press('Escape')
  await expect(dialog(app, SQUAT)).toBeHidden()
  await expect(name).toBeFocused()
})

test('over the form, Escape closes only the history, wherever the focus is', async ({ app }) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Poznámka').fill('rozepsané')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Historie' }).click()
  await dialog(app, SQUAT).getByRole('heading', { name: 'Nejlepší série' }).click()
  await app.keyboard.press('Escape')
  await expect(dialog(app, SQUAT)).toBeHidden()
  await expect(form.getByLabel('Poznámka')).toHaveValue('rozepsané')
  await app.keyboard.press('Escape')
  await expect(form).toBeHidden()
})
