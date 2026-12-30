// What the tests share: the demo opened, and its pages, which the phone and the desktop reach differently.
import { test as base, expect } from '@playwright/test'

export { expect }
export const SQUAT = 'Squat (Barbell Back)'

export const test = base.extend({
  // The demo, loaded. Afterwards: no errors in the console and nothing asked of another address.
  app: async ({ page, baseURL }, use) => {
    const problems = []
    page.on('pageerror', (error) => problems.push(String(error)))
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
    page.on('request', (request) => {
      const { protocol, origin } = new URL(request.url())
      if (protocol.startsWith('http') && origin !== baseURL) problems.push(`request to ${request.url()}`)
    })
    await page.goto('/?demo')
    await expect(page.getByRole('note')).toBeVisible()
    await use(page)
    expect(problems).toEqual([])
  },
})

const isPhone = (page) => page.viewportSize().width < 700

// name: "overview", "list", "progress", "records", "plan" or "settings".
export async function show(page, name) {
  const nav = page.getByRole('navigation', { name: 'Hlavní navigace' })
  if (!isPhone(page)) {
    await nav.getByRole('button', { name: name === 'settings' ? 'Nastavení' : 'Přehled' }).click()
    const tab = { records: 'Osobní rekordy', progress: 'Partie', plan: 'Týdenní plán' }[name]
    if (tab) await page.getByRole('tab', { name: tab }).click()
    return
  }
  const button = { overview: 'Přehled', plan: 'Plán', settings: 'Nastavení' }[name] ?? 'Tréninky'
  await nav.getByRole('button', { name: button, exact: true }).click()
  if (button === 'Tréninky') await page.getByRole('radio', { name: name === 'list' ? 'Seznam' : 'Pokrok' }).check()
}

export const PAGES = ['overview', 'list', 'progress', 'records', 'plan', 'settings']
export const dialog = (page, name) => page.getByRole('dialog', { name })
