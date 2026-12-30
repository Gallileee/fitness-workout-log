// Settings, goals and notes from one device to another, as a real file.
import { expect, playServer, showList, signIn, test, workout } from './account.js'

const BENCH = 'Bench Press (Barbell)'
const openSettings = (page) => page.getByRole('navigation', { name: 'Hlavní navigace' }).getByRole('button', { name: 'Nastavení' }).click()

test('what is only in one browser comes to another one', async ({ page, browser, contextOptions }, testInfo) => {
  const rows = { workouts: [workout({})] }
  await playServer(page.context(), { rows })
  await page.goto('/')
  await signIn(page)
  await showList(page)
  await page.getByRole('button', { name: BENCH }).first().click()
  await page.getByLabel('Poznámka ke cviku').fill('úzký úchop')
  await page.getByRole('button', { name: 'Nastavit cíl' }).click()
  await page.getByRole('button', { name: 'Uložit cíl' }).click()
  await page.getByRole('button', { name: 'Zavřít historii' }).click()
  await openSettings(page)
  await page.getByRole('radio', { name: 'lb', exact: true }).check()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Stáhnout', exact: true }).click()])
  expect(download.suggestedFilename()).toMatch(/^fitness-settings-\d{4}-\d\d-\d\d\.json$/)
  const file = testInfo.outputPath('settings.json')
  await download.saveAs(file)

  const other = await browser.newContext({ ...contextOptions, serviceWorkers: 'block' })
  await playServer(other, { rows })
  const phone = await other.newPage()
  await phone.goto('/')
  await signIn(phone)
  await openSettings(phone)
  await expect(phone.getByRole('radio', { name: 'kg', exact: true })).toBeChecked()
  const input = phone.locator('input[type=file][accept*=json]')
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(phone.getByRole('alert')).toHaveText('Tohle není soubor s nastavením z téhle aplikace.')
  await input.setInputFiles(file)
  await expect(phone.getByText('Načteno. Cílů: 1, poznámek ke cvikům: 1.')).toBeVisible()
  await expect(phone.getByRole('radio', { name: 'lb', exact: true })).toBeChecked()
  await phone.reload()
  await showList(phone)
  await phone.getByRole('button', { name: BENCH }).first().click()
  await expect(phone.getByLabel('Poznámka ke cviku')).toHaveValue('úzký úchop')
  await expect(phone.getByRole('heading', { name: /^Cíl: .* lb/ })).toBeVisible()
  await other.close()
})
