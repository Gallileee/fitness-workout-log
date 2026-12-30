import { check, dialog, expect, show, test } from './app.js'

test('a superset rests after both exercises and is in the history', async ({ app }, info) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Typ tréninku').selectOption('push')
  for (const name of ['Cable Fly', 'Face Pull']) {
    if (!(await form.getByLabel('Vlastní název cviku').isChecked())) await form.getByLabel('Vlastní název cviku').check()
    await form.getByLabel('Cvik', { exact: true }).fill(name)
    await form.getByRole('button', { name: 'Přidat cvik' }).click()
  }
  await form.getByRole('button', { name: 'Zastavit pauzu' }).click()
  await form.getByRole('button', { name: 'Spojit do supersetu: Cable Fly a Face Pull' }).click()
  await form.getByRole('button', { name: 'Série 1 hotová, Cable Fly' }).click()
  await expect(form.getByText('na řadě')).toBeVisible()
  await expect(form.getByRole('timer')).toBeHidden()
  await expect(form.getByRole('button', { name: 'Série 1 hotová, Face Pull' })).toBeInViewport({ ratio: 1 })
  await check(app)
  if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}/ss-form-${info.project.name}.png` })
  await form.getByRole('button', { name: 'Série 1 hotová, Face Pull' }).click()
  await expect(form.getByRole('timer')).toBeVisible()

  await form.getByRole('button', { name: 'Uložit trénink' }).click()
  await app.getByRole('dialog').getByRole('button', { name: /Zavřít|Hotovo/ }).first().click()
  await show(app, 'list')
  const card = app.locator('.workout-card').first()
  await expect(card.getByText('A1')).toBeVisible()
  await expect(card.getByText('A2')).toBeVisible()
  await check(app)
  if (process.env.SHOTS) await app.screenshot({ path: `${process.env.SHOTS}/ss-list-${info.project.name}.png` })
})

test('the label stays next to the first line of a name, however long', async ({ app }, info) => {
  await show(app, 'list')
  const card = app.locator('.workout-card').filter({ has: app.locator('.superset-tag') }).first()
  const names = card.locator('.exercise-name', { has: app.locator('.superset-tag') })
  const besides = () =>
    names.evaluateAll((all) =>
      all.map((name) => {
        const label = name.querySelector('.superset-tag').lastChild // the text, without what only a screen reader gets
        const range = document.createRange()
        range.selectNode(label)
        const tag = range.getBoundingClientRect()
        range.selectNodeContents(name.querySelector('.exercise-link'))
        const first = range.getClientRects()[0]
        return first.left >= tag.right && Math.abs(first.top + first.height / 2 - (tag.top + tag.height / 2)) < 6
      }),
    )
  await expect(names).toHaveCount(2)
  if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/label-${info.project.name}.png` })
  expect(await besides()).toEqual([true, true])
  await names.last().locator('.exercise-link').evaluate((link) => (link.textContent = 'Single-arm overhead triceps extension (Cable, rope attachment)'))
  expect(await besides()).toEqual([true, true])
  await check(app)
  if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/label-long-${info.project.name}.png` })
})
