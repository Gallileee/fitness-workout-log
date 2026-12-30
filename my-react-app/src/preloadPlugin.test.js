// What index.html asks for before the app runs (preloadPlugin.js).
import { afterEach, beforeEach, expect, test, vi } from "vitest"
import { askForFiles, findChunks } from "../preloadPlugin"

const FILES = { account: "/a.js", demo: "/d.js", english: "/e.js" }
const asked = () => [...document.head.querySelectorAll("link[rel=modulepreload]")].map((link) => link.getAttribute("href"))

beforeEach(() => vi.resetModules())
afterEach(() => {
  document.head.replaceChildren()
  window.history.replaceState(null, "", "/")
})

test("guesses the language and the client as the app decides them", async () => {
  for (const address of ["/", "/?demo", "/?lang=en", "/?lang=cs", "/?demo&lang=en", "/?demo&lang=cs"]) {
    for (const browser of ["cs-CZ", "sk", "en-US", "de"]) {
      for (const stored of [{}, { "fitness.language": "en" }, { "fitness.language": "cs" }, { user: "{}" }, { user: "{}", "fitness.language": "en" }]) {
        localStorage.clear()
        document.head.replaceChildren()
        for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value)
        window.history.replaceState(null, "", address)
        vi.spyOn(navigator, "languages", "get").mockReturnValue([browser])
        vi.spyOn(navigator, "language", "get").mockReturnValue(browser)
        askForFiles(FILES, { document, location, navigator, storage: () => localStorage })

        vi.resetModules()
        const { getLanguage, startLanguage } = await import("./lib/i18n")
        const { browserStorage } = await import("./lib/preferences")
        const { isDemo } = await import("./lib/demoMode")
        await startLanguage(browserStorage())
        const needed = [isDemo() ? "/d.js" : "/a.js", ...(getLanguage() === "en" ? ["/e.js"] : [])]
        expect([address, browser, stored, asked()]).toEqual([address, browser, stored, needed])
      }
    }
  }
})

test("works where site data is blocked", () => {
  const storage = () => { throw new Error("blocked") }
  askForFiles(FILES, { document, location, navigator: { language: "en" }, storage })
  expect(asked()).toEqual(["/a.js", "/e.js"])
})

test("finds the built files, and a renamed module stops the build", () => {
  const chunk = (fileName, facadeModuleId) => ({ type: "chunk", isDynamicEntry: true, fileName, facadeModuleId })
  const bundle = {
    a: chunk("assets/dist-1.js", "C:\\app\\node_modules\\@supabase\\supabase-js\\dist\\index.mjs"),
    b: chunk("assets/publicDemo-1.js", "/app/src/demo/publicDemo.js"),
    c: chunk("assets/english-1.js", "/app/src/lib/english.js"),
    d: { type: "asset", fileName: "assets/index.css" },
  }
  expect(findChunks(bundle)).toEqual({ account: "assets/dist-1.js", demo: "assets/publicDemo-1.js", english: "assets/english-1.js" })
  delete bundle.c
  expect(() => findChunks(bundle)).toThrow("english")
})
