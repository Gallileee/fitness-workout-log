// src/components/ProgressChart.jsx
import { memo, useId, useMemo, useState } from "react"
import GoalNote from "./GoalNote"
import OneRepMaxChart from "./OneRepMaxChart"
import { exerciseSessions } from "../lib/exerciseHistory"
import { goalFor, goalProgress, goalText } from "../lib/goals"
import { personalRecords, oneRepMaxHistory } from "../lib/stats"
import { t } from "../lib/i18n.js"

// workouts: what the chart is from, maybe filtered. log: all of them, for the goal. goals: loadGoals() in lib/goals.js.
function ProgressChart({ workouts, log = workouts, units, goals, today = null }) {
  const id = useId()
  // Only exercises that have at least one set usable for a 1RM estimate.
  const lifts = useMemo(() => personalRecords(workouts).filter((r) => r.bestE1rm !== null), [workouts])
  const options = lifts.map((r) => r.name)
  const strongest = lifts.reduce((best, r) => (best && best.bestE1rm >= r.bestE1rm ? best : r), null)

  const [selected, setSelected] = useState("")
  // The strongest lift when nothing (or a no longer existing exercise) is selected.
  const exercise = options.includes(selected) ? selected : (strongest?.name ?? "")

  if (options.length === 0) {
    return <p className="empty">{t("Zatím žádné série, ze kterých jde odhadnout 1RM.")}</p>
  }

  const goal = goalFor(goals, exercise)
  const progress = goal && goalProgress(exerciseSessions(log, exercise), oneRepMaxHistory(log, exercise), goal, { on: today ?? new Date() })

  return (
    <>
      <OneRepMaxChart history={oneRepMaxHistory(workouts, exercise)} exercise={exercise} units={units} goal={progress && progress.state !== "reached" ? progress.needed : null}>
        <label className="visually-hidden" htmlFor={`${id}-exercise`}>
          {t("Cvik pro graf")}
        </label>
        <select
          id={`${id}-exercise`}
          className="input input-select"
          value={exercise}
          onChange={(e) => setSelected(e.target.value)}
        >
          {options.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </OneRepMaxChart>
      {goal && (
        <div className="goal-line">
          <strong>{t("Cíl: {goal}", { goal: goalText(goal, units) })}</strong>
          <GoalNote progress={progress} units={units} today={today ?? new Date()} />
        </div>
      )}
    </>
  )
}

export default memo(ProgressChart)
