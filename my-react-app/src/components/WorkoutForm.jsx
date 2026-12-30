// src/components/WorkoutForm.jsx
import { Fragment, useEffect, useId, useMemo, useRef, useState } from "react"
import { exercises as exercisesDb } from "../data/exercises.js"
import DatePicker from "./DatePicker.jsx"
import NumberStepper from "./NumberStepper"
import SetTracker from "./SetTracker"
import SetList from "./SetList"
import ExerciseSets from "./ExerciseSets"
import ReservePicker from "./ReservePicker"
import RestTimer from "./RestTimer"
import Icon from "./Icon"
import PlateLoad from "./PlateLoad"
import { WORKOUT_TYPES } from "../lib/workoutTypes"
import { OPTIONS, formatWeight, fromDisplayWeight, repRangeFor, toDisplayWeight, weightUnit } from "../lib/preferences"
import { lastPerformance, lastWorkoutWith } from "../lib/history"
import {
  addSet,
  addWarmups,
  changeSet,
  formatSets,
  groupExercises,
  moveExercise,
  removeSet,
  repeatSet,
  setCount,
  setsOf,
  setTitle,
  workingSets,
} from "../lib/setLog"
import { isWarmup, setFields, setsIn } from "../lib/warmups"
import { areTogether, joinNext, roundGoesOn, splitAfter, supersetLabels, supersetsOf, turnIn } from "../lib/supersets"
import { proposeWarmups } from "../lib/warmupPlan"
import { beats, bestLifts, groupRecord, standingRecords } from "../lib/records"
import { estimateOneRepMax, parseLocalDate } from "../lib/stats"
import { reserveLabel, reserveOf, reserveText, rpeOf } from "../lib/effort"
import { exerciseSessions } from "../lib/exerciseHistory"
import { exerciseNotes } from "../lib/exerciseNotes"
import { goalFor, goalText, isReached, reaches } from "../lib/goals"
import { liftProgress, lighterWorkout } from "../lib/stall"
import { MAX_SECONDS, TIME_STEP, isHeld, isTimed, timedField } from "../lib/timed"
import RecordMark from "./RecordMark"
import SupersetTag from "./SupersetTag"
import { parseRepRange, suggestProgression, WEIGHT_STEP } from "../lib/progression"
import { DEFAULT_REST_SECONDS } from "../lib/restTimer"
import { formatWorkoutDate, workoutCount } from "../lib/format"
import { DEFAULT_PLATES, defaultLoading, exerciseKey, loadingFor } from "../lib/plates"
import { draftRestoredText } from "../lib/workoutDraft"
import { plural, t } from "../lib/i18n.js"

const DEFAULT_REPS = 10
const DEFAULT_SECONDS = 30
const DEFAULT_WEIGHT = { metric: 60, imperial: 135 }

// "6-10" -> "6–10"
const rangeLabel = (range) => parseRepRange(range).join("–")
const MAX_SETS_REPS = 100
const MAX_WEIGHT = 1000
// An imported exercise with more sets than this gets no button for each of them.
const MAX_SET_BUTTONS = 50
const SET_LIMITS = { sets: MAX_SET_BUTTONS, reps: MAX_SETS_REPS, seconds: MAX_SECONDS, weight: MAX_WEIGHT }

// Damaged entries without a number of sets have none to show, and changing the others would drop them.
const hasSetButtons = (entries) => entries.every((ex) => setsIn(ex) >= 1) && setCount(entries) <= MAX_SET_BUTTONS

const newId = () => Date.now() + Math.random()

const isWholeNumberInRange = (value, min, max) => {
  const n = Number(value)
  return value !== "" && Number.isInteger(n) && n >= min && n <= max
}

const repsError = () => t("Opakování musí být celé číslo od 1 do {max}.", { max: MAX_SETS_REPS })
const secondsError = () => t("Čas musí být celé číslo od 1 do {max} sekund.", { max: MAX_SECONDS })
const weightError = (unit) => t("Váha musí být číslo od 0 do {max} {unit} (0 = vlastní váha).", { max: MAX_WEIGHT, unit })

// Returns an error message for the "add exercise" fields, or "" when they are valid.
// The inputs' min/step attributes aren't enforced, because "Přidat cvik" isn't a submit button.
function exerciseError({ name, sets, reps, timed, weight, unit }) {
  if (!name) return t("Vyber nebo zadej název cviku.")
  if (!isWholeNumberInRange(sets, 1, MAX_SETS_REPS)) return t("Série musí být celé číslo od 1 do {max}.", { max: MAX_SETS_REPS })
  if (timed && !isWholeNumberInRange(reps, 1, MAX_SECONDS)) return secondsError()
  if (!timed && !isWholeNumberInRange(reps, 1, MAX_SETS_REPS)) return repsError()
  const w = Number(weight)
  if (weight === "" || !Number.isFinite(w) || w < 0 || w > MAX_WEIGHT) {
    return weightError(unit)
  }
  return ""
}

// The initial* props are only read on mount. To load a different workout,
// the parent remounts the form with a new `key` instead of syncing state in an effect.
// Weights are typed in the chosen unit but always stored in kg.
// onSave(values, hasNewer): hasNewer() says whether the values have changed since.
// saving: a save is on its way. saveError: message from the parent when saving failed; the form stays
// filled in. saveNote: the same for good news (the first version is saved, there are newer changes).
// history: the user's other workouts, for the "Minule" (last time) hint and prefill.
// onOpenExercise(name): shows everything about the chosen exercise (*Historie*).
// goals: loadGoals() in lib/goals.js; the one of the chosen exercise is shown until it is reached.
// notes: exerciseNotes.load(): the note is shown at its exercise, and its rest starts after its sets.
// repRange: "6-10" etc., for the progressive overload suggestion.
// exerciseRepRanges: per-exercise ranges ({ "lateral raise": "12-15" }) that replace repRange for that exercise;
// onRepRangeChange(name, range) saves one ("" = follow repRange again). Without it there is no picker.
// plannedExercises: names to offer as one-tap choices ("Dnešní cviky"), e.g. from today's plan.
// templates: saved workout templates (lib/templates.js) to start from: picking one sets the type and
// offers its exercises instead of plannedExercises, with its numbers as a target. Empty when editing.
// restTimer: from useRestTimer() in the parent, so it keeps running when the dialog closes.
// restSeconds: started automatically after adding an exercise; null = don't.
// bar, plates: for the plate calculator under the weight of plate-loaded exercises (plates in the display unit).
// plateLoading: per-exercise loading chosen by the user ({ "leg press": "barbell" }); onPlateLoadingChange(name, loading)
// saves a new choice (without it, the loading follows the exercise's name and can't be changed).
// initialDone: how many sets of each exercise are ticked off ({ [exercise id]: n }), from a restored draft.
// Ticking is for a new workout only; it is reported to onDraftChange, never to onSave.
// onDraftChange({ date, type, exercises, note, done }): called after each change of those values (not on mount),
// so the parent can keep an unsaved new workout (lib/workoutDraft.js). restoredDraft ({ savedAt }): the
// initial values came from such a draft; the form says so and offers onDiscardDraft.
// focusOnMount: focus the dialog when it mounts (the form after Zahodit).
function WorkoutForm({
  initialDate,
  initialType,
  initialExercises,
  initialNote,
  initialDone,
  units = "metric",
  onSave,
  onCancel,
  isEditing,
  saving = false,
  saveError = "",
  saveNote = "",
  history = [],
  onOpenExercise,
  goals,
  notes,
  repRange = "6-10",
  exerciseRepRanges = {},
  onRepRangeChange,
  plannedExercises = [],
  templates = [],
  restTimer = null,
  restSeconds = null,
  bar = "standard",
  plates,
  plateLoading = {},
  onPlateLoadingChange,
  onDraftChange,
  restoredDraft = null,
  onDiscardDraft,
  focusOnMount = false,
}) {
  const id = useId()
  // After "Zahodit" the form is a new one and the button is gone: the dialog takes the focus.
  const dialogRef = useRef(null)
  useEffect(() => {
    if (focusOnMount) dialogRef.current?.focus()
  }, [focusOnMount])
  const unit = weightUnit(units)

  const [date, setDate] = useState(initialDate || "")
  const [type, setType] = useState(initialType || "push")
  const [exercises, setExercises] = useState(initialExercises || [])

  const [done, setDone] = useState(initialDone || {})
  const [doneMessage, setDoneMessage] = useState("")
  // Decided on mount: a new workout that was saved with newer changes left goes on as an edit in the same form.
  const [tracksSets] = useState(!isEditing)

  const [exerciseName, setExerciseName] = useState("")
  const [sets, setSets] = useState(3)
  const [reps, setReps] = useState(DEFAULT_REPS) // or seconds
  const [timed, setTimed] = useState(false)
  const [weight, setWeight] = useState(DEFAULT_WEIGHT[units] ?? 60)
  const [warmup, setWarmup] = useState(false)

  const [useCustomExercise, setUseCustomExercise] = useState(false)
  const [customExerciseName, setCustomExerciseName] = useState("")

  const [note, setNote] = useState(initialNote || "")
  const [error, setError] = useState("")
  // What is wrong in the open set of an exercise: { [id of the first entry]: message }.
  const [setErrors, setSetErrors] = useState({})
  const [templateId, setTemplateId] = useState("")
  const template = templates.find((t) => String(t.id) === templateId) ?? null

  // Reports the values only when they differ from the last reported ones, starting from the
  // initial ones: opening the form (or a re-run of the effect) writes nothing.
  const lastReported = useRef(null)
  if (lastReported.current === null) lastReported.current = JSON.stringify([date, type, exercises, note, done])
  useEffect(() => {
    if (!onDraftChange) return
    const current = JSON.stringify([date, type, exercises, note, done])
    if (current === lastReported.current) return
    lastReported.current = current
    onDraftChange({ date, type, exercises, note, done })
  }, [date, type, exercises, note, done, onDraftChange])

  const cardRefs = useRef(new Map())
  const latest = useRef(null)
  useEffect(() => {
    latest.current = JSON.stringify([date, type, exercises, note])
  }, [date, type, exercises, note])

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

  const formatEntry = (entry) => formatSets([entry], units)

  // Last time's numbers for the chosen exercise; workouts after this one's date don't count.
  const findLast = (name) => lastPerformance(history, name, { onOrBefore: date })
  const currentName = useCustomExercise ? customExerciseName.trim() : exerciseName
  // These read the whole log, and the note or a weight typed in the form doesn't change them.
  const last = useMemo(() => lastPerformance(history, currentName, { onOrBefore: date }), [history, currentName, date])
  // The record to beat: from earlier workouts and what is already in this one.
  const soFar = useMemo(
    () => [{ id: "form", date, exercises }, ...history.filter((w) => !date || w.date <= date)],
    [history, date, exercises],
  )
  const best = useMemo(() => (last ? bestLifts(soFar, currentName) : null), [last, soFar, currentName])
  const typed = { weight: fromDisplayWeight(weight, units), reps: Number(reps), ...timedField({ timed }) }
  const beaten = warmup ? null : beats(typed, best)
  const formRecords = useMemo(() => standingRecords(soFar).get("form"), [soFar])
  const formatKg = (kg) => formatWeight(kg, units)
  // The plate calculator shows for exercises loaded with plates; one hidden by the user keeps
  // its picker, so it can be shown again.
  const loading = loadingFor(currentName, plateLoading)
  const gymPlates = plates ?? DEFAULT_PLATES[units] ?? DEFAULT_PLATES.metric
  const showPlates = Boolean(currentName) && (loading !== "none" || defaultLoading(currentName) !== "none")

  // Next step from last time's working sets, in this exercise's rep range.
  const exerciseRange = repRangeFor(currentName, exerciseRepRanges, repRange)
  const ownRange = exerciseRepRanges[exerciseKey(currentName)] ?? ""
  // Unless the lift is stuck, or the last workout was a lighter one.
  const sessions = useMemo(() => exerciseSessions(history.filter((w) => !date || w.date <= date), currentName), [history, date, currentName])
  const progress = useMemo(() => liftProgress(sessions, { on: parseLocalDate(date) }), [sessions, date])
  const cue = exerciseNotes.find(notes, currentName)?.note
  const goal = goalFor(goals, currentName)
  const goalAhead = goal && !isReached(sessions, goal)
  const working = last && workingSets(last.entries)
  let suggestion = null
  if (working && progress.stalled) suggestion = { ...lighterWorkout(working, units), reason: "stalled" }
  else if (working && progress.lighter) suggestion = { ...workingSets(progress.before), reason: "back" }
  else if (last) suggestion = suggestProgression(working, { repRange: exerciseRange, units })
  const suggestionReason = {
    reps: t("+1 opakování"),
    weight: t("horní hranice {range} → přidej váhu", { range: rangeLabel(exerciseRange) }),
    sets: t("nejdřív všechny série s touhle váhou"),
    bodyweight: t("+1 opakování"),
    time: t("+{n} s", { n: TIME_STEP }),
    stalled: t("{workouts} bez zlepšení, jednou zlehka", { workouts: workoutCount(progress.attempts) }),
    back: t("zpátky po lehčím tréninku"),
    easy: t("minule v rezervě {reps} → přidej váhu", { reps: reserveLabel(working?.reserve ?? 0) }),
    limit: t("minule na doraz, zopakuj to"),
  }[suggestion?.reason]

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

  // An exercise with its own rest starts it even where the general one is off.
  const startRest = (name) => {
    const seconds = exerciseNotes.find(notes, name)?.rest ?? restSeconds
    if (restTimer && seconds) restTimer.start(seconds)
  }

  const handleExerciseSelect = (name) => {
    setExerciseName(name)
    fillInFor(name)
  }

  const handleAddExercise = (e) => {
    e.preventDefault()

    const finalName = useCustomExercise ? customExerciseName.trim() : exerciseName
    const message = exerciseError({ name: finalName, sets, reps, timed, weight, unit })
    setError(message)
    if (message) return

    const newExercise = {
      id: newId(),
      name: finalName,
      ...setFields(Number(sets), warmup),
      reps: Number(reps),
      weight: fromDisplayWeight(weight, units),
      ...timedField({ timed }),
    }

    // In a superset with the one before it when the template has them so, or else the last workout with it.
    const before = groups.at(-1)?.name
    const source = [before, finalName].every((name) => name && templateEntryFor(name)) ? template : lastWorkoutWith(history, finalName, { onOrBefore: date })
    const together = areTogether(groupExercises(source?.exercises), before, finalName)
    setExercises((prev) => {
      const next = [...prev, newExercise]
      const all = groupExercises(next)
      return together && all.at(-1).entries.length === 1 ? joinNext(all, all.length - 2) : next
    })
    if (warmup) {
      // The working sets of the same exercise come next.
      setWarmup(false)
      fillInFor(finalName)
    } else resetExerciseForm()
    startRest(finalName)
  }

  // Entries of one exercise next to each other are one exercise with sets that differ (lib/setLog.js).
  const groups = groupExercises(exercises)
  const doneOf = (group) =>
    Math.min(
      setCount(group.entries),
      group.entries.reduce((sum, ex) => sum + (done[ex.id] ?? 0), 0),
    )
  // Kept under the exercise's first entry, whose id stays when its sets change.
  const setDoneOf = (group, count) =>
    setDone((prev) => {
      const rest = { ...prev }
      for (const ex of group.entries) delete rest[ex.id]
      return count > 0 ? { ...rest, [group.entries[0].id]: count } : rest
    })

  const supersets = supersetsOf(groups)
  const labels = supersetLabels(groups)
  // The working sets of each exercise, all and done; `done` of the group at `at` may be given.
  const workingCounts = (at, doneAt) =>
    groups.map((group, i) => {
      const isWorking = setsOf(group.entries).map((set) => !set.warmup)
      return { done: isWorking.slice(0, i === at ? doneAt : doneOf(group)).filter(Boolean).length, total: isWorking.filter(Boolean).length }
    })
  // Which exercises are to be done now: one in each superset that was started.
  const counts = workingCounts()
  const turns = supersets.filter((run, i) => run?.[0] === i && run.some((at) => doneOf(groups[at]) > 0)).map((run) => turnIn(run, counts))

  const handleSuperset = (at) => {
    const names = { a: groups[at].name, b: groups[at + 1].name }
    const joined = supersets[at]?.includes(at + 1)
    setExercises((prev) => (joined ? splitAfter : joinNext)(groupExercises(prev), at))
    setDoneMessage(joined ? t("{a} a {b} už nejsou superset", names) : t("{a} a {b} jsou superset, pauza je až po obou", names))
  }

  const handleRemoveExercise = (group) => {
    setExercises((prev) => prev.filter((ex) => !group.entries.includes(ex)))
  }

  // A machine is taken, so another exercise comes first. The button moves with its exercise and keeps the focus; at the
  // end of the list it can't go on, and the other one takes it.
  const handleMove = (group, by, button) => {
    setExercises((prev) => moveExercise(prev, group.start, by))
    setDoneMessage(t("{name}: přesunuto na {place}. místo", { name: group.name, place: groups.indexOf(group) + by + 1 }))
    requestAnimationFrame(() => (button.disabled ? (button.nextElementSibling ?? button.previousElementSibling) : button).focus())
  }

  // change: one of the functions of lib/setLog.js that change an exercise's sets.
  const updateSets = (group, change, ...args) => {
    setExercises((prev) => change(prev, group.start, ...args, newId))
    const count = doneOf(group)
    if (count) setDoneOf(group, change === removeSet && args[0] < count ? count - 1 : count)
  }

  // Proposed warm-ups for an exercise that has none, before its first set is ticked off.
  const warmupsFor = (group) => {
    if (group.entries.some((ex) => isWarmup(ex) || isTimed(ex)) || doneOf(group) > 0) return []
    const proposed = proposeWarmups(workingSets(group.entries)?.weight, {
      loading: loadingFor(group.name, plateLoading),
      units,
      bar,
      plates: gymPlates,
    })
    return setCount(group.entries) + proposed.length <= MAX_SET_BUTTONS ? proposed : []
  }

  const handleSetError = (group, message) => {
    setSetErrors((prev) => ({ ...prev, [group.entries[0].id]: message }))
    // The same message from an attempt to save goes with it.
    if (!message) setError((prev) => (prev === repsError() || prev === secondsError() || prev === weightError(unit) ? "" : prev))
  }

  const handleDoneChange = (group, count) => {
    const added = count > doneOf(group)
    setDoneOf(group, count)
    setDoneMessage(t("{name}: hotové série {count} z celkem {all}", { name: group.name, count, all: setCount(group.entries) }))
    if (!added) return
    // In a superset the rest comes after the last exercise of the round. A warm-up isn't part of a round.
    const at = groups.indexOf(group)
    const goesOn = supersets[at] && !setsOf(group.entries)[count - 1]?.warmup && roundGoesOn(supersets[at], workingCounts(at, count), at)
    if (!goesOn) startRest(group.name)
    // On a phone the other exercise can be under the edge of the screen.
    const turn = supersets[at] && turnIn(supersets[at], workingCounts(at, count))
    if (turn != null && turn !== at) {
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      cardRefs.current.get(groups[turn].entries[0].id)?.scrollIntoView?.({ block: "nearest", behavior: calm ? "auto" : "smooth" })
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (saving) return

    const badSet = groups.map((group) => setErrors[group.entries[0].id]).find(Boolean)
    const message = !date ? t("Vyber datum tréninku.") : exercises.length === 0 ? t("Přidej aspoň jeden cvik.") : (badSet ?? "")
    setError(message)
    if (message) return

    const sent = JSON.stringify([date, type, exercises, note])
    onSave({ date, type, exercises, note }, () => latest.current !== sent)
  }

  const filteredExercises = exercisesDb[type] || []

  // The template's entry for an exercise (its target), if the chosen template has it.
  const templateEntryFor = (name) =>
    template?.exercises.find((ex) => ex.name.toLowerCase() === String(name).toLowerCase()) ?? null
  const templateEntry = currentName ? templateEntryFor(currentName) : null
  const chipNames = template ? [...new Set(template.exercises.map((ex) => ex.name))] : plannedExercises

  const pickTemplate = (value) => {
    setTemplateId(value)
    const picked = templates.find((t) => String(t.id) === value)
    if (picked) setType(picked.type)
  }
  const isLogged = (name) => exercises.some((ex) => ex.name.toLowerCase() === name.toLowerCase() && !isWarmup(ex))

  // Picks a planned exercise: from the list when it's there, otherwise as a
  // custom name. Either way last time's numbers are filled in.
  const handlePlannedPick = (name) => {
    setError("")
    if (filteredExercises.includes(name)) {
      setUseCustomExercise(false)
      handleExerciseSelect(name)
      return
    }
    setUseCustomExercise(true)
    setCustomExerciseName(name)
    fillInFor(name)
  }
  const title = isEditing ? t("Upravit trénink") : t("Nový trénink")

  return (
    <div ref={dialogRef} tabIndex={-1} className="dialog" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}>
      <div className="dialog-header">
        <h2 id={`${id}-title`} className="dialog-title">
          {title}
        </h2>
        <button type="button" className="icon-btn" onClick={onCancel} aria-label={t("Zavřít")}>
          <Icon name="close" />
        </button>
      </div>

      {/* noValidate: handleSubmit says what is missing; the browser would also refuse 61 kg for its step of 2.5. */}
      <form id={`${id}-form`} className="dialog-body form" noValidate onSubmit={handleSubmit}>
        {restoredDraft && (
          <div className="alert draft-note">
            <p role="status">{draftRestoredText(restoredDraft.savedAt)}</p>
            {onDiscardDraft && (
              <button type="button" className="btn btn-ghost btn-small" onClick={onDiscardDraft}>
                {t("Zahodit")}
              </button>
            )}
          </div>
        )}
        {templates.length > 0 && (
          <div className="template-pick">
            <div className="field">
              <label className="label" htmlFor={`${id}-template`}>
                {t("Šablona")}
              </label>
              <select
                id={`${id}-template`}
                className="input input-select"
                value={templateId}
                onChange={(e) => pickTemplate(e.target.value)}
              >
                <option value="">{t("Bez šablony")}</option>
                {templates.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.name} ({plural(item.exercises.length, "{n} cvik", "{n} cviky", "{n} cviků")})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        <div className="form-row">
          <DatePicker label={t("Datum")} value={date} onChange={setDate} required />
          <div className="field">
            <label className="label" htmlFor={`${id}-type`}>
              {t("Typ tréninku")}
            </label>
            <select
              id={`${id}-type`}
              className="input input-select"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {WORKOUT_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* No visible heading: the "Přidat cvik" button below already says what this part is for. */}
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

          {cue && <p className="exercise-cue">{cue}</p>}

          {(last || templateEntry) && (
            <div className="last-time" aria-live="polite">
              {templateEntry && (
                <p className="last-time-row">
                  <span>
                    <span className="last-time-label">{t("Šablona {name}:", { name: template.name })}</span> {formatEntry(templateEntry)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => fillIn(templateEntry)}
                    aria-label={t("Použít čísla ze šablony")}
                  >
                    {t("Použít")}
                  </button>
                </p>
              )}
              {last && (
                <p className="last-time-row">
                  <span>
                    <span className="last-time-label">{t("Minule ({date})", { date: formatWorkoutDate(last.date) })}:</span>{" "}
                    {[formatSets(last.entries, units), reserveText(last.entries)].filter(Boolean).join(", ")}
                  </span>
                  <span className="last-time-actions">
                    {onOpenExercise && (
                      <button type="button" className="btn btn-ghost btn-small" aria-haspopup="dialog" onClick={() => onOpenExercise(currentName)}>
                        {t("Historie")}
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost btn-small" onClick={() => applyLast(last)}>
                      {t("Použít")}
                    </button>
                  </span>
                </p>
              )}
              {best && !timed && (
                <p className="last-time-row">
                  {/* Always one line, so the fields below don't move while numbers are typed. */}
                  {beaten === "e1rm" ? (
                    <span>
                      <span className="last-time-label">{t("Rekord 1RM:")}</span> {formatKg(best.e1rm)},{" "}
                      <strong>{t("nově {weight}", { weight: formatKg(estimateOneRepMax(typed.weight, typed.reps)) })}</strong>
                    </span>
                  ) : (
                    <span>
                      <span className="last-time-label">{t("Rekord:")}</span> {formatKg(best.weight)}
                      {beaten ? (
                        <>
                          , <strong>{t("nově {weight}", { weight: formatKg(typed.weight) })}</strong>
                        </>
                      ) : (
                        best.e1rm !== null && <span className="muted"> ({t("odhad 1RM {weight}", { weight: formatKg(best.e1rm) })})</span>
                      )}
                    </span>
                  )}
                </p>
              )}
              {goalAhead && !timed && (
                <p className="last-time-row">
                  <span>
                    <span className="last-time-label">{t("Cíl:")}</span> {goalText(goal, units)}
                    {!warmup && reaches(typed, goal) && (
                      <>
                        , <strong>{t("tímhle ho splníš")}</strong>
                      </>
                    )}
                  </span>
                </p>
              )}
              {suggestion && (
                <p className="last-time-row">
                  <span>
                    <span className="last-time-label">{t("Návrh:")}</span> {formatEntry(suggestion)}{" "}
                    <span className="muted">({suggestionReason})</span>
                  </span>
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => fillIn(suggestion)}>
                    {t("Použít návrh")}
                  </button>
                </p>
              )}
              {suggestion && suggestion.reason !== "bodyweight" && suggestion.reason !== "time" && onRepRangeChange && (
                <p className="last-time-row">
                  <label className="last-time-label" htmlFor={`${id}-rep-range`}>
                    {t("Rozsah pro tento cvik")}
                  </label>
                  <select
                    id={`${id}-rep-range`}
                    className="input input-select input-compact"
                    value={ownRange}
                    onChange={(e) => onRepRangeChange(currentName, e.target.value)}
                  >
                    <option value="">{t("Obecný ({range})", { range: rangeLabel(repRange) })}</option>
                    {OPTIONS.repRange.map((range) => (
                      <option key={range} value={range}>
                        {rangeLabel(range)}
                      </option>
                    ))}
                  </select>
                </p>
              )}
            </div>
          )}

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

        <section aria-label={t("Cviky v tréninku")}>
          <h3 className="subcard-title">{t("Cviky v tréninku")} ({groups.length})</h3>
          {exercises.length === 0 ? (
            <p className="empty">{t("Zatím žádný cvik.")}</p>
          ) : (
            <ul className="form-exercises">
              {groups.map((group, place) => {
                const sets = setsOf(group.entries)
                const lastWorking = sets.findLastIndex((set) => !set.warmup)
                const warmups = warmupsFor(group)
                const next = groups[place + 1]
                const joined = supersets[place]?.includes(place + 1)
                return (
                <Fragment key={group.entries[0].id}>
                <li
                  ref={(el) => {
                    const key = group.entries[0].id
                    if (el) cardRefs.current.set(key, el)
                    else cardRefs.current.delete(key)
                  }}
                  className={supersets[place] ? "in-superset" : undefined}
                >
                  <div>
                    <div className="exercise-name">
                      <SupersetTag label={labels[place]} />
                      {group.name}
                      {tracksSets && turns.includes(place) && <span className="superset-turn"> {t("na řadě")}</span>}
                      <RecordMark kind={groupRecord(formRecords, group)} />
                    </div>
                    <ExerciseSets className="muted small" entries={group.entries} units={units} />
                  </div>
                  {groups.length > 1 && (
                    <span className="move-exercise">
                    {[-1, 1].map((by) => (
                      <button
                        key={by}
                        type="button"
                        className="icon-btn"
                        disabled={place + by < 0 || place + by >= groups.length}
                        onClick={(e) => handleMove(group, by, e.currentTarget)}
                        aria-label={by < 0 ? t("Posunout výš: {name}", { name: group.name }) : t("Posunout níž: {name}", { name: group.name })}
                      >
                        <Icon name={by < 0 ? "chevronUp" : "chevronDown"} size={18} />
                      </button>
                    ))}
                    </span>
                  )}
                  <button
                    type="button"
                    className="icon-btn icon-btn-danger"
                    onClick={() => handleRemoveExercise(group)}
                    aria-label={t("Odebrat {name}", { name: group.name })}
                  >
                    <Icon name="trash" size={18} />
                  </button>
                  {hasSetButtons(group.entries) && (
                    <SetList
                      name={group.name}
                      sets={sets}
                      done={tracksSets ? doneOf(group) : null}
                      units={units}
                      unit={unit}
                      weightStep={WEIGHT_STEP[units] ?? 2.5}
                      limits={SET_LIMITS}
                      errors={{ reps: repsError(), seconds: secondsError(), weight: weightError(unit) }}
                      onError={(message) => handleSetError(group, message)}
                      onChange={(i, values) => updateSets(group, changeSet, i, values)}
                      onRepeat={(i) => updateSets(group, repeatSet, i)}
                      onAdd={() => updateSets(group, addSet)}
                      onRemove={(i) => updateSets(group, removeSet, i)}
                      onWarmUp={warmups.length ? () => updateSets(group, addWarmups, warmups) : null}
                    />
                  )}
                  {tracksSets && (
                    <SetTracker
                      name={group.name}
                      sets={setCount(group.entries)}
                      done={doneOf(group)}
                      next={doneOf(group) < sets.length ? setTitle(sets, doneOf(group)) : ""}
                      onChange={(count) => handleDoneChange(group, count)}
                    />
                  )}
                  {/* The last set tells the most, and right after it is when one knows. */}
                  {tracksSets && lastWorking >= 0 && !isTimed(sets[lastWorking]) && doneOf(group) >= sets.length && hasSetButtons(group.entries) && (
                    <ReservePicker
                      title={t("Kolik opakování ještě zbývalo?")}
                      label={t("Kolik opakování ještě zbývalo v poslední sérii, {name}", { name: group.name })}
                      value={reserveOf(sets[lastWorking])}
                      onChange={(reserve) => updateSets(group, changeSet, lastWorking, { rpe: reserve === null ? undefined : rpeOf(reserve) })}
                    />
                  )}
                </li>
                {next && (
                  <li className={`superset-link ${joined ? "is-joined" : ""}`}>
                    <button
                      type="button"
                      onClick={() => handleSuperset(place)}
                      aria-label={
                        joined
                          ? t("Rozpojit superset: {a} a {b}", { a: group.name, b: next.name })
                          : t("Spojit do supersetu: {a} a {b}", { a: group.name, b: next.name })
                      }
                    >
                      {joined ? t("Rozpojit superset") : t("Spojit do supersetu")}
                    </button>
                  </li>
                )}
                </Fragment>
                )
              })}
            </ul>
          )}
          <p className="visually-hidden" aria-live="polite">
            {doneMessage}
          </p>
        </section>

        <div className="field">
          <label className="label" htmlFor={`${id}-note`}>
            {t("Poznámka")}
          </label>
          <textarea
            id={`${id}-note`}
            className="input"
            rows={3}
            placeholder={t("Jak ses cítil, RPE, poznámky k výkonu…")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </form>

      {(error || saveError) && (
        <p className="alert alert-error dialog-error" role="alert">
          {error || saveError}
        </p>
      )}

      {!error && !saveError && saveNote && (
        <p className="alert dialog-error" role="status">
          {saveNote}
        </p>
      )}

      <footer className="dialog-footer">
        {restTimer && (
          <div className="dialog-footer-start">
            <RestTimer timer={restTimer} defaultSeconds={restSeconds ?? DEFAULT_REST_SECONDS} />
          </div>
        )}
        {/* Hidden on phones, where the × in the header does the same and the row is needed for the timer. */}
        <button type="button" className="btn btn-ghost dialog-cancel" onClick={onCancel}>
          {t("Zrušit")}
        </button>
        {/* aria-disabled, not disabled: the focus stays on it. */}
        <button type="submit" form={`${id}-form`} className="btn btn-primary" aria-disabled={saving || undefined}>
          {saving ? t("Ukládám…") : isEditing ? t("Uložit změny") : t("Uložit trénink")}
        </button>
      </footer>
    </div>
  )
}

export default WorkoutForm
