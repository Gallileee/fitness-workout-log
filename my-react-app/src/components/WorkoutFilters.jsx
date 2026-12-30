// src/components/WorkoutFilters.jsx
import { useId } from "react"
import DatePicker from "./DatePicker.jsx"
import { WORKOUT_TYPES } from "../lib/workoutTypes"
import { EMPTY_FILTERS } from "../lib/stats"
import { t } from "../lib/i18n.js"

function WorkoutFilters({ filters, onChange }) {
  const typeId = useId()
  const active = filters.type !== "all" || filters.from || filters.to

  return (
    <div className="filters">
      <div className="field">
        <label className="label" htmlFor={typeId}>
          {t("Typ")}
        </label>
        <select
          id={typeId}
          className="input input-select"
          value={filters.type}
          onChange={(e) => onChange({ ...filters, type: e.target.value })}
        >
          <option value="all">{t("Vše")}</option>
          {WORKOUT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>
      <DatePicker label={t("Od")} value={filters.from} onChange={(v) => onChange({ ...filters, from: v })} />
      <DatePicker label={t("Do")} value={filters.to} onChange={(v) => onChange({ ...filters, to: v })} />
      <button
        className="btn btn-ghost filters-reset"
        type="button"
        onClick={() => onChange(EMPTY_FILTERS)}
        disabled={!active}
      >
        {t("Zrušit filtr")}
      </button>
    </div>
  )
}

export default WorkoutFilters
