import { dialog, expect, SQUAT, test } from './app.js'

test('turning the phone changes the layout, and what is written in the open form stays', async ({ app }) => {
  await app.setViewportSize({ width: 390, height: 780 })
  await expect(app.locator('.app-shell')).toHaveAttribute('data-layout', 'mobile')
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByRole('button', { name: /^Série 1 hotová/ }).click()
  await form.getByRole('spinbutton', { name: /^Váha/ }).first().fill('77.5') // not a part of the saved draft
  for (const [size, layout] of [[{ width: 844, height: 390 }, 'desktop'], [{ width: 390, height: 780 }, 'mobile']]) {
    await app.setViewportSize(size)
    await expect(app.locator('.app-shell')).toHaveAttribute('data-layout', layout)
    await expect(form.getByRole('spinbutton', { name: /^Váha/ }).first()).toHaveValue('77.5')
    await expect(form.getByRole('button', { name: /^Série 2 hotová/ })).toBeVisible()
    await expect(form.getByRole('timer')).toBeVisible()
  }
})
