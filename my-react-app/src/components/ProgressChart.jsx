// src/components/ProgressChart.jsx
import { memo, useId, useState } from "react"
import OneRepMaxChart from "./OneRepMaxChart"
import { personalRecords, oneRepMaxHistory } from "../lib/stats"
import { t } from "../lib/i18n.js"

function ProgressChart({ workouts, units }) {
  const id = useId()
  // Only exercises that have at least one set usable for a 1RM estimate.
  const lifts = personalRecords(workouts).filter((r) => r.bestE1rm !== null)
  const options = lifts.map((r) => r.name)
  const strongest = lifts.reduce((best, r) => (best && best.bestE1rm >= r.bestE1rm ? best : r), null)

  const [selected, setSelected] = useState("")
  // The strongest lift when nothing (or a no longer existing exercise) is selected.
  const exercise = options.includes(selected) ? selected : (strongest?.name ?? "")

  if (options.length === 0) {
    return <p className="empty">{t("Zatím žádné série, ze kterých jde odhadnout 1RM.")}</p>
  }

  return (
    <OneRepMaxChart history={oneRepMaxHistory(workouts, exercise)} exercise={exercise} units={units}>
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
  )
}

export default memo(ProgressChart)
