// src/components/SetList.jsx
// The sets of one exercise in the form, one button each ("8×80"). A tap opens that set to write down
// what was really done: other repetitions or another weight. The rest of the exercise stays as it is.
import { useEffect, useId, useRef, useState } from "react"
import Icon from "./Icon"
import NumberStepper from "./NumberStepper"
import ReservePicker from "./ReservePicker"
import { isAssisted, signed } from "../lib/assisted"
import { inReserve, reserveOf, rpeOf } from "../lib/effort"
import { formatNumber } from "../lib/format"
import { hasLaterSets, setTitle } from "../lib/setLog"
import { TIME_STEP, isTimed, repsText } from "../lib/timed"
import { formatWeight, fromDisplayWeight, toDisplayWeight } from "../lib/preferences"
import { t } from "../lib/i18n.js"

// sets: [{ reps, weight (kg), warmup }]. done: how many are ticked off, or null when they aren't tracked.
// A timed set (lib/timed.js) has seconds in `reps`.
// limits: { sets, reps, seconds, weight } maximums; errors: { reps, seconds, weight } what to say when they aren't kept.
// onError(message): the open set has a value that can't be saved ("" when it is gone). onChange(index, { reps } | { weight } | { warmup } | { rpe }), onRepeat(index), onAdd(), onRemove(index).
// onWarmUp(): puts proposed warm-ups before the sets; null when there are none to propose.
function SetList({ name, sets, done, units, unit, weightStep, limits, errors, onError, onChange, onRepeat, onAdd, onRemove, onWarmUp }) {
  const id = useId()
  const listRef = useRef(null)
  const [open, setOpen] = useState(null)
  // Taking a set back or replacing the exercise can leave an open set that isn't there any more.
  const index = open !== null && open < sets.length ? open : null

  // Has the text of the button in it ("8×80"), so that whoever controls the phone by voice can say what they see.
  const describe = (set, i) =>
    `${setTitle(sets, i)}, ${name}: ${repsText(set)}` +
    (set.weight > 0 ? `×${formatWeight(set.weight, units)}` : isAssisted(set) ? ` ${formatWeight(set.weight, units)} ${t("(dopomoc)")}` : isTimed(set) ? "" : t(" opakování")) +
    (reserveOf(set) !== null ? `, ${inReserve(reserveOf(set))}` : "") +
    (done !== null && i < done ? t(", hotová") : "")

  const remove = () => {
    const next = Math.min(index, sets.length - 2)
    onRemove(index)
    setOpen(null)
    // The button that was pressed goes away; its place in the row takes the focus.
    listRef.current?.querySelectorAll("[data-set]")[next]?.focus()
  }

  // The button goes away; the first of the new sets takes the focus.
  const warmUp = () => {
    onWarmUp()
    setOpen(null)
    listRef.current?.querySelector("[data-set]")?.focus()
  }

  return (
    <div className="set-list">
      <div ref={listRef} className="set-list-row" role="group" aria-label={t("Série, {name}", { name })}>
        {sets.map((set, i) => (
          <button
            key={i}
            type="button"
            data-set={i}
            className={`chip set-chip ${set.warmup ? "is-warmup" : ""} ${done !== null && i < done ? "is-done" : ""} ${i === index ? "is-selected" : ""}`}
            aria-label={describe(set, i)}
            aria-expanded={i === index}
            aria-controls={i === index ? `${id}-edit` : undefined}
            onClick={() => setOpen(i === index ? null : i)}
          >
            <span>
              {repsText(set)}
              {isAssisted(set) && <span className="set-chip-weight"> {formatNumber(toDisplayWeight(set.weight, units), 1)}</span>}
              {set.weight > 0 && <span className="set-chip-weight">×{formatNumber(toDisplayWeight(set.weight, units), 1)}</span>}
            </span>
          </button>
        ))}
        {/* aria-disabled, not gone: the focus stays on it. */}
        <button
          type="button"
          className="chip set-chip set-chip-add"
          aria-label={t("Další série, {name}", { name })}
          aria-disabled={sets.length >= limits.sets || undefined}
          onClick={() => sets.length < limits.sets && onAdd()}
        >
          <Icon name="plus" size={16} />
          {t("série")}
        </button>
        {onWarmUp && (
          <button type="button" className="chip set-chip set-chip-add" aria-label={t("Další rozcvička, {name}", { name })} onClick={warmUp}>
            <Icon name="plus" size={16} />
            {t("rozcvička")}
          </button>
        )}
      </div>
      {index !== null && (
        <SetEditor
          key={index}
          id={`${id}-edit`}
          title={setTitle(sets, index)}
          label={`${setTitle(sets, index)}, ${name}`}
          set={sets[index]}
          units={units}
          unit={unit}
          weightStep={weightStep}
          limits={limits}
          errors={errors}
          onError={onError}
          onChange={(values) => onChange(index, values)}
          onRepeat={hasLaterSets(sets, index) ? () => onRepeat(index) : null}
          onRemove={sets.length > 1 ? remove : null}
        />
      )}
    </div>
  )
}

// A value is saved as soon as it is a possible one. While a number is typed or deleted, a part of it can be
// possible too (the 1 of 12, or of 101), so what isn't possible puts back the value from before the change.
function SetEditor({ id, title, label, set, units, unit, weightStep, limits, errors, onError, onChange, onRepeat, onRemove }) {
  const [reps, setReps] = useState(set.reps)
  const [weight, setWeight] = useState(() => Math.abs(toDisplayWeight(set.weight, units)))
  const [assisted] = useState(isAssisted(set)) // stays so while the field is empty
  const [wrong, setWrong] = useState({ reps: false, weight: false })
  // The set as it was when the focus came to the field.
  const before = useRef(set)

  const message = wrong.reps ? (isTimed(set) ? errors.seconds : errors.reps) : wrong.weight ? errors.weight : ""
  const report = useRef(onError)
  useEffect(() => {
    report.current = onError
  })
  useEffect(() => {
    report.current(message)
  }, [message])
  useEffect(() => () => report.current(""), [])

  const change = (field, value, isPossible, stored) => {
    onChange({ [field]: isPossible ? stored() : before.current[field] })
    // An empty field is only on its way to another number.
    setWrong((prev) => ({ ...prev, [field]: !isPossible && value !== "" }))
  }
  const changeReps = (value) => {
    setReps(value)
    const n = Number(value)
    change("reps", value, value !== "" && Number.isInteger(n) && n >= 1 && n <= (isTimed(set) ? limits.seconds : limits.reps), () => n)
  }
  const changeWeight = (value) => {
    setWeight(value)
    const n = Number(value)
    change("weight", value, value !== "" && Number.isFinite(n) && n >= 0 && n <= limits.weight, () => signed(fromDisplayWeight(n, units), assisted))
  }
  const leave = () => {
    if (reps === "") setReps(set.reps)
    if (weight === "") setWeight(Math.abs(toDisplayWeight(set.weight, units)))
  }
  // Enter would save the whole workout.
  const handleKeyDown = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") e.preventDefault()
  }

  return (
    <div id={id} className="set-editor" role="group" aria-label={label} onFocus={() => (before.current = set)} onBlur={leave} onKeyDown={handleKeyDown}>
      <div className="set-editor-title">{title}</div>
      <div className="form-row set-editor-fields">
        <NumberStepper id={`${id}-reps`} label={isTimed(set) ? t("Čas (s)") : t("Opakování")} value={reps} onChange={changeReps} step={isTimed(set) ? TIME_STEP : 1} min={1} />
        <NumberStepper
          id={`${id}-weight`}
          label={assisted ? t("Dopomoc ({unit})", { unit }) : t("Váha ({unit})", { unit })}
          value={weight}
          onChange={changeWeight}
          step={weightStep}
          inputMode="decimal"
        />
      </div>
      {message && (
        <p className="alert alert-error" role="alert">
          {message}
        </p>
      )}
      <label className="check check-tall">
        <input type="checkbox" checked={Boolean(set.warmup)} onChange={(e) => onChange({ warmup: e.target.checked })} />
        {t("Rozcvičovací série")}
      </label>
      {!set.warmup && !isTimed(set) && (
        <ReservePicker
          title={t("Opakování v rezervě")}
          label={t("Opakování v rezervě, {name}", { name: label })}
          value={reserveOf(set)}
          onChange={(reserve) => onChange({ rpe: reserve === null ? undefined : rpeOf(reserve) })}
        />
      )}
      {(onRepeat || onRemove) && (
        <div className="set-editor-actions">
          {onRepeat && (
            <button type="button" className="btn btn-secondary btn-small" onClick={onRepeat}>
              {set.warmup ? t("Stejně i další rozcvičky") : t("Stejně i další série")}
            </button>
          )}
          {onRemove && (
            <button type="button" className="btn btn-ghost btn-small" onClick={onRemove}>
              {t("Odebrat sérii")}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

export default SetList
