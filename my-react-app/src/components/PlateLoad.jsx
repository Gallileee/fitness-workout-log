// src/components/PlateLoad.jsx
// Shows which plates to load for the weight in the form, as text (read by screen readers)
// and as a small drawing of one sleeve. Works for a barbell, a plate-loaded machine
// (leg press: no bar to count) and a landmine (T-bar row: all plates on one end).
import { useId } from "react"
import { barWeight, groupPlates, loadBar } from "../lib/plates"
import { msg, t } from "../lib/i18n.js"

const formatNumber = (value) => value.toLocaleString("cs-CZ", { maximumFractionDigits: 2 })

const LOADING_LABELS = {
  barbell: msg("Osa"),
  machine: msg("Stroj (bez osy)"),
  landmine: msg("Jeden konec"),
  none: msg("Nezobrazovat"),
}

const NBSP = "\u00a0"

// "3 × 25 + 15 kg": repeated plates counted, with non-breaking spaces so a group and the
// unit don't wrap apart on a phone.
function plateText(perSide, unit) {
  const groups = groupPlates(perSide).map(({ plate, count }) =>
    count > 1 ? `${count}${NBSP}×${NBSP}${formatNumber(plate)}` : formatNumber(plate),
  )
  return `${groups.join(" + ")}${NBSP}${unit}`
}

// What the plates don't include: the bar's weight is part of the total, a machine's sled and
// a landmine's bar aren't counted.
const NOT_COUNTED = { machine: msg("váha stroje se nepočítá"), landmine: msg("osa se nepočítá") }

// The sentence for a load result, e.g. "Na každou stranu: 2 × 25 + 15 kg (osa 20 kg)."
// Weights in the sentence keep their number and unit on one line ("osa 20 kg").
function describeLoad(result, { loading, barTotal, unit }) {
  const amount = (value) => `${formatNumber(value)}${NBSP}${unit}`
  if (result.status === "belowBar") return `Lehčí než prázdná osa (${amount(barTotal)}).`
  if (result.perSide.length === 0 && result.status === "exact") return `Jen prázdná osa (${amount(barTotal)}).`

  const where = loading === "landmine" ? t("Na jeden konec") : t("Na každou stranu")
  const plates = result.perSide.length > 0 ? plateText(result.perSide, unit) : t("nic")
  const what = loading === "barbell" ? `osa${NBSP}${amount(barTotal)}` : NOT_COUNTED[loading]
  let text = `${where}: ${plates} (${what})`
  if (result.status === "under") {
    text += ` – přesně to nejde, naloženo ${amount(result.loaded)}, o ${amount(result.missing)} méně.`
  } else {
    text += "."
  }
  return text
}

// weight: number typed in the form, in the display unit. bar: "standard" | "light" | "technique".
// plates: available plate weights in the display unit.
// loading: "barbell" | "machine" | "landmine" | "none" (src/lib/plates.js).
// onLoadingChange: when given, a select lets the user change the loading for this exercise.
function PlateLoad({ weight, units = "metric", bar = "standard", plates = [], loading = "barbell", onLoadingChange }) {
  const id = useId()
  const unit = units === "imperial" ? "lb" : "kg"
  const target = Number(weight)
  const hasWeight = weight !== "" && Number.isFinite(target) && target > 0

  const picker = onLoadingChange && (
    <label className="plate-loading-picker" htmlFor={`${id}-loading`}>
      <span className="visually-hidden">{t("Naložení kotoučů")}</span>
      <select id={`${id}-loading`} className="input input-select" value={loading} onChange={(e) => onLoadingChange(e.target.value)}>
        {Object.entries(LOADING_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )

  if (loading === "none" || !hasWeight) {
    if (!picker) return null
    return (
      <div className="plate-load plate-load-off">
        <p className="plate-load-text">
          <span className="last-time-label">{t("Kotouče:")}</span> {loading === "none" ? t("nezobrazují se.") : t("zadej váhu.")}
        </p>
        {picker}
      </div>
    )
  }

  const barTotal = loading === "barbell" ? barWeight(bar, units) : 0
  const result = loadBar(target, { bar: barTotal, plates, sides: loading === "landmine" ? 1 : 2 })
  const text = describeLoad(result, { loading, barTotal, unit })

  const heaviest = Math.max(...plates, ...result.perSide, 1)
  return (
    <div className={`plate-load plate-load-${result.status}`} aria-live="polite">
      {result.perSide.length > 0 && (
        <div className="plate-sleeve" aria-hidden="true">
          <span className="plate-collar" />
          {result.perSide.map((plate, index) => (
            // Plate height follows its weight, with a floor so small change plates stay visible.
            <span
              key={index}
              className="plate"
              style={{ height: `${Math.max(30, Math.round((Math.sqrt(plate / heaviest)) * 100))}%` }}
              title={`${formatNumber(plate)} ${unit}`}
            >
              {formatNumber(plate)}
            </span>
          ))}
          <span className="plate-sleeve-end" />
        </div>
      )}
      <p className="plate-load-text">
        <span className="last-time-label">{t("Kotouče:")}</span> {text}
      </p>
      {picker}
    </div>
  )
}

export default PlateLoad
