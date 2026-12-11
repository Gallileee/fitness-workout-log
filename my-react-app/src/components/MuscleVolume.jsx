// src/components/MuscleVolume.jsx
// This week's sets per muscle group against a 10–20 set band, with last week's
// number next to each, so an under-trained muscle is visible before the week ends.
// Older weeks can be picked, each shown against the week before it.
import { useEffect, useRef, useState } from "react"
import { MUSCLES, TARGET_SETS, assignedIn, firstWeek, targetZone, weeklyMuscleSets } from "../lib/muscles"
import { startOfWeek, toIsoDate } from "../lib/adherence"
import { formatWorkoutDate } from "../lib/format"
import Icon from "./Icon"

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
const weeksBack = (date, weeks) => new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7 * weeks)

// assigned: { "sled push": "quads" } chosen by hand (preferences.exerciseMuscles).
// onAssign(name, muscle): saves a choice; "" removes it. Without it the card is read-only.
function MuscleVolume({ workouts, today = new Date(), assigned = {}, onAssign }) {
  // The picker goes back to the oldest week with a logged set; there is none
  // while the whole log is from this week.
  const oldest = firstWeek(workouts)
  const picker = oldest !== null && oldest < toIsoDate(startOfWeek(today))
  // How many weeks back the card shows: 0 is this week (also once the log has
  // nothing older left to pick).
  const [picked, setPicked] = useState(0)
  const back = picker ? picked : 0
  const shown = weeksBack(today, back)
  const { thisWeek, lastWeek, unknown } = weeklyMuscleSets(workouts, shown, assigned)
  const manual = assignedIn(workouts, shown, assigned)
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

  const isOldest = (weeks) => toIsoDate(startOfWeek(weeksBack(today, weeks))) <= oldest

  // Show `weeks` back. A button that gets disabled would drop the focus to the
  // page, so it goes to the other one.
  function go(weeks) {
    if (weeks === 0) focusAfterRender.current = "week:prev"
    else if (isOldest(weeks)) focusAfterRender.current = "week:next"
    setPicked(weeks)
  }

  const range = `${formatWorkoutDate(thisWeek.from)} – ${formatWorkoutDate(thisWeek.to)}`
  const weekName = back === 0 ? "Tento týden" : back === 1 ? "Minulý týden" : "Týden"
  const beforeName = back === 0 ? "minulý týden" : "týden předtím"

  const head = (
    <div className="muscles-head">
      <span className="muscles-range" aria-live="polite">
        {weekName} · {range}
      </span>
      {picker && (
        <span className="muscles-nav">
          {back > 0 && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => go(0)}>
              Tento týden
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label="Předchozí týden"
            title="Předchozí týden"
            data-focus="week:prev"
            disabled={isOldest(back)}
            onClick={() => go(back + 1)}
          >
            <Icon name="chevronLeft" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Další týden"
            title="Další týden"
            data-focus="week:next"
            disabled={back === 0}
            onClick={() => go(back - 1)}
          >
            <Icon name="chevronRight" />
          </button>
        </span>
      )}
    </div>
  )

  if (!anything) {
    const text =
      back === 0
        ? "Tento ani minulý týden žádné série. Po prvním tréninku tu uvidíš, kolik sérií dostala každá partie."
        : "V tomto ani předchozím týdnu žádné série."
    if (!picker) return <p className="empty">{text}</p>
    return (
      <div className="muscles" ref={root}>
        {head}
        <p className="empty">{text}</p>
      </div>
    )
  }

  // The scale fits the band with room above it, or the biggest number.
  const highest = Math.max(...MUSCLES.map(({ id }) => Math.max(thisWeek.totals[id], lastWeek.totals[id])))
  const scale = Math.max(TARGET_SETS.max * 1.25, highest)
  const pct = (n) => `${Math.min(100, (n / scale) * 100)}%`

  return (
    <div className="muscles" ref={root}>
      {head}
      <p className="muscles-legend">
        <span className="muscles-legend-band" aria-hidden="true" /> {TARGET_SETS.min}–{TARGET_SETS.max} sérií
      </p>

      <ul
        className="muscles-list"
        aria-label={back === 0 ? `Série na partii, tento týden (${range})` : `Série na partii, týden ${range}`}
      >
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
                  {setsWord(sets)}, {ZONE_TEXT[zone]}, {beforeName} {number(before)}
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
          <p className="muscles-note">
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
        Hlavní sval počítá sérii celou, pomocný napůl (4 série přítahů = 4 záda + 2 biceps). Svislá čárka je{" "}
        {back === 0 ? "minulý týden" : "týden předtím"}.
      </p>
    </div>
  )
}

export default MuscleVolume
