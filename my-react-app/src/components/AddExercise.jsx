// src/components/AddExercise.jsx
// The part of the workout form that adds an exercise: which one, how many sets, and what helps to decide (LastTime.jsx).
// What is typed here is nobody else's until it is added, so typing doesn't draw the rest of the form again.
import { useId, useMemo, useRef, useState } from "react"
import NumberStepper from "./NumberStepper"
import Icon from "./Icon"
import PlateLoad from "./PlateLoad"
import LastTime from "./LastTime"
import { fromDisplayWeight, toDisplayWeight, weightUnit } from "../lib/preferences"
import { lastPerformance } from "../lib/history"
import { workingSets } from "../lib/setLog"
import { isWarmup, setFields } from "../lib/warmups"
import { TIME_STEP, isHeld, isTimed, timedField } from "../lib/timed"
import { canBeHelped, isAssisted, isHelped, signed } from "../lib/assisted"
import { WEIGHT_STEP } from "../lib/progression"
import { defaultLoading, loadingFor } from "../lib/plates"
import { plural, t } from "../lib/i18n.js"
import { exerciseError } from "../lib/exerciseFields"
import { allExerciseNames, exerciseChoices, recognize } from "../lib/exerciseChoices"

const DEFAULT_SETS = 3
const DEFAULT_HELP = { metric: 20, imperial: 45 }
const DEFAULT_REPS = 10
const DEFAULT_SECONDS = 30
const DEFAULT_WEIGHT = { metric: 60, imperial: 135 }

const newId = () => Date.now() + Math.random()

// type, date, exercises: of the workout so far. templateEntryFor(name): what the chosen template has for it, or null.
// onAdd(entry): the entry, valid. onAddAll(entries): all that is planned and isn't there yet. onError(message): what is wrong, "" when nothing is any more.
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
  onAddAll,
  onError,
}) {
  const id = useId()
  const unit = weightUnit(units)
  const { own, more } = useMemo(() => exerciseChoices(history, type), [history, type])
  const allNames = useMemo(() => allExerciseNames(history), [history])
  const [exerciseName, setExerciseName] = useState("")
  const [sets, setSets] = useState(DEFAULT_SETS)
  const [reps, setReps] = useState(DEFAULT_REPS) // or seconds
  const [timed, setTimed] = useState(false)
  const [weight, setWeight] = useState(DEFAULT_WEIGHT[units] ?? 60)
  const [assisted, setAssisted] = useState(false) // the weight is help (lib/assisted.js)
  const [warmup, setWarmup] = useState(false)

  const [useCustomExercise, setUseCustomExercise] = useState(false)
  const [customExerciseName, setCustomExerciseName] = useState("")

  const filledFor = useRef("") // the typed name the numbers are already for

  // Ten repetitions aren't ten seconds. A hold is mostly without a weight.
  const switchTimed = (on) => {
    setTimed(on)
    setReps(on ? DEFAULT_SECONDS : DEFAULT_REPS)
    setWeight(on ? 0 : (DEFAULT_WEIGHT[units] ?? 60))
  }

  const switchHelp = (name) => {
    setAssisted(isHelped(name))
    const usual = isHelped(name) ? DEFAULT_HELP : DEFAULT_WEIGHT
    setWeight(isHeld(name) ? 0 : (usual[units] ?? usual.metric))
  }

  const resetExerciseForm = () => {
    filledFor.current = ""
    setExerciseName("")
    setCustomExerciseName("")
    setUseCustomExercise(false)
    setSets(DEFAULT_SETS)
    switchTimed(false)
    setAssisted(false)
  }

  // Workouts after this one's date don't count.
  const findLast = (name) => lastPerformance(history, name, { onOrBefore: date })
  const currentName = useCustomExercise ? customExerciseName.trim() : exerciseName
  const typed = { weight: signed(fromDisplayWeight(weight, units), assisted), reps: Number(reps), ...timedField({ timed }) }
  // The plate calculator shows for exercises loaded with plates; one hidden by the user keeps
  // its picker, so it can be shown again.
  const loading = loadingFor(currentName, plateLoading)
  const showPlates = Boolean(currentName) && !assisted && (loading !== "none" || defaultLoading(currentName) !== "none")

  const fillIn = (entry) => {
    setSets(entry.sets || 1)
    setReps(entry.reps || 1)
    setTimed(isTimed(entry))
    setWeight(Math.abs(toDisplayWeight(entry.weight, units)))
    setAssisted(isAssisted(entry))
  }

  // Fills in last time's working sets.
  const applyLast = (performance) => fillIn(workingSets(performance.entries) ?? performance.entries[0])

  // Last time's numbers when there are some, else the template's target.
  const fillInFor = (name) => {
    filledFor.current = name
    const performance = findLast(name)
    if (performance) applyLast(performance)
    else if (templateEntryFor(name)) fillIn(templateEntryFor(name))
    else {
      if (isHeld(name) !== timed) switchTimed(isHeld(name))
      if (isHelped(name) !== assisted) switchHelp(name)
    }
  }

  const handleExerciseSelect = (name) => {
    setExerciseName(name)
    fillInFor(name)
  }

  const handleAddExercise = (e) => {
    e.preventDefault()

    const typedName = customExerciseName.trim()
    const finalName = useCustomExercise ? (recognize(typedName, allNames).known ?? typedName) : exerciseName
    const message = exerciseError({ name: finalName, sets, reps, timed, weight, unit })
    onError(message)
    if (message) return

    const newExercise = {
      id: newId(),
      name: finalName,
      ...setFields(Number(sets), warmup),
      reps: Number(reps),
      weight: signed(fromDisplayWeight(weight, units), assisted),
      ...timedField({ timed }),
    }

    onAdd(newExercise)
    if (warmup) {
      // The working sets of the same exercise come next.
      setWarmup(false)
      fillInFor(finalName)
    } else resetExerciseForm()
  }

  const offered = [...own, ...more.flatMap(({ names }) => names)]
  const { similar } = useCustomExercise ? recognize(customExerciseName, allNames) : {}

  const pickTyped = (name) => {
    setCustomExerciseName(name)
    if (filledFor.current !== name) fillInFor(name)
  }
  // The numbers come as soon as the name is a known one, and go when it becomes another ("Row", "Rowing"). Not when the
  // field is left: what is under it would move away from the finger that is just pressing a button there.
  const handleTyped = (name) => {
    setCustomExerciseName(name)
    const { known } = recognize(name, allNames)
    if (known) {
      if (filledFor.current !== known) fillInFor(known)
    } else if (filledFor.current) {
      filledFor.current = ""
      setSets(DEFAULT_SETS)
      switchTimed(isHeld(name))
      switchHelp(name)
    } else if (isHelped(name) && !isHelped(customExerciseName) && !assisted) switchHelp(name)
    else if (isHeld(name) && !isHeld(customExerciseName) && !timed) switchTimed(true) // a box ticked by hand stays
  }

  const templateEntry = currentName ? templateEntryFor(currentName) : null
  const chipNames = template ? [...new Set(template.exercises.map((ex) => ex.name))] : plannedExercises

  const isLogged = (name) => exercises.some((ex) => ex.name.toLowerCase() === name.toLowerCase() && !isWarmup(ex))

  // What an exercise starts from without being looked at first: last time's working sets, else the template's, else the usual.
  const entryFor = (name) => {
    const performance = findLast(name)
    const from = (performance && (workingSets(performance.entries) ?? performance.entries[0])) || templateEntryFor(name)
    const base = { id: newId(), name }
    if (from) return { ...base, sets: from.sets || 1, reps: from.reps || 1, weight: from.weight || 0, ...timedField(from) }
    if (isHeld(name)) return { ...base, sets: DEFAULT_SETS, reps: DEFAULT_SECONDS, weight: 0, timed: true }
    const usual = isHelped(name) ? DEFAULT_HELP : DEFAULT_WEIGHT
    return { ...base, sets: DEFAULT_SETS, reps: DEFAULT_REPS, weight: signed(fromDisplayWeight(usual[units] ?? usual.metric, units), isHelped(name)) }
  }
  const missing = chipNames.filter((name) => !isLogged(name))
  const handleAddAll = () => {
    onError("")
    onAddAll(missing.map(entryFor))
    resetExerciseForm()
  }

  // Picks a planned exercise: from the list when it's there, otherwise as a
  // custom name. Either way last time's numbers are filled in.
  const handlePlannedPick = (name) => {
    onError("")
    if (offered.includes(name)) {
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
      {missing.length > 1 && (
        <button type="button" className="btn btn-secondary btn-small planned-all" onClick={handleAddAll}>
          <Icon name="plus" size={16} />
          {plural(missing.length, "Přidat {n} cvik", "Přidat všechny {n} cviky", "Přidat všech {n} cviků")}
        </button>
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
            list={`${id}-names`}
            autoComplete="off"
            placeholder={t("Např. Bulgarian split squat")}
            value={customExerciseName}
            onChange={(e) => handleTyped(e.target.value)}
          />
        ) : (
          <select
            id={`${id}-exercise`}
            className="input input-select"
            value={exerciseName}
            onChange={(e) => handleExerciseSelect(e.target.value)}
          >
            <option value="">{t("Vyber cvik…")}</option>
            {own.length > 0 && (
              <optgroup label={t("Tvoje cviky")}>
                {own.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            )}
            {more.map(({ label, names }) => (
              <optgroup key={label} label={own.length > 0 ? t("Další: {type}", { type: label }) : label}>
                {names.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
        {useCustomExercise && (
          <datalist id={`${id}-names`}>
            {allNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
        {similar && (
          <p className="similar-name small" role="status">
            <span>{t("Nemyslíš {name}? Historie pak zůstane pohromadě.", { name: similar })}</span>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => pickTyped(similar)}>
              {t("Použít")}
            </button>
          </p>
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
          label={assisted ? t("Dopomoc ({unit})", { unit }) : t("Váha ({unit})", { unit })}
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

      {(assisted || canBeHelped(currentName)) && (
        <label className="check check-tall">
          <input type="checkbox" checked={assisted} onChange={(e) => setAssisted(e.target.checked)} />
          {t("S dopomocí (stroj, guma)")}
        </label>
      )}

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
