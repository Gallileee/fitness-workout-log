// src/components/MuscleVolume.jsx
// This week's sets per muscle group against a 10–20 set band, with last week's
// number next to each, so an under-trained muscle is visible before the week ends.
import { useEffect, useRef } from "react"
import { MUSCLES, TARGET_SETS, assignedIn, targetZone, weeklyMuscleSets } from "../lib/muscles"
import { formatWorkoutDate } from "../lib/format"

const ZONE_TEXT = { below: "pod pásmem", within: "v pásmu", above: "nad pásmem" }

const number = (n) => n.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })

// Czech plural for "série" (1 série, 2–4 série, 5 sérií, 1,5 série).
function setsWord(n) {
  if (!Number.isInteger(n)) return "série"
  if (n >= 1 && n <= 4) return "série"
  return "sérií"
}

const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map(({ id, label }) => [id, label]))
const assignedLabel = (muscle) => (muscle === "none" ? "nepočítat" : MUSCLE_LABEL[muscle])
const keyOf = (name) => name.toLowerCase()

// assigned: { "sled push": "quads" } chosen by hand (preferences.exerciseMuscles).
// onAssign(name, muscle): saves a choice; "" removes it. Without it the card is read-only.
function MuscleVolume({ workouts, today = new Date(), assigned = {}, onAssign }) {
  const { thisWeek, lastWeek, unknown } = weeklyMuscleSets(workouts, today, assigned)
  const manual = assignedIn(workouts, today, assigned)
  const anything =
    MUSCLES.some(({ id }) => thisWeek.totals[id] > 0 || lastWeek.totals[id] > 0) || unknown.length > 0 || manual.length > 0

  // After a choice the select it was made in is gone: move the focus to the next
  // unknown name, or to the new assignment's undo button; after an undo, back to
  // the name's select.
  const root = useRef(null)
  const focusAfterRender = useRef(null)
  useEffect(() => {
    const target = focusAfterRender.current
    if (!target) return
    focusAfterRender.current = null
    root.current?.querySelector(`[data-focus="${CSS.escape(target)}"]`)?.focus()
  })

  function assign(name, muscle) {
    const index = unknown.findIndex((u) => u.name === name)
    const next = unknown[index + 1] ?? unknown[index - 1]
    focusAfterRender.current = next ? `select:${keyOf(next.name)}` : `undo:${keyOf(name)}`
    onAssign(name, muscle)
  }

  function undo(name) {
    focusAfterRender.current = `select:${keyOf(name)}`
    onAssign(name, "")
  }

  const range = `${formatWorkoutDate(thisWeek.from)} – ${formatWorkoutDate(thisWeek.to)}`

  if (!anything) {
    return (
      <p className="empty">
        Tento ani minulý týden žádné série. Po prvním tréninku tu uvidíš, kolik sérií dostala každá partie.
      </p>
    )
  }

  // The scale fits the band with room above it, or the biggest number.
  const highest = Math.max(...MUSCLES.map(({ id }) => Math.max(thisWeek.totals[id], lastWeek.totals[id])))
  const scale = Math.max(TARGET_SETS.max * 1.25, highest)
  const pct = (n) => `${Math.min(100, (n / scale) * 100)}%`

  return (
    <div className="muscles" ref={root}>
      <div className="muscles-head">
        <span className="muscles-range">Tento týden · {range}</span>
        <span className="muscles-legend">
          <span className="muscles-legend-band" aria-hidden="true" /> {TARGET_SETS.min}–{TARGET_SETS.max} sérií
        </span>
      </div>

      <ul className="muscles-list" aria-label={`Série na partii, tento týden (${range})`}>
        {MUSCLES.map(({ id, label }) => {
          const sets = thisWeek.totals[id]
          const before = lastWeek.totals[id]
          const zone = targetZone(sets)
          return (
            <li key={id} className={`muscles-row is-${zone}`}>
              <span className="muscles-name">{label}</span>
              <span className="muscles-track" aria-hidden="true">
                <span
                  className="muscles-band"
                  style={{ left: pct(TARGET_SETS.min), width: `calc(${pct(TARGET_SETS.max)} - ${pct(TARGET_SETS.min)})` }}
                />
                <span className="muscles-fill" style={{ width: pct(sets) }} />
                {before > 0 && <span className="muscles-before" style={{ left: pct(before) }} />}
              </span>
              <span className="muscles-value">
                {number(sets)}
                <span className="visually-hidden">
                  {" "}
                  {setsWord(sets)}, {ZONE_TEXT[zone]}, minulý týden {number(before)}
                </span>
              </span>
              <span className="muscles-before-value" aria-hidden="true">
                {before > 0 ? `minule ${number(before)}` : "minule –"}
              </span>
            </li>
          )
        })}
      </ul>

      {unknown.length > 0 && (
        <div className="muscles-extra">
          <p className="muscles-note" id="muscles-unknown">
            Nezapočítáno, neznámá partie{onAssign ? ". Vyber ji a série se začnou počítat:" : ":"}
          </p>
          <ul className="muscles-extra-list" aria-label="Nezapočítáno, neznámá partie">
            {unknown.map((u) => (
              <li key={keyOf(u.name)} className="muscles-extra-row">
                <span className="muscles-extra-name">
                  {u.name} <span className="muscles-extra-sets">({number(u.sets)} {setsWord(u.sets)})</span>
                </span>
                {onAssign && (
                  <select
                    className="input input-select input-compact muscles-extra-control"
                    aria-label={`Partie pro ${u.name}`}
                    data-focus={`select:${keyOf(u.name)}`}
                    value=""
                    onChange={(e) => e.target.value && assign(u.name, e.target.value)}
                  >
                    <option value="">Přiřadit partii…</option>
                    {MUSCLES.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                    <option value="none">Nepočítat (kondice)</option>
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {manual.length > 0 && (
        <div className="muscles-extra">
          <p className="muscles-note">Přiřazeno ručně:</p>
          <ul className="muscles-extra-list" aria-label="Přiřazeno ručně">
            {manual.map(({ name, muscle }) => (
              <li key={keyOf(name)} className="muscles-extra-row">
                <span className="muscles-extra-name">
                  {name}: {assignedLabel(muscle)}
                </span>
                {onAssign && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small muscles-extra-control"
                    aria-label={`Zrušit přiřazení ${name}`}
                    data-focus={`undo:${keyOf(name)}`}
                    onClick={() => undo(name)}
                  >
                    Zrušit
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muscles-note">
        Hlavní sval počítá sérii celou, pomocný napůl (4 série přítahů = 4 záda + 2 biceps). Svislá čárka je minulý
        týden.
      </p>
    </div>
  )
}

export default MuscleVolume
