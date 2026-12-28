// src/components/SetList.jsx
// The sets of one exercise in the form, one button each ("8×80"). A tap opens that set to write down
// what was really done: other repetitions or another weight. The rest of the exercise stays as it is.
import { useId, useRef, useState } from "react"
import Icon from "./Icon"
import NumberStepper from "./NumberStepper"
import { formatWeight, fromDisplayWeight, toDisplayWeight } from "../lib/preferences"

// sets: [{ reps, weight (kg) }]. done: how many are ticked off, or null when they aren't tracked.
// limits: { reps, weight } maximums. onChange(index, { reps } | { weight }), onRepeat(index), onAdd(), onRemove(index).
function SetList({ name, sets, done, units, unit, weightStep, limits, onChange, onRepeat, onAdd, onRemove }) {
  const id = useId()
  const listRef = useRef(null)
  const [open, setOpen] = useState(null)
  // Taking a set back or replacing the exercise can leave an open set that isn't there any more.
  const index = open !== null && open < sets.length ? open : null

  const describe = (set, i) =>
    `Série ${i + 1}, ${name}: ${set.reps} opakování` +
    (set.weight > 0 ? `, ${formatWeight(set.weight, units, { locale: "cs-CZ" })}` : "") +
    (done !== null && i < done ? ", hotová" : "")

  const remove = () => {
    const next = Math.min(index, sets.length - 2)
    onRemove(index)
    setOpen(null)
    // The button that was pressed goes away; its place in the row takes the focus.
    listRef.current?.querySelectorAll("[data-set]")[next]?.focus()
  }

  return (
    <div className="set-list">
      <div ref={listRef} className="set-list-row" role="group" aria-label={`Série, ${name}`}>
        {sets.map((set, i) => (
          <button
            key={i}
            type="button"
            data-set={i}
            className={`chip set-chip ${done !== null && i < done ? "is-done" : ""} ${i === index ? "is-selected" : ""}`}
            aria-label={describe(set, i)}
            aria-expanded={i === index}
            aria-controls={i === index ? `${id}-edit` : undefined}
            onClick={() => setOpen(i === index ? null : i)}
          >
            {set.reps}
            {set.weight > 0 && <span className="set-chip-weight">×{toDisplayWeight(set.weight, units).toLocaleString("cs-CZ")}</span>}
          </button>
        ))}
        {sets.length < limits.sets && (
          <button type="button" className="chip set-chip set-chip-add" aria-label={`Přidat sérii, ${name}`} onClick={onAdd}>
            <Icon name="plus" size={16} />
            série
          </button>
        )}
      </div>
      {index !== null && (
        <SetEditor
          key={index}
          id={`${id}-edit`}
          title={`Série ${index + 1}`}
          label={`Série ${index + 1}, ${name}`}
          set={sets[index]}
          units={units}
          unit={unit}
          weightStep={weightStep}
          limits={limits}
          onChange={(values) => onChange(index, values)}
          onRepeat={index < sets.length - 1 ? () => onRepeat(index) : null}
          onRemove={sets.length > 1 ? remove : null}
        />
      )}
    </div>
  )
}

// A value is saved as soon as it is a possible one; what isn't goes back when the field is left.
function SetEditor({ id, title, label, set, units, unit, weightStep, limits, onChange, onRepeat, onRemove }) {
  const [reps, setReps] = useState(set.reps)
  const [weight, setWeight] = useState(() => toDisplayWeight(set.weight, units))

  const changeReps = (value) => {
    setReps(value)
    const n = Number(value)
    if (value !== "" && Number.isInteger(n) && n >= 1 && n <= limits.reps) onChange({ reps: n })
  }
  const changeWeight = (value) => {
    setWeight(value)
    const n = Number(value)
    if (value !== "" && Number.isFinite(n) && n >= 0 && n <= limits.weight) onChange({ weight: fromDisplayWeight(n, units) })
  }
  const restore = () => {
    if (Number(reps) !== set.reps) setReps(set.reps)
    const shown = toDisplayWeight(set.weight, units)
    if (weight === "" || Number(weight) !== shown) setWeight(shown)
  }

  return (
    <div id={id} className="set-editor" role="group" aria-label={label} onBlur={restore}>
      <div className="set-editor-title">{title}</div>
      <div className="form-row set-editor-fields">
        <NumberStepper id={`${id}-reps`} label="Opakování" value={reps} onChange={changeReps} min={1} />
        <NumberStepper
          id={`${id}-weight`}
          label={`Váha (${unit})`}
          value={weight}
          onChange={changeWeight}
          step={weightStep}
          inputMode="decimal"
        />
      </div>
      {(onRepeat || onRemove) && (
        <div className="set-editor-actions">
          {onRepeat && (
            <button type="button" className="btn btn-secondary btn-small" onClick={onRepeat}>
              Stejně i další série
            </button>
          )}
          {onRemove && (
            <button type="button" className="btn btn-ghost btn-small" onClick={onRemove}>
              Odebrat sérii
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default SetList
