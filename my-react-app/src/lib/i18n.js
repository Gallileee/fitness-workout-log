// src/lib/i18n.js
// The interface in Czech or English. The Czech text in the code is the key: t("Uložit") is "Uložit" in Czech
// and looks "Uložit" up in lib/english.js otherwise. That catalog is a chunk of its own, so only those who use
// it download it. src/i18n.test.js checks that every text goes through here and has a translation.
import { Fragment, createElement, useSyncExternalStore } from "react"
import { isDemo } from "./demoMode.js"

export const LANGUAGES = [
  { value: "cs", label: "Čeština" },
  { value: "en", label: "English" },
]
const LANGUAGE_KEY = "fitness.language"
const PARAMETER = "lang"

const isLanguage = (value) => LANGUAGES.some((l) => l.value === value)

let language = "cs"
let catalog = null // null: Czech
const listeners = new Set()

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getLanguage = () => language
export const useLanguage = () => useSyncExternalStore(subscribe, getLanguage)
// For numbers and dates. British: the week starts on Monday and the day comes before the month here too.
export const getLocale = () => (language === "en" ? "en-GB" : "cs-CZ")

const fill = (text, values) => (values ? text.replace(/\{(\w+)\}/g, (whole, name) => (name in values ? String(values[name]) : whole)) : text)

// A text that isn't in the catalog stays as it is: what someone typed, a server's message.
const translated = (text) => {
  const found = catalog && Object.hasOwn(catalog, text) ? catalog[text] : text
  return Array.isArray(found) ? found[1] : found
}

// t("Smazat šablonu {name}?", { name }).
export const t = (text, values) => fill(translated(text), values)

// Marks a text of a constant, which is made before the language is known. It goes through t() when it is shown.
export const msg = (text) => text

// plural(5, "{n} trénink", "{n} tréninky", "{n} tréninků"). The first form is the key, with [one, other] in the
// catalog. A fraction takes the second one in Czech: 1,5 série.
export function plural(n, one, few, many, values) {
  const forms = catalog?.[one]
  const text = forms
    ? forms[n === 1 ? 0 : 1]
    : n === 1 ? one : !Number.isInteger(n) || (n >= 2 && n <= 4) ? few : many
  return fill(text, { n, ...values })
}

// Like t(), with elements for values: rich("Klepni na {share}.", { share: <strong>…</strong> }).
export const rich = (text, values) =>
  translated(text)
    .split(/\{(\w+)\}/)
    .map((part, i) => (i % 2 ? createElement(Fragment, { key: i }, values[part]) : part))

const parameters = () => new URLSearchParams(window.location.search)

function browserLanguage() {
  const wanted = navigator.languages?.length ? navigator.languages : [navigator.language]
  // Someone who reads Slovak reads Czech more easily than English.
  return /^(cs|sk)\b/i.test(wanted[0] ?? "") ? "cs" : "en"
}

async function speak(next) {
  const texts = next === "en" ? (await import("./english.js")).default : null
  language = next
  catalog = texts
  document.documentElement.lang = next
  for (const listener of listeners) listener()
}

const remember = (storage, value) => {
  try {
    storage?.setItem(LANGUAGE_KEY, value)
  } catch {
    // It is asked for again next time.
  }
}

// Before the first render: ?lang=en in the address, the last choice, or the browser's language. Whoever was
// signed in before there was a choice stays with Czech.
let started
export const startLanguage = (storage) => (started ??= findLanguage(storage))

async function findLanguage(storage) {
  let stored = null
  let signedIn = false
  try {
    stored = storage?.getItem(LANGUAGE_KEY)
    signedIn = Boolean(storage?.getItem("user"))
  } catch {
    // Like a first visit.
  }
  const next = [parameters().get(PARAMETER), stored].find(isLanguage) ?? (signedIn ? "cs" : browserLanguage())
  try {
    await speak(next)
    remember(storage, next)
  } catch (err) {
    console.warn("Angličtina se nenačetla:", err) // Czech is in the code
  }
}

// The lifter's choice. Rejects when the texts can't be downloaded; the language then stays.
export async function changeLanguage(next, storage) {
  await speak(next)
  remember(storage, next)
  // The demo forgets its storage on reload, and a language in the address would win over the choice.
  if (isDemo() || parameters().has(PARAMETER)) {
    const query = parameters()
    query.set(PARAMETER, next)
    window.history.replaceState(window.history.state, "", `?${query.toString().replace(/\bdemo=(?=&|$)/, "demo")}${window.location.hash}`)
  }
}

// An address in this app that opens in the language on the screen. Only the difference from what the browser
// asks for is written in it.
export function inThisLanguage(address) {
  if (language === browserLanguage()) return address
  return `${address}${address.includes("?") ? "&" : "?"}${PARAMETER}=${language}`
}
