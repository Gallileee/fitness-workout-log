// Reads the source: every text a person sees goes through lib/i18n.js and has a translation with the same
// {values}. A forgotten one would only show up as a Czech sentence in the English app.
import { readdirSync, readFileSync } from "node:fs"
import { parseAst } from "vite"
import { expect, test } from "vitest"
import english from "./lib/english"

const CZECH = /[áčďéěíňóřšťúůýž]/i
const LETTER = /\p{L}/u
const SHOWN = new Set(["aria-label", "title", "placeholder", "label", "hint", "alt"])
// The same in both languages.
const NAMES = new Set(["Fitness tracker", "OK", "+30 s", "Jazyk / Language", "Čeština"])

const files = readdirSync("src", { recursive: true })
  .map((name) => name.replaceAll("\\", "/"))
  .filter((name) => /\.jsx?$/.test(name) && !/\.test\.|^test\/|lib\/english\.js|demoSupabaseClient/.test(name))

const singles = new Set()
const counted = new Set()
const loose = []

for (const file of files) {
  const visit = (node, parent) => {
    if (!node || typeof node.type !== "string" || node.type === "ImportDeclaration") return
    const isText = (value) => typeof value === "string" && !NAMES.has(value.trim())
    if (node.type === "JSXText" && LETTER.test(node.value) && isText(node.value)) loose.push(`${file}: ${node.value.trim()}`)
    if (node.type === "JSXAttribute" && SHOWN.has(node.name.name) && node.value?.type === "Literal" && isText(node.value.value)) {
      loose.push(`${file}: ${node.name.name}="${node.value.value}"`)
    }
    if (node.type === "TemplateElement" && CZECH.test(node.value.cooked)) loose.push(`${file}: \`${node.value.cooked}\``)
    if (node.type === "Literal" && typeof node.value === "string" && parent.type !== "JSXAttribute" && CZECH.test(node.value) && isText(node.value)) {
      loose.push(`${file}: "${node.value}"`)
    }
    if (node.type === "CallExpression") {
      const { callee, arguments: args } = node
      if (callee.type === "MemberExpression" && callee.object.name === "console") return
      if (["t", "msg", "rich"].includes(callee.name) && args[0]?.type === "Literal") {
        singles.add(args[0].value)
        args.slice(1).forEach((arg) => visit(arg, node))
        return
      }
      if (callee.name === "plural" && args[1]?.type === "Literal") {
        counted.add(args[1].value)
        return
      }
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === "type") continue
      if (Array.isArray(value)) value.forEach((child) => visit(child, node))
      else if (value && typeof value === "object") visit(value, node)
    }
  }
  visit(parseAst(readFileSync(`src/${file}`, "utf8"), { lang: "jsx" }), null)
}

const valuesIn = (text) => [...new Set(text.match(/\{\w+\}/g))].sort()

test("no text is written past the translations", () => {
  expect(loose).toEqual([])
})

test("every text has a translation, and nothing else does", () => {
  expect(singles.size).toBeGreaterThan(400)
  const used = [...singles, ...counted]
  expect(used.filter((text) => !Object.hasOwn(english, text))).toEqual([])
  expect(Object.keys(english).filter((text) => !used.includes(text))).toEqual([])
})

test("a translation has the same values, no Czech in it, and two forms exactly where there is a number", () => {
  for (const [czech, found] of Object.entries(english)) {
    expect([czech, Array.isArray(found)]).toEqual([czech, counted.has(czech)])
    for (const text of [found].flat()) {
      expect([czech, valuesIn(text)]).toEqual([czech, valuesIn(czech)])
      expect([text, CZECH.test(text)]).toEqual([text, false])
      // Part of a sentence stays part of it: the same space at its ends.
      expect([czech, /^\s/.test(text), /\s$/.test(text)]).toEqual([czech, /^\s/.test(czech), /\s$/.test(czech)])
    }
  }
})
