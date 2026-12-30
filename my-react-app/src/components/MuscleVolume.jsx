// src/components/MuscleVolume.jsx
// This week's sets per muscle group against a 10–20 set band, with last week's
// number next to each, so an under-trained muscle is visible before the week ends.
// Older weeks can be picked, each shown against the week before it. Under the
// rows, one muscle's last eight weeks (ending with the shown week) as small bars, and all
// the muscles' as a table.
import { memo, useEffect, useId, useRef, useState } from "react"
import { MUSCLES, TARGET_SETS, assignedIn, firstWeek, muscleTrend, muscleTrends, targetZone, weeklyMuscleSets } from "../lib/muscles"
import { startOfWeek, toIsoDate } from "../lib/adherence"
import { dayAndMonth, formatNumber, formatShortDate, formatWorkoutDate } from "../lib/format"
import Icon from "./Icon"
import { msg, plural, t } from "../lib/i18n.js"

const ZONE_TEXT = { below: msg("pod pásmem"), within: msg("v pásmu"), above: msg("nad pásmem") }

const number = (n) => formatNumber(n, 1)

const setCountText = (n) => plural(n, "{count} série", "{count} série", "{count} sérií", { count: number(n) })

const MUSCLE_LABEL = Object.fromEntries(MUSCLES.map(({ id, label }) => [id, label]))
const assignedLabel = (muscle) => (muscle === "none" ? t("nepočítat") : t(MUSCLE_LABEL[muscle]))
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
  // The muscle in the trend, picked in its select or by tapping a row's name;
  // null until the lifter picks one.
  const [trendPick, setTrendPick] = useState(null)
  const trendId = useId()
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
  const weekName = back === 0 ? t("Tento týden") : back === 1 ? t("Minulý týden") : t("Týden")
  const beforeName = back === 0 ? t("minulý týden") : t("týden předtím")

  const head = (
    <div className="muscles-head">
      <span className="muscles-range" aria-live="polite">
        {weekName} · {range}
      </span>
      {picker && (
        <span className="muscles-nav">
          {back > 0 && (
            <button type="button" className="btn btn-ghost btn-small" onClick={() => go(0)}>
              {t("Tento týden")}
            </button>
          )}
          <button
            type="button"
            className="icon-btn"
            aria-label={t("Předchozí týden")}
            title={t("Předchozí týden")}
            data-focus="week:prev"
            disabled={isOldest(back)}
            onClick={() => go(back + 1)}
          >
            <Icon name="chevronLeft" />
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label={t("Další týden")}
            title={t("Další týden")}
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
        ? t("Tento ani minulý týden žádné série. Po prvním tréninku tu uvidíš, kolik sérií dostala každá partie.")
        : t("V tomto ani předchozím týdnu žádné série.")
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

  // Until one is picked, the trend shows the muscle with the most sets in the
  // shown week (the first in the card's order on a tie).
  const trendMuscle =
    trendPick ?? MUSCLES.reduce((best, { id }) => (thisWeek.totals[id] > thisWeek.totals[best] ? id : best), MUSCLES[0].id)

  return (
    <div className="muscles" ref={root}>
      {head}
      <p className="muscles-legend">
        <span className="muscles-legend-band" aria-hidden="true" /> {t("{min}–{max} sérií", TARGET_SETS)}
      </p>

      <ul
        className="muscles-list"
        aria-label={back === 0 ? t("Série na partii, tento týden ({range})", { range }) : t("Série na partii, týden {range}", { range })}
      >
        {MUSCLES.map(({ id, label }) => {
          const sets = thisWeek.totals[id]
          const before = lastWeek.totals[id]
          const zone = targetZone(sets)
          return (
            <li key={id} className={`muscles-row is-${zone}`}>
              <button
                type="button"
                className="muscles-name"
                aria-pressed={id === trendMuscle}
                aria-controls={trendId}
                onClick={() => setTrendPick(id)}
              >
                {t(label)}
              </button>
              <span className="muscles-track" aria-hidden="true">
                <span
                  className="muscles-band"
                  style={{ left: pct(TARGET_SETS.min), width: `calc(${pct(TARGET_SETS.max)} - ${pct(TARGET_SETS.min)})` }}
                />
                <span className="muscles-fill" style={{ width: pct(sets) }} />
                {before > 0 && <span className="muscles-before" style={{ left: pct(before) }} />}
              </span>
              <span className="muscles-value">
                <span aria-hidden="true">{number(sets)}</span>
                <span className="visually-hidden">
                  {setCountText(sets)}, {t(ZONE_TEXT[zone])}, {beforeName} {number(before)}
                </span>
              </span>
              <span className="muscles-before-value" aria-hidden="true">
                {t("minule {sets}", { sets: before > 0 ? number(before) : "–" })}
              </span>
            </li>
          )
        })}
      </ul>

      <MuscleTrend
        id={trendId}
        workouts={workouts}
        muscle={trendMuscle}
        onPick={setTrendPick}
        today={shown}
        assigned={assigned}
      />
      <AllTrends workouts={workouts} today={shown} assigned={assigned} />

      {unknown.length > 0 && (
        <div className="muscles-extra">
          <p className="muscles-note">
            {onAssign ? t("Nezapočítáno, neznámá partie. Vyber ji a série se začnou počítat:") : t("Nezapočítáno, neznámá partie:")}
          </p>
          <ul className="muscles-extra-list" aria-label={t("Nezapočítáno, neznámá partie")}>
            {unknown.map((u) => (
              <li key={keyOf(u.name)} className="muscles-extra-row">
                <span className="muscles-extra-name">
                  {u.name} <span className="muscles-extra-sets">({setCountText(u.sets)})</span>
                </span>
                {onAssign && (
                  <select
                    className="input input-select input-compact muscles-extra-control"
                    aria-label={t("Partie pro {name}", { name: u.name })}
                    data-focus={`select:${keyOf(u.name)}`}
                    value=""
                    onChange={(e) => e.target.value && assign(u.name, e.target.value)}
                  >
                    <option value="">{t("Přiřadit partii…")}</option>
                    {MUSCLES.map(({ id, label }) => (
                      <option key={id} value={id}>
                        {t(label)}
                      </option>
                    ))}
                    <option value="none">{t("Nepočítat (kondice)")}</option>
                  </select>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {manual.length > 0 && (
        <div className="muscles-extra">
          <p className="muscles-note">{t("Přiřazeno ručně:")}</p>
          <ul className="muscles-extra-list" aria-label={t("Přiřazeno ručně")}>
            {manual.map(({ name, muscle }) => (
              <li key={keyOf(name)} className="muscles-extra-row">
                <span className="muscles-extra-name">
                  {name}: {assignedLabel(muscle)}
                </span>
                {onAssign && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-small muscles-extra-control"
                    aria-label={t("Zrušit přiřazení {name}", { name })}
                    data-focus={`undo:${keyOf(name)}`}
                    onClick={() => undo(name)}
                  >
                    {t("Zrušit")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="muscles-note">
        {t("Hlavní sval počítá sérii celou, pomocný napůl (4 série přítahů = 4 záda + 2 biceps). Svislá čárka je {week}.", { week: beforeName })}
      </p>
    </div>
  )
}

const TREND_WEEKS = 8

// One muscle's sets per week as bars over the 10–20 band. Weeks before the first
// logged set are empty slots (no bar, a dash), not zeros. The last bar is the
// week the card shows.
function MuscleTrend({ id, workouts, muscle, onPick, today, assigned }) {
  const selectId = useId()
  const trend = muscleTrend(workouts, muscle, { weeks: TREND_WEEKS, today, assigned })
  const highest = Math.max(0, ...trend.map((w) => w.sets ?? 0))
  const scale = Math.max(TARGET_SETS.max * 1.25, highest)
  const share = (n) => Math.min(1, n / scale)
  const label = t(MUSCLE_LABEL[muscle])

  return (
    <div className="muscle-trend" id={id}>
      <div className="muscle-trend-head">
        <label htmlFor={selectId}>{t("Trend partie")}</label>
        <select
          id={selectId}
          className="input input-select input-compact"
          value={muscle}
          onChange={(e) => onPick(e.target.value)}
        >
          {MUSCLES.map((m) => (
            <option key={m.id} value={m.id}>
              {t(m.label)}
            </option>
          ))}
        </select>
        <span className="muscle-trend-weeks">{t("za {weeks} týdnů", { weeks: TREND_WEEKS })}</span>
      </div>
      <ol
        className="muscle-trend-bars"
        aria-label={t("Série na partii {label} za {weeks} týdnů", { label, weeks: TREND_WEEKS })}
        style={{
          "--band-top": 1 - share(TARGET_SETS.max),
          "--band-height": share(TARGET_SETS.max) - share(TARGET_SETS.min),
        }}
      >
        {trend.map((w, i) => {
          const empty = w.sets === null
          const zone = empty ? "empty" : targetZone(w.sets)
          const shown = i === trend.length - 1
          const result = empty ? t("bez záznamu") : `${setCountText(w.sets)}, ${t(ZONE_TEXT[zone])}`
          return (
            <li key={w.from} className={`muscle-trend-week is-${zone}${shown ? " is-shown" : ""}`}>
              <span className="muscle-trend-track" aria-hidden="true">
                {!empty && <span className="muscle-trend-bar" style={{ height: `${share(w.sets) * 100}%` }} />}
              </span>
              <span className="muscle-trend-value" aria-hidden="true">
                {empty ? "–" : number(w.sets)}
              </span>
              <span className="muscle-trend-date" aria-hidden="true">
                {formatShortDate(w.from)}
              </span>
              <span className="visually-hidden">
                {t("Týden od {date}", { date: formatShortDate(w.from) })}: {result}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

// The same eight weeks for every muscle: a table of numbers, tinted by the band. The tint is
// also said in words, except below the band, which most cells of a normal log are.
function AllTrends({ workouts, today, assigned }) {
  const { weeks, sets } = muscleTrends(workouts, { weeks: TREND_WEEKS, today, assigned })
  return (
    <div className="muscle-table-wrap">
      <table className="muscle-table">
        <caption>
          {t("Všechny partie za {weeks} týdnů", { weeks: TREND_WEEKS })}
          <span className="muscle-table-legend" aria-hidden="true">
            <span className="muscle-table-key is-within" /> {TARGET_SETS.min}–{TARGET_SETS.max}
            <span className="muscle-table-key is-above" /> {t("víc")}
          </span>
        </caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">{t("Partie")}</span>
            </th>
            {weeks.map(({ from }) => (
              <th key={from} scope="col">
                {/* The day over the month: a whole date doesn't fit eight times on a phone. */}
                <span aria-hidden="true">
                  {dayAndMonth(from).day}
                  <br />
                  {dayAndMonth(from).month}
                </span>
                <span className="visually-hidden">{t("Týden od {date}", { date: formatShortDate(from) })}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {MUSCLES.map(({ id, label }) => (
            <tr key={id}>
              <th scope="row">{t(label)}</th>
              {sets[id].map((n, i) => {
                if (n === null) {
                  return (
                    <td key={weeks[i].from} className="is-empty">
                      <span aria-hidden="true">–</span>
                      <span className="visually-hidden">{t("bez záznamu")}</span>
                    </td>
                  )
                }
                const zone = targetZone(n)
                return (
                  <td key={weeks[i].from} className={`is-${zone}`}>
                    {number(n)}
                    {zone !== "below" && <span className="visually-hidden">, {t(ZONE_TEXT[zone])}</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default memo(MuscleVolume)
