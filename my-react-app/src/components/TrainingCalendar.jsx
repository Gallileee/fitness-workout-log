// src/components/TrainingCalendar.jsx
// A square for each day of the last weeks, the brighter the more sets were done. As many weeks as fit.
// It is one stop for the Tab key: arrows go from day to day. The line under it says what was done on the day under
// the mouse or the chosen one, else how often the lifter trains.
import { memo, useId, useMemo, useRef, useState } from "react"
import { LEVELS, monthLabels, trainingCalendar } from "../lib/calendar"
import { formatNumber, formatWorkoutDate, monthName, workoutCount } from "../lib/format"
import { formatWeight } from "../lib/preferences"
import { useElementSize } from "../lib/useElementSize"
import { workoutTypeLabel } from "../lib/workoutTypes"
import { shortDayName, DAY_NAMES } from "../lib/weeklyPlan"
import { plural, t } from "../lib/i18n.js"

const CELL = 18 // a day with the space around it, as in App.css (.calendar)
const LABELS = 28 // the names of the days
const MAX_WEEKS = 53

function dayText(day, units) {
  const date = formatWorkoutDate(day.date, { withYear: true })
  if (!day.level) return t("{date}: bez tréninku", { date })
  const sets = plural(day.sets, "{n} série", "{n} série", "{n} sérií")
  const volume = day.volume > 0 ? `, ${formatWeight(day.volume, units, { decimals: 0 })}` : ""
  return `${date}: ${day.types.map(workoutTypeLabel).join(", ")}, ${sets}${volume}`
}

function summary({ count, perWeek, longestGap }, weeks) {
  if (!count) return t("Za posledních {weeks} týdnů žádný trénink.", { weeks })
  const often = t("{workouts}, {perWeek} týdně.", { workouts: workoutCount(count), perWeek: formatNumber(perWeek, 1) })
  return longestGap > 0 ? `${often} ${plural(longestGap, "Nejdéle {n} den bez tréninku.", "Nejdéle {n} dny bez tréninku.", "Nejdéle {n} dní bez tréninku.")}` : often
}

// workouts: the whole log. onShowDay(date): shows the day's workouts in the list.
function TrainingCalendar({ workouts, today, units, onShowDay }) {
  const id = useId()
  const [boxRef, { width }] = useElementSize({ width: 600, height: 1 })
  const count = Math.min(MAX_WEEKS, Math.max(4, Math.floor((width - LABELS) / CELL)))
  const calendar = useMemo(() => trainingCalendar(workouts, { today, weeks: count }), [workouts, today, count])
  const [chosen, setChosen] = useState(null)
  const [hovered, setHovered] = useState(null)
  const gridRef = useRef(null)

  const days = calendar.weeks.flatMap((week) => week.days).filter(Boolean)
  const find = (date) => days.find((day) => day.date === date)
  const picked = find(chosen)
  const shown = find(hovered) ?? picked
  const tabStop = picked ?? days.at(-1)

  const handleKeyDown = (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -days.length, End: days.length }[e.key]
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return // the browser's own
    e.preventDefault()
    const at = days.indexOf(tabStop) + step
    const next = days[e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : at]
    if (!next) return
    setChosen(next.date)
    gridRef.current.querySelector(`[data-date="${next.date}"]`)?.focus()
  }

  const months = monthLabels(calendar.weeks)
  return (
    <div className="calendar" ref={boxRef}>
      <div className="calendar-grid" ref={gridRef} role="group" aria-labelledby={`${id}-line`} onKeyDown={handleKeyDown} onPointerLeave={() => setHovered(null)}>
        <div className="calendar-week calendar-names" aria-hidden="true">
          <span className="calendar-month" />
          {DAY_NAMES.map((name, i) => (
            <span key={name}>{i % 2 ? "" : shortDayName(name)}</span>
          ))}
        </div>
        {calendar.weeks.map((week, i) => {
          return (
            <div key={week.start} className="calendar-week">
              <span className="calendar-month" aria-hidden="true">
                {months[i] && <span>{monthName(months[i])}</span>}
              </span>
              {week.days.map((day, d) =>
                day ? (
                  <button
                    key={day.date}
                    type="button"
                    data-date={day.date}
                    className={`calendar-day level-${day.level}`}
                    aria-label={dayText(day, units)}
                    aria-pressed={day === picked}
                    tabIndex={day === tabStop ? 0 : -1}
                    onClick={() => setChosen(day === picked ? null : day.date)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(day.date)}
                  />
                ) : (
                  <span key={d} />
                ),
              )}
            </div>
          )
        })}
      </div>

      <div className="calendar-foot">
        <p id={`${id}-line`} className="calendar-line" aria-live="polite">
          {shown ? dayText(shown, units) : summary(calendar, count)}
        </p>
        {picked?.level > 0 ? (
          <button type="button" className="btn btn-ghost btn-small" onClick={() => onShowDay(picked.date)}>
            {t("Ukázat v seznamu")}
          </button>
        ) : (
          <span className="calendar-legend" aria-hidden="true">
            {t("méně")}
            {Array.from({ length: LEVELS + 1 }, (_, level) => (
              <span key={level} className={`calendar-day level-${level}`} />
            ))}
            {t("víc")}
          </span>
        )}
      </div>
    </div>
  )
}

export default memo(TrainingCalendar)
