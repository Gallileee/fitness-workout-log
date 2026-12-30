// What the tests share: the demo opened, and its pages, which the phone and the desktop reach differently.
import AxeBuilder from '@axe-core/playwright'
import { test as base, expect } from '@playwright/test'

export { expect }
export const SQUAT = 'Squat (Barbell Back)'

export const test = base.extend({
  // The demo, loaded. Afterwards: no errors in the console and nothing asked of another address.
  lang: ['cs', { option: true }],
  app: async ({ page, baseURL, lang }, use) => {
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
    page.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) problems.push(`request to ${request.url()}`)
    })
    await page.goto(`/?demo&lang=${lang}`)
    await expect(page.getByRole('note')).toBeVisible()
    page.expected = [] // errors a test causes on purpose
    await use(page)
    expect(problems.filter((problem) => !page.expected.some((pattern) => pattern.test(problem)))).toEqual([])
  },
})

const isPhone = (page) => page.viewportSize().width < 700

const WORDS = {
  cs: { nav: 'Hlavní navigace', overview: 'Přehled', workouts: 'Tréninky', plan: 'Plán', settings: 'Nastavení', list: 'Seznam', progress: 'Pokrok', tabs: ['Týdenní plán', 'Partie', 'Osobní rekordy'] },
  en: { nav: 'Main navigation', overview: 'Overview', workouts: 'Workouts', plan: 'Plan', settings: 'Settings', list: 'List', progress: 'Progress', tabs: ['Weekly plan', 'Muscles', 'Personal records'] },
}

// name: "overview", "list", "progress", "records", "plan" or "settings".
export async function show(page, name, lang = 'cs') {
  const words = WORDS[lang]
  const nav = page.getByRole('navigation', { name: words.nav })
  if (!isPhone(page)) {
    await nav.getByRole('button', { name: name === 'settings' ? words.settings : words.overview }).click()
    const tab = words.tabs[['plan', 'progress', 'records'].indexOf(name)]
    if (tab) await page.getByRole('tab', { name: tab }).click()
    return
  }
  const own = ['overview', 'plan', 'settings'].includes(name)
  await nav.getByRole('button', { name: own ? words[name] : words.workouts, exact: true }).click()
  if (!own) await page.getByRole('radio', { name: name === 'list' ? words.list : words.progress }).check()
}

// Readable by assistive technology, and never wider than the screen.
export async function check(page) {
  // Colours are measured when nothing is fading in.
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finished.catch(() => {}))))
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()
  expect.soft(violations.flatMap((v) => v.nodes.map((node) => `${v.id}: ${node.target.join(' ')} (${node.any[0]?.message ?? v.help})`))).toEqual([])
  expect.soft(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

export const PAGES = ['overview', 'list', 'progress', 'records', 'plan', 'settings']
export const dialog = (page, name) => page.getByRole('dialog', { name })
