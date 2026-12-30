import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { render } from "@testing-library/react"

let i18n
const open = (address) => window.history.replaceState(null, "", address)
const browser = (...languages) => vi.spyOn(navigator, "languages", "get").mockReturnValue(languages)
const start = async (storage = localStorage) => {
  await i18n.startLanguage(storage)
  return i18n.getLanguage()
}

beforeEach(async () => {
  vi.resetModules()
  i18n = await import("./i18n")
})
afterEach(() => {
  open("/")
  document.documentElement.lang = "cs"
})

describe("the language to start with", () => {
  test("is the browser's, Czech also for Slovak, and is remembered", async () => {
    browser("sk-SK", "en")
    expect(await start()).toBe("cs")
    expect(localStorage.getItem("fitness.language")).toBe("cs")
  })

  test("is English for everybody else", async () => {
    browser("de-DE", "cs")
    expect(await start()).toBe("en")
    expect(document.documentElement.lang).toBe("en")
  })

  test("stays Czech for whoever was signed in before there was a choice", async () => {
    browser("en-US")
    localStorage.setItem("user", '{"userId":"me"}')
    expect(await start()).toBe("cs")
  })

  test("is the last choice, and the address wins over it", async () => {
    browser("cs")
    localStorage.setItem("fitness.language", "en")
    expect(await start()).toBe("en")
    vi.resetModules()
    i18n = await import("./i18n")
    open("/?lang=cs")
    expect(await start()).toBe("cs")
  })

  test("ignores nonsense and works without a storage", async () => {
    browser("cs")
    open("/?lang=xx")
    localStorage.setItem("fitness.language", "klingon")
    expect(await start()).toBe("cs")
    vi.resetModules()
    i18n = await import("./i18n")
    const blocked = { getItem: () => { throw new Error("blocked") }, setItem: () => { throw new Error("blocked") } }
    expect(await start(blocked)).toBe("cs")
  })
})

test("a choice is remembered, and written in the address only where it would be lost", async () => {
  browser("cs")
  await start()
  await i18n.changeLanguage("en", localStorage)
  expect(localStorage.getItem("fitness.language")).toBe("en")
  expect(window.location.search).toBe("")
  open("/?demo#x")
  await i18n.changeLanguage("cs", localStorage)
  expect(window.location.search + window.location.hash).toBe("?demo&lang=cs#x")
  open("/?demo=1")
  await i18n.changeLanguage("en", localStorage)
  expect(window.location.search).toBe("?demo=1&lang=en")
})

test("a link keeps the language when the browser would ask for the other one", async () => {
  browser("cs")
  await start()
  expect(i18n.inThisLanguage("?demo")).toBe("?demo")
  await i18n.changeLanguage("en", localStorage)
  expect(i18n.inThisLanguage("?demo")).toBe("?demo&lang=en")
  expect(i18n.inThisLanguage("/")).toBe("/?lang=en")
})

test("texts, values and numbers in both languages", async () => {
  const sets = (n) => i18n.plural(n, "{n} trénink", "{n} tréninky", "{n} tréninků")
  expect([0, 1, 2, 4, 5, 22, 1.5].map(sets)).toEqual(["0 tréninků", "1 trénink", "2 tréninky", "4 tréninky", "5 tréninků", "22 tréninků", "1.5 tréninky"])
  expect(i18n.t("Smazat šablonu {name}?", { name: "$& {name}" })).toBe("Smazat šablonu $& {name}?")
  await i18n.changeLanguage("en", localStorage)
  expect([0, 1, 2, 1.5].map(sets)).toEqual(["0 workouts", "1 workout", "2 workouts", "1.5 workouts"])
  expect(i18n.t("Smazat šablonu {name}?", { name: "Push" })).toBe("Delete the template Push?")
  // Not a text of the app, even when it is called like something every object has.
  for (const typed of ["Můj cvik", "constructor", "toString"]) expect(i18n.t(typed)).toBe(typed)
  const { container } = render(<p>{i18n.rich("Klepni na {a}.", { a: <b>x</b> })}</p>)
  expect(container.innerHTML).toBe("<p>Klepni na <b>x</b>.</p>")
})
