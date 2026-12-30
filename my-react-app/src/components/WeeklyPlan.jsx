// src/components/WeeklyPlan.jsx
import { WORKOUT_TYPES } from "../lib/workoutTypes"
import { msg, t } from "../lib/i18n.js"

const OPTIONS = [{ value: "off", label: msg("Volno") }, ...WORKOUT_TYPES]

function statusText({ state, message }, fromCopy) {
  switch (state) {
    case "loading":
      return t("Načítám plán…")
    case "saving":
      return t("Ukládám…")
    case "saved":
      return t("Plán uložen.")
    case "waiting":
      return t("Změna plánu je v zařízení a uloží se, až bude připojení.")
    case "error":
      return t("Plán se nepovedlo uložit ({message}). Změny platí jen do obnovení stránky.", { message })
    case "load-error":
      if (fromCopy) return t("Plán se nepovedlo načíst z účtu ({message}). Vidíš ten uložený v zařízení. Měnit ho můžeš, uloží se, až to půjde.", { message })
      return t("Uložený plán se nepovedlo načíst ({message}). Zobrazuji výchozí plán, měnit ho půjde po načtení.", { message })
    default:
      return ""
  }
}

// Each day: a button that filters the history by that day's type, and a select to change the plan.
// The plan is saved by the parent; `status` says how that is going. fromCopy: until it loads, this is
// the browser's copy of it, not the default plan.
function WeeklyPlan({ plan, onChange, onDayClick, activeType, status = { state: "idle" }, fromCopy = false }) {
  const list = Array.isArray(plan) ? plan : Object.values(plan || {})

  const handleTypeChange = (index, newType) => {
    onChange(list.map((day, i) => (i === index ? { ...day, type: newType } : day)))
  }

  const isError = status.state === "error" || status.state === "load-error"

  return (
    <>
      <ul className="plan-list">
        {list.map((day, index) => {
          const isOff = day.type === "off"
          const isActive = !isOff && day.type === activeType
          return (
            <li key={day.day} className={`plan-day ${isOff ? "plan-day-off" : ""} ${isActive ? "plan-day-active" : ""}`}>
              <button
                type="button"
                className="plan-day-button"
                onClick={() => onDayClick(index, day)}
                title={isOff ? t("Zrušit filtr typu") : t("Zobrazit tréninky typu {type}", { type: day.type })}
              >
                {t(day.day)}
              </button>
              <select
                className="input input-select plan-select"
                value={day.type}
                aria-label={t("Plán na {day}", { day: t(day.day) })}
                // Until the plan was loaded once this is the default one, and saving it would replace the real one.
                disabled={!fromCopy && (status.state === "loading" || status.state === "load-error")}
                onChange={(e) => handleTypeChange(index, e.target.value)}
              >
                {OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {t(opt.label)}
                  </option>
                ))}
              </select>
            </li>
          )
        })}
      </ul>
      <p className={`small plan-status ${isError ? "plan-status-error" : "muted"}`} role="status">
        {statusText(status, fromCopy)}
      </p>
    </>
  )
}

export default WeeklyPlan
