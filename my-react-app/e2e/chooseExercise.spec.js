import { check, dialog, expect, test } from './app.js'

test('own exercises first, and another name of a known one is noticed', async ({ app }, info) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Typ tréninku').selectOption('legs')
  const exercise = form.getByLabel('Cvik', { exact: true })
  await expect(exercise.locator('optgroup').first()).toHaveAttribute('label', 'Tvoje cviky')
  await expect(exercise.locator('optgroup').first().locator('option').first()).toHaveText('Squat (Barbell Back)')
  await form.getByLabel('Vlastní název cviku').check()
  await exercise.fill('Barbell Bench Press')
  await expect(form.getByText('Nemyslíš Bench Press (Barbell)?')).toBeVisible()
  await check(app)
  await exercise.scrollIntoViewIfNeeded()
  if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}/choose-${info.project.name}.png` })
  await form.getByText('Nemyslíš').locator('..').getByRole('button').click()
  await expect(form.getByText(/^Minule/)).toBeVisible()
  await check(app)
})
