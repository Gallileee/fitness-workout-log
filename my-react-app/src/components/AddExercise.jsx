// src/components/AddExercise.jsx
// The part of the workout form that adds an exercise: which one, how many sets, and what helps to decide (LastTime.jsx).
// What is typed here is nobody else's until it is added, so typing doesn't draw the rest of the form again.
import { useId, useState } from "react"
import { exercises as exercisesDb } from "../data/exercises.js"
import NumberStepper from "./NumberStepper"
import Icon from "./Icon"
import PlateLoad from "./PlateLoad"
import LastTime from "./LastTime"
import { fromDisplayWeight, toDisplayWeight, weightUnit } from "../lib/preferences"
import { lastPerformance } from "../lib/history"
import { workingSets } from "../lib/setLog"
import { isWarmup, setFields } from "../lib/warmups"
import { TIME_STEP, isHeld, isTimed, timedField } from "../lib/timed"
import { WEIGHT_STEP } from "../lib/progression"
import { defaultLoading, loadingFor } from "../lib/plates"
import { t } from "../lib/i18n.js"
import { exerciseError } from "../lib/exerciseFields"

const DEFAULT_REPS = 10
const DEFAULT_SECONDS = 30
const DEFAULT_WEIGHT = { metric: 60, imperial: 135 }

const newId = () => Date.now() + Math.random()

// type, date, exercises: of the workout so far. templateEntryFor(name): what the chosen template has for it, or null.
// onAdd(entry): the entry, valid. onError(message): what is wrong, "" when nothing is any more.
// The rest is the same as in WorkoutForm.jsx.
function AddExercise({
  type,
  date,
  exercises,
  soFar,
  history,
  units,
  template,
  templateEntryFor,
  plannedExercises,
  goals,
  notes,
  repRange,
  exerciseRepRanges,
  onRepRangeChange,
  onOpenExercise,
  bar,
  gymPlates,
  plateLoading,
  onPlateLoadingChange,
  onAdd,
  onError,
}) {
  const id = useId()
  const unit = weightUnit(units)
  const [exerciseName, setExerciseName] = useState("")
  const [sets, setSets] = useState(3)
  const [reps, setReps] = useState(DEFAULT_REPS) // or seconds
  const [timed, setTimed] = useState(false)
  const [weight, setWeight] = useState(DEFAULT_WEIGHT[units] ?? 60)
  const [warmup, setWarmup] = useState(false)

  const [useCustomExercise, setUseCustomExercise] = useState(false)
  const [customExerciseName, setCustomExerciseName] = useState("")

  // Ten repetitions aren't ten seconds. A hold is mostly without a weight.
  const switchTimed = (on) => {
    setTimed(on)
    setReps(on ? DEFAULT_SECONDS : DEFAULT_REPS)
    setWeight(on ? 0 : (DEFAULT_WEIGHT[units] ?? 60))
  }

  const resetExerciseForm = () => {
    setExerciseName("")
    setCustomExerciseName("")
    setUseCustomExercise(false)
    setSets(3)
    switchTimed(false)
  }

  // Workouts after this one's date don't count.
  const findLast = (name) => lastPerformance(history, name, { onOrBefore: date })
  const currentName = useCustomExercise ? customExerciseName.trim() : exerciseName
  const typed = { weight: fromDisplayWeight(weight, units), reps: Number(reps), ...timedField({ timed }) }
  // The plate calculator shows for exercises loaded with plates; one hidden by the user keeps
  // its picker, so it can be shown again.
  const loading = loadingFor(currentName, plateLoading)
  const showPlates = Boolean(currentName) && (loading !== "none" || defaultLoading(currentName) !== "none")

  const fillIn = (entry) => {
    setSets(entry.sets || 1)
    setReps(entry.reps || 1)
    setTimed(isTimed(entry))
    setWeight(toDisplayWeight(entry.weight, units))
  }

  // Fills in last time's working sets.
  const applyLast = (performance) => fillIn(workingSets(performance.entries) ?? performance.entries[0])

  // Last time's numbers when there are some, else the template's target.
  const fillInFor = (name) => {
    const performance = findLast(name)
    if (performance) applyLast(performance)
    else if (templateEntryFor(name)) fillIn(templateEntryFor(name))
    else if (isHeld(name) !== timed) switchTimed(isHeld(name))
  }

  const handleExerciseSelect = (name) => {
    setExerciseName(name)
    fillInFor(name)
  }

  const handleAddExercise = (e) => {
    e.preventDefault()

    const finalName = useCustomExercise ? customExerciseName.trim() : exerciseName
    const message = exerciseError({ name: finalName, sets, reps, timed, weight, unit })
    onError(message)
    if (message) return

    const newExercise = {
      id: newId(),
      name: finalName,
      ...setFields(Number(sets), warmup),
      reps: Number(reps),
      weight: fromDisplayWeight(weight, units),
      ...timedField({ timed }),
    }

    onAdd(newExercise)
    if (warmup) {
      // The working sets of the same exercise come next.
      setWarmup(false)
      fillInFor(finalName)
    } else resetExerciseForm()
  }

  const filteredExercises = exercisesDb[type] || []

  const templateEntry = currentName ? templateEntryFor(currentName) : null
  const chipNames = template ? [...new Set(template.exercises.map((ex) => ex.name))] : plannedExercises

  const isLogged = (name) => exercises.some((ex) => ex.name.toLowerCase() === name.toLowerCase() && !isWarmup(ex))

  // Picks a planned exercise: from the list when it's there, otherwise as a
  // custom name. Either way last time's numbers are filled in.
  const handlePlannedPick = (name) => {
    onError("")
    if (filteredExercises.includes(name)) {
      setUseCustomExercise(false)
      handleExerciseSelect(name)
      return
    }
    setUseCustomExercise(true)
    setCustomExerciseName(name)
    fillInFor(name)
  }

  return (
    <fieldset className="subcard" aria-label={t("Přidat cvik")}>
      {chipNames.length > 0 && (
        <div className="planned" role="group" aria-labelledby={`${id}-planned`}>
          <span id={`${id}-planned`} className="label">
            {template ? t("Cviky ze šablony {name}", { name: template.name }) : t("Dnešní cviky")}
          </span>
          <div className="planned-list">
            {chipNames.map((name) => {
              const done = isLogged(name)
              const selected = currentName.toLowerCase() === name.toLowerCase()
              return (
                <button
                  key={name}
                  type="button"
                  className={`chip ${done ? "is-done" : ""} ${selected ? "is-selected" : ""}`}
                  aria-pressed={selected}
                  aria-label={done ? t("{name} (přidáno)", { name }) : name}
                  onClick={() => handlePlannedPick(name)}
                >
                  {done && <span aria-hidden="true">✓ </span>}
                  {name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <label className="check">
        <input
          type="checkbox"
          checked={useCustomExercise}
          onChange={(e) => setUseCustomExercise(e.target.checked)}
        />
        {t("Vlastní název cviku")}
      </label>

      <div className="field">
        <label className="label" htmlFor={`${id}-exercise`}>
          {t("Cvik")}
        </label>
        {useCustomExercise ? (
          <input
            id={`${id}-exercise`}
            className="input"
            type="text"
            placeholder={t("Např. Bulgarian split squat")}
            value={customExerciseName}
            onChange={(e) => {
              setCustomExerciseName(e.target.value)
              // Only when the name says so: a box ticked by hand stays.
              if (isHeld(e.target.value) && !isHeld(customExerciseName) && !timed) switchTimed(true)
            }}
          />
        ) : (
          <select
            id={`${id}-exercise`}
            className="input input-select"
            value={exerciseName}
            onChange={(e) => handleExerciseSelect(e.target.value)}
          >
            <option value="">{t("Vyber cvik…")}</option>
            {filteredExercises.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        )}
      </div>

      <LastTime
        name={currentName}
        date={date}
        history={history}
        soFar={soFar}
        typed={typed}
        warmup={warmup}
        units={units}
        template={template}
        templateEntry={templateEntry}
        goals={goals}
        notes={notes}
        repRange={repRange}
        exerciseRepRanges={exerciseRepRanges}
        onRepRangeChange={onRepRangeChange}
        onOpenExercise={onOpenExercise}
        onUse={fillIn}
        onUseLast={applyLast}
      />

      <div className="form-row form-row-3">
        <NumberStepper id={`${id}-sets`} label={t("Série")} value={sets} onChange={setSets} min={1} />
        <NumberStepper id={`${id}-reps`} label={timed ? t("Čas (s)") : t("Opakování")} value={reps} onChange={setReps} step={timed ? TIME_STEP : 1} min={1} />
        <NumberStepper
          id={`${id}-weight`}
          label={t("Váha ({unit})", { unit })}
          value={weight}
          onChange={setWeight}
          step={WEIGHT_STEP[units] ?? 2.5}
          inputMode="decimal"
        />
      </div>

      {showPlates && (
        <PlateLoad
          weight={weight}
          units={units}
          bar={bar}
          plates={gymPlates}
          loading={loading}
          onLoadingChange={onPlateLoadingChange && ((value) => onPlateLoadingChange(currentName, value))}
        />
      )}

      <label className="check check-tall">
        <input type="checkbox" checked={timed} onChange={(e) => switchTimed(e.target.checked)} />
        {t("Na čas (výdrž)")}
      </label>

      <label className="check check-tall">
        <input type="checkbox" checked={warmup} onChange={(e) => setWarmup(e.target.checked)} />
        {t("Rozcvičovací série")}
      </label>

      <button type="button" className="btn btn-secondary btn-block" onClick={handleAddExercise}>
        <Icon name="plus" size={18} />
        {warmup ? t("Přidat rozcvičku") : t("Přidat cvik")}
      </button>
    </fieldset>
  )
}

export default AddExercise
