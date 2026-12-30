import { check, dialog, expect, test } from './app.js'

test("today's workout with one tap", async ({ app }, info) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await check(app)
  if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}/all-${info.project.name}.png` })
  await form.getByRole('button', { name: /^Přidat všech/ }).click()
  await expect(form.getByRole('button', { name: /^Série 1 hotová/ }).first()).toBeFocused()
  await expect(form.getByRole('button', { name: /^Série 1 hotová/ }).first()).toBeInViewport({ ratio: 1 })
  await check(app)
})
