// src/lib/assisted.js
// Exercises with help, as on an assisted pull-up machine. The help is a weight below zero (Strong writes it so too), and
// less help is then more by itself, in every comparison. What counts lifted kilograms leaves it out, as it does no weight.
// Pure functions, tested with Vitest.
import { formatWeight } from "./preferences.js"
import { t } from "./i18n.js"

export const isAssisted = (ex) => Number(ex?.weight) < 0

// The help or the weight as it is typed (never below zero) to what is stored, and never -0.
export const signed = (kg, assisted) => (assisted ? 0 - Math.abs(kg) || 0 : kg)

// "80 kg", "dopomoc 20 kg", or "" for no weight.
export function weightText(kg, units) {
  const n = Number(kg)
  if (n > 0) return formatWeight(n, units)
  return n < 0 ? t("dopomoc {weight}", { weight: formatWeight(-n, units) }) : ""
}

// By its name. Only to start with: the form has a box for it.
export const isHelped = (name) => /\bassist|dopomoc/i.test(String(name ?? ""))

// Exercises with one's own weight, where a machine or a band can help.
const OWN_WEIGHT = /\bpull[- ]?ups?\b|\bchin[- ]?ups?\b|\bdips?\b|\bpush[- ]?ups?\b|\bmuscle[- ]?ups?\b|\bpistol|\bnordic|shyb|\bklik/i
export const canBeHelped = (name) => isHelped(name) || OWN_WEIGHT.test(String(name ?? ""))
