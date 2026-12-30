// src/components/GoalSection.jsx
// The goal of one exercise in its history: set it, change it, and see how far it is.
import { useId, useRef, useState } from "react"
import GoalNote from "./GoalNote"
import NumberStepper from "./NumberStepper"
import { MAX_GOAL_REPS, goalText, sanitizeGoal } from "../lib/goals"
import { fromDisplayWeight, toDisplayWeight, weightUnit } from "../lib/preferences"
import { WEIGHT_STEP } from "../lib/progression"
import { t } from "../lib/i18n.js"

// A little over the heaviest set, on the plates a gym has.
function suggested({ weight, reps }, units) {
  const step = WEIGHT_STEP[units] ?? WEIGHT_STEP.metric
  return { weight: Math.ceil((toDisplayWeight(weight, units) * 1.05) / step) * step, reps: Math.min(reps, MAX_GOAL_REPS) }
}

// heaviest: { weight (kg), reps } of the heaviest set so far. progress: goalProgress() when there is a goal.
// onChange(goal or null): returns false when the browser can't keep it.
function GoalSection({ goal, progress, heaviest, units, today, onChange }) {
  const id = useId()
  const buttonRef = useRef(null)
  const [draft, setDraft] = useState(null) // { weight, reps } as typed, in the unit on the screen
  const [error, setError] = useState("")

  const close = () => {
    setDraft(null)
    setError("")
    requestAnimationFrame(() => buttonRef.current?.focus())
  }
  const change = (next) => {
    if (onChange(next)) close()
    else setError(t("Cíl se nepovedlo uložit, úložiště prohlížeče je plné nebo vypnuté."))
  }
  const save = (e) => {
    e.preventDefault()
    const next = sanitizeGoal({ weight: fromDisplayWeight(draft.weight, units), reps: draft.reps })
    if (next) change(next)
    else setError(t("Zadej váhu do {max} a 1 až {reps} opakování.", { max: `${units === "imperial" ? 2200 : 1000} ${weightUnit(units)}`, reps: MAX_GOAL_REPS }))
  }
  const open = () => setDraft(goal ? { weight: toDisplayWeight(goal.weight, units), reps: goal.reps } : suggested(heaviest, units))

  return (
    <section aria-labelledby={`${id}-title`}>
      <div className="goal-head">
        <h3 id={`${id}-title`} className="history-title">
          {goal ? t("Cíl: {goal}", { goal: goalText(goal, units) }) : t("Cíl")}
        </h3>
        {!draft && (
          <button ref={buttonRef} type="button" className="btn btn-secondary btn-small" onClick={open}>
            {goal ? t("Změnit cíl") : t("Nastavit cíl")}
          </button>
        )}
      </div>
      {!draft && !goal && <p className="muted small">{t("Vyber si váhu a appka odhadne, kdy by to mohlo být.")}</p>}
      {!draft && goal && <GoalNote progress={progress} units={units} today={today} className="small" />}
      {draft && (
        <form
          className="goal-form"
          noValidate
          onSubmit={save}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return
            e.preventDefault() // the browser would close the whole history
            e.stopPropagation()
            close()
          }}
        >
          <div className="form-row">
            <NumberStepper
              id={`${id}-weight`}
              label={t("Váha ({unit})", { unit: weightUnit(units) })}
              value={draft.weight}
              onChange={(weight) => setDraft((d) => ({ ...d, weight }))}
              step={WEIGHT_STEP[units] ?? WEIGHT_STEP.metric}
              inputMode="decimal"
              autoFocus
            />
            <NumberStepper id={`${id}-reps`} label={t("Opakování")} value={draft.reps} onChange={(reps) => setDraft((d) => ({ ...d, reps }))} min={1} />
          </div>
          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}
          <div className="goal-actions">
            <button type="submit" className="btn btn-primary btn-small">
              {t("Uložit cíl")}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={close}>
              {t("Zrušit")}
            </button>
            {goal && (
              <button type="button" className="btn btn-ghost btn-small goal-remove" onClick={() => change(null)}>
                {t("Odebrat cíl")}
              </button>
            )}
          </div>
        </form>
      )}
    </section>
  )
}

export default GoalSection
