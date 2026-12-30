// The app in English: nothing Czech left on any page, and the choice of the language.
import { check, dialog, expect, PAGES, show, SQUAT, test } from './app.js'

// The texts on the page and those only a screen reader or a hover gets. The names of the languages stay Czech.
const czechOn = (page) =>
  page.evaluate(() => {
    const shown = [...document.querySelectorAll('body, body *')].flatMap((el) =>
      el.closest('[lang="cs"]:not(html)') || ['SCRIPT', 'STYLE'].includes(el.tagName)
        ? []
        : [
            ...[...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.data),
            ...['aria-label', 'title', 'placeholder', 'alt'].map((name) => el.getAttribute(name) ?? ''),
          ],
    )
    const czech = /[áčďéěíňóřšťúůýž„]|(^|[^a-z])(série|sady|cvik|trénink|týden|pauza|osa|volno|bez|jen|nebo|zatím|minule|plán)([^a-z]|$)/i
    return [...new Set(shown.filter((text) => czech.test(text) && text !== 'Jazyk / Language'))]
  })

test.describe('in English', () => {
  test.use({ lang: 'en' })

  for (const name of PAGES) {
    test(`page: ${name}`, async ({ app }) => {
      await show(app, name, 'en')
      expect(await czechOn(app)).toEqual([])
      expect(await app.evaluate(() => document.documentElement.lang)).toBe('en')
      await check(app)
    })
  }

  test('the workout form, and the history over it', async ({ app }) => {
    await app.getByRole('button', { name: 'New workout' }).click()
    const form = dialog(app, 'New workout')
    await form.getByRole('button', { name: 'Save workout' }).click()
    await expect(form.getByRole('alert')).toHaveText('Add at least one exercise.')
    await form.getByLabel('My own exercise name').check()
    await form.getByLabel('Exercise', { exact: true }).fill(SQUAT)
    await form.getByLabel('Reps', { exact: true }).fill('3')
    await form.getByRole('spinbutton', { name: /^Weight/ }).fill('200')
    await expect(form.getByText('now 200 kg')).toBeVisible()
    await form.getByRole('button', { name: 'Add exercise' }).click()
    await form.getByRole('button', { name: /^Another warm-up/ }).click()
    await form.getByRole('button', { name: /^Set 1, / }).click()
    expect(await czechOn(app)).toEqual([])
    await check(app)
    await form.getByLabel('My own exercise name').check()
    await form.getByLabel('Exercise', { exact: true }).fill('Overhead Press (Barbell)')
    await form.getByRole('button', { name: 'History' }).click()
    await expect(dialog(app, 'Overhead Press (Barbell)').getByText('in a row without progress')).toBeVisible()
    expect(await czechOn(app)).toEqual([])
    await check(app)
  })
})

test('switching in the settings keeps the page, the focus and a running rest, and a reload keeps the language', async ({ app }) => {
  await show(app, 'overview')
  await app.getByRole('button', { name: /^(Pauza|Spustit) 1:30/ }).click()
  await show(app, 'settings')
  await app.getByRole('radio', { name: 'English' }).click() // not check(): the radio it clicks is replaced
  await expect(app.getByRole('heading', { name: 'Settings', level: 2 })).toBeVisible()
  await expect(app.getByRole('radio', { name: 'English' })).toBeFocused()
  await expect(app.getByRole('timer', { name: 'Rest left' })).toBeVisible()
  await app.reload()
  await expect(app.getByRole('note')).toContainText('made-up data')
  await show(app, 'settings', 'en')
  await app.getByRole('radio', { name: 'Čeština' }).click()
  await expect(app.getByRole('heading', { name: 'Nastavení', level: 2 })).toBeVisible()
})

test.describe('a browser that asks for English', () => {
  test.use({ locale: 'en-US' })

  test('gets the sign-in page and the demo in English, and Czech with one click', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByLabel('Password')).toBeVisible()
    expect(await czechOn(page)).toEqual([])
    await check(page)
    await page.getByRole('link', { name: 'Try it with sample data' }).click()
    await expect(page.getByRole('note')).toContainText('made-up data')
    await page.getByRole('note').getByRole('link', { name: 'Sign in' }).click()
    await page.getByRole('button', { name: 'Čeština' }).click()
    await expect(page.getByRole('button', { name: 'English' })).toBeFocused()
    await page.getByRole('link', { name: 'Vyzkoušet s ukázkovými daty' }).click()
    await expect(page.getByRole('note')).toContainText('vymyšlenými daty')
    await page.goto('/')
    await expect(page.getByLabel('Heslo')).toBeVisible()
  })
})

test('only those who use English download it', async ({ page }) => {
  const files = []
  page.on('request', (request) => files.push(request.url()))
  await page.goto('/?demo')
  await expect(page.getByRole('note')).toBeVisible()
  expect(files.filter((url) => url.includes('english'))).toEqual([])
})
