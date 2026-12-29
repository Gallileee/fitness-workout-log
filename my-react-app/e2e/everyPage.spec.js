// Every page and dialog: readable by assistive technology, and never wider than the screen.
import AxeBuilder from '@axe-core/playwright'
import { dialog, expect, PAGES, show, SQUAT, test } from './app.js'

async function check(page) {
  // Colours are measured when nothing is fading in.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))))
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect.soft(violations.flatMap((v) => v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${node.any[0]?.message ?? v.help})`))).toEqual([])
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

test('the sign-in page', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByLabel('Heslo')).toBeVisible()
  await check(page)
})

for (const name of PAGES) {
  test(`page: ${name}`, async ({ app }) => {
    await show(app, name)
    await check(app)
  })
}

test('the workout form, and the history over it', async ({ app }) => {
  await app.getByRole('button', { name: 'Nový trénink' }).click()
  const form = dialog(app, 'Nový trénink')
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Přidat cvik' }).click()
  await form.getByRole('button', { name: /^Další rozcvička/ }).click()
  await form.getByRole('button', { name: /^Série 1, / }).click()
  await check(app)
  await form.getByLabel('Vlastní název cviku').check()
  await form.getByLabel('Cvik', { exact: true }).fill(SQUAT)
  await form.getByRole('button', { name: 'Historie' }).click()
  await check(app)
})
