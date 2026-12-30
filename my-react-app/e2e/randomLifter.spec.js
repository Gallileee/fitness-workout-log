// A lifter who does things in any order, in two tabs, with a bad signal: at the end the account has exactly the
// workouts it should. The order comes from the seed, so a failure can be repeated: 
// RANDOM_SEED=7 RANDOM_RUNS=1 npm run e2e -- randomLifter
import { card, expect, ME, playServer, session, showList, test } from './account.js'

const FIRST = Number(process.env.RANDOM_SEED ?? 9)
const SEEDS = Array.from({ length: Number(process.env.RANDOM_RUNS ?? 3) }, (_, i) => FIRST + i)
const ACTIONS = 14

function numbers(seed) {
  let state = seed
  return (n) => {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff
    return (state >> 8) % n
  }
}

for (const seed of SEEDS) {
  test(`random lifter ${seed}`, async ({ context, page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'about the data, not the layout')
    test.setTimeout(90_000)
    const random = numbers(seed)
    let signal = true
    let losing = 0 // this many answers get lost
    const server = await playServer(context, {
      before: (request) => {
        if (!signal) return 'lost'
        if (request.method() !== 'GET' && losing > 0) return losing--, random(2) ? 'lost' : 'unanswered'
        return random(4) === 0 ? new Promise((resolve) => setTimeout(resolve, random(250))) : undefined
      },
    })
    await context.addInitScript(
      ({ me, mySession }) => {
        if (localStorage.getItem('user')) return
        localStorage.setItem('sb-example-auth-token', JSON.stringify(mySession))
        localStorage.setItem('user', JSON.stringify({ userId: me.id, email: me.email }))
      },
      { me: ME, mySession: session(ME) },
    )
    const tabs = [page, await context.newPage()]
    for (const tab of tabs) {
      await tab.goto('/')
      await expect(tab.getByText('Zatím žádné tréninky. Přidej první!')).toBeVisible()
    }

    const setSignal = async (value) => {
      signal = value
      for (const tab of tabs) {
        await tab.evaluate((on) => {
          Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => on })
          window.dispatchEvent(new Event(on ? 'online' : 'offline'))
        }, value)
      }
    }
    const reload = async (tab) => {
      await tab.reload()
      await showList(tab)
      if (!signal) await setSignal(false)
    }
    const save = async (tab, form, button) => {
      await form.getByRole('button', { name: button }).click()
      await expect(form).toBeHidden()
    }

    const should = new Set() // the notes of the workouts the lifter has
    let logged = 0
    const log = async (tab) => {
      const note = `trénink ${++logged}.`
      await tab.getByRole('button', { name: 'Nový trénink' }).click()
      const form = tab.getByRole('dialog', { name: 'Nový trénink' })
      await form.getByLabel('Vlastní název cviku').check()
      await form.getByLabel('Cvik', { exact: true }).fill('Bench')
      await form.getByRole('button', { name: 'Přidat cvik' }).click()
      await form.getByLabel('Poznámka').fill(note)
      await save(tab, form, 'Uložit trénink')
      await tab.getByRole('dialog', { name: 'Trénink uložený' }).getByRole('button', { name: 'Hotovo' }).click()
      should.add(note)
    }
    const change = async (tab, note, what) => {
      const own = card(tab, note)
      const edit = own.getByRole('button', { name: /^Upravit trénink/ })
      if (!(await edit.isVisible())) return // this tab doesn't have it yet
      should.delete(note)
      if (what === 'delete') {
        await own.getByRole('button', { name: /^Smazat trénink/ }).click()
        await own.getByRole('button', { name: /^(Smazat|Zahodit)$/ }).last().click()
        await tab.waitForTimeout(300)
        return
      }
      await edit.click()
      const form = tab.getByRole('dialog', { name: 'Upravit trénink' })
      await form.getByLabel('Poznámka').fill(`${note}!`)
      await save(tab, form, 'Uložit změny')
      should.add(`${note}!`)
    }

    for (let i = 0; i < ACTIONS; i++) {
      const tab = tabs[random(2)]
      const notes = [...should]
      const kind = random(10)
      if (kind < 4 || !notes.length) await log(tab)
      else if (kind < 7) await change(tab, notes[random(notes.length)], kind === 4 ? 'delete' : 'edit')
      else if (kind === 7) await setSignal(!signal)
      else if (kind === 8) await reload(tab)
      else losing = 1 + random(2)
    }

    losing = 0
    await setSignal(true)
    const waiting = () => page.evaluate(() => Object.keys(localStorage).filter((key) => /pending(Workouts|Changes)/.test(key)).length)
    await expect(async () => {
      await setSignal(true) // the same as walking in and out of the cellar
      expect(await waiting()).toBe(0)
    }).toPass({ timeout: 15_000, intervals: [300] })
    await page.waitForTimeout(400)
    expect(server.rows.workouts.map((w) => w.note).sort()).toEqual([...should].sort())
  })
}
