// src/components/WorkoutForm.jsx
import { useEffect, useId, useMemo, useRef, useState } from "react"
import DatePicker from "./DatePicker.jsx"
import RestTimer from "./RestTimer"
import Icon from "./Icon"
import AddExercise from "./AddExercise"
import FormExercises from "./FormExercises"
import { WORKOUT_TYPES } from "../lib/workoutTypes"
import { weightUnit } from "../lib/preferences"
import { lastWorkoutWith } from "../lib/history"
import { groupExercises } from "../lib/setLog"
import { areTogether, joinNext } from "../lib/supersets"
import { standingRecords } from "../lib/records"
import { exerciseNotes } from "../lib/exerciseNotes"
import { DEFAULT_REST_SECONDS } from "../lib/restTimer"
import { DEFAULT_PLATES } from "../lib/plates"
import { draftRestoredText } from "../lib/workoutDraft"
import { plural, t } from "../lib/i18n.js"
import { isSetError } from "../lib/exerciseFields"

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
  // Decided on mount: a new workout that was saved with newer changes left goes on as an edit in the same form.
  const [tracksSets] = useState(!isEditing)

  const [note, setNote] = useState(initialNote || "")
  const [error, setError] = useState("")
  // What is wrong in the open set of an exercise: { [id of the first entry]: message }.
  const [setErrors, setSetErrors] = useState({})
  const [templateId, setTemplateId] = useState("")
  const template = templates.find((t) => String(t.id) === templateId) ?? null

  // The template's entry for an exercise (its target), if the chosen template has it.
  const templateEntryFor = (name) =>
    template?.exercises.find((ex) => ex.name.toLowerCase() === String(name).toLowerCase()) ?? null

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

  const latest = useRef(null)
  useEffect(() => {
    latest.current = JSON.stringify([date, type, exercises, note])
  }, [date, type, exercises, note])

  // The record to beat: from earlier workouts and what is already in this one.
  const soFar = useMemo(
    () => [{ id: "form", date, exercises }, ...history.filter((w) => !date || w.date <= date)],
    [history, date, exercises],
  )
  const gymPlates = plates ?? DEFAULT_PLATES[units] ?? DEFAULT_PLATES.metric
  const formRecords = useMemo(() => standingRecords(soFar).get("form"), [soFar])
  // An exercise with its own rest starts it even where the general one is off.
  const startRest = (name) => {
    const seconds = exerciseNotes.find(notes, name)?.rest ?? restSeconds
    if (restTimer && seconds) restTimer.start(seconds)
  }

  // `list` with one more exercise: in a superset with the one before it when the template has them so, or else the last
  // workout with it.
  const withAdded = (list, entry) => {
    const next = [...list, entry]
    const all = groupExercises(next)
    const before = all.at(-2)?.name
    if (!before || all.at(-1).entries.length > 1) return next
    const source = [before, entry.name].every(templateEntryFor) ? template : lastWorkoutWith(history, entry.name, { onOrBefore: date })
    return areTogether(groupExercises(source?.exercises), before, entry.name) ? joinNext(all, all.length - 2) : next
  }

  const handleAdd = (entry) => {
    setExercises((prev) => withAdded(prev, entry))
    startRest(entry.name)
  }

  // Before the workout, so no rest starts. The button is gone after it; the first set is what comes next.
  const handleAddAll = (entries) => {
    setExercises((prev) => entries.reduce(withAdded, prev))
    requestAnimationFrame(() => {
      const find = (what) => dialogRef.current?.querySelector(`.form-exercises ${what}`)
      ;(find(".set-tracker-next") ?? find("[data-set]"))?.focus()
    })
  }

  const handleSetError = (group, message) => {
    setSetErrors((prev) => ({ ...prev, [group.entries[0].id]: message }))
    // The same message from an attempt to save goes with it.
    if (!message) setError((prev) => (isSetError(prev, unit) ? "" : prev))
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (saving) return

    const badSet = groupExercises(exercises).map((group) => setErrors[group.entries[0].id]).find(Boolean)
    const message = !date ? t("Vyber datum tréninku.") : exercises.length === 0 ? t("Přidej aspoň jeden cvik.") : (badSet ?? "")
    setError(message)
    if (message) return

    const sent = JSON.stringify([date, type, exercises, note])
    onSave({ date, type, exercises, note }, () => latest.current !== sent)
  }

  const pickTemplate = (value) => {
    setTemplateId(value)
    const picked = templates.find((t) => String(t.id) === value)
    if (picked) setType(picked.type)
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

        <AddExercise
          type={type}
          date={date}
          exercises={exercises}
          soFar={soFar}
          history={history}
          units={units}
          template={template}
          templateEntryFor={templateEntryFor}
          plannedExercises={plannedExercises}
          goals={goals}
          notes={notes}
          repRange={repRange}
          exerciseRepRanges={exerciseRepRanges}
          onRepRangeChange={onRepRangeChange}
          onOpenExercise={onOpenExercise}
          bar={bar}
          gymPlates={gymPlates}
          plateLoading={plateLoading}
          onPlateLoadingChange={onPlateLoadingChange}
          onAdd={handleAdd}
          onAddAll={handleAddAll}
          onError={setError}
        />

        <FormExercises
          exercises={exercises}
          done={done}
          tracksSets={tracksSets}
          records={formRecords}
          units={units}
          bar={bar}
          gymPlates={gymPlates}
          plateLoading={plateLoading}
          onChange={setExercises}
          onDoneChange={setDone}
          onSetDone={startRest}
          onHoldStart={restTimer?.stop}
          onSetError={handleSetError}
        />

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
