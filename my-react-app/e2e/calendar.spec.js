import { expect, show, test } from './app.js'

test('the calendar fills its card, moves nothing when a day is chosen, and filters the list by it', async ({ app }) => {
  await show(app, 'progress')
  const calendar = app.locator('.calendar')
  const box = await calendar.boundingBox()
  const grid = await calendar.locator('.calendar-week').last().boundingBox()
  expect(box.x + box.width - (grid.x + grid.width)).toBeLessThan(18)

  await calendar.locator('button.level-4').last().click()
  const line = await calendar.locator('.calendar-line').innerText()
  expect(line).toMatch(/^..\s\d+\.\s\d+\.\s\d{4}: (Push|Pull|Legs), \d+ sér/)
  if (app.viewportSize().width > 700) expect((await calendar.boundingBox()).height).toBe(box.height)
  await calendar.getByRole('button', { name: 'Ukázat v seznamu' }).click()
  await expect(app.locator('.workout-card')).toHaveCount(1)
  await expect(app.locator('.workout-card')).toBeVisible()
  await expect(app.locator('.workout-date')).toHaveText(line.slice(0, line.indexOf(':')).replace(/\s\d{4}$/, ''))
})
