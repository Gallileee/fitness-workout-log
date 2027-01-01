// src/components/WorkoutList.jsx
import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"
import { workoutVolume } from "../lib/stats"
import { formatWeight } from "../lib/preferences"
import { formatWorkoutDate } from "../lib/format"
import { workoutTypeLabel } from "../lib/workoutTypes"
import ExerciseName from "./ExerciseName"
import ExerciseSets from "./ExerciseSets"
import RecordMark from "./RecordMark"
import SupersetTag from "./SupersetTag"
import { groupRecord } from "../lib/records"
import { groupExercises } from "../lib/setLog"
import { supersetLabels } from "../lib/supersets"
import { readableWorkout } from "../lib/readable"
import { queueMark } from "../lib/pendingChanges"
import { findTemplate, templateNameError, MAX_TEMPLATE_NAME } from "../lib/templates"
import { t } from "../lib/i18n.js"

// onDelete(id) may return a promise: the card shows "Mažu…" until it settles, and if it
// rejects, the error message stays in the card (the workout is still there).
// A workout with changes waiting in the browser (lib/pendingChanges.js) has `pending` (a new one) or
// `change` ("edit" | "delete"), and maybe `refusal` (why the server refused it) or `conflict`.
// onDelete resolving to false means the deletion waits, so the card stays.
// onUndo(id): takes back a waiting deletion or a refused edit.
// onResolve(id, "mine" | "theirs"): which of two versions to keep.
// `pageSize`: how many workouts to show at first; *Zobrazit další* adds as many again,
// so the page stays short without a scroll area inside the card.
// records: which entries hold a personal record (standingRecords in lib/records.js).
// onSaveTemplate(workout, name): when given, a bookmark button saves the workout as a
// template; it may return a promise (an error stays in the card). templates: the saved
// ones, to say when a name replaces one.
// onOpenExercise(name): when given, the names of exercises open their history.
// The inline form for a template's name.
function TemplateForm({ form, replaces, onName, onSubmit, onCancel }) {
  const inputId = `template-name-${String(form.id)}`
  // While saving, the field and buttons are disabled, so the focused one loses the focus.
  // After a failure the field takes it back: Escape (handled by the form) and a new name work.
  const inputRef = useRef(null)
  useEffect(() => {
    if (form.error) inputRef.current?.focus()
  }, [form.error])
  return (
    <form
      className="template-save"
      aria-label={t("Uložit jako šablonu")}
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          onCancel()
        }
      }}
    >
      <label className="label" htmlFor={inputId}>
        {t("Název šablony")}
      </label>
      <div className="template-save-row">
        <input
          ref={inputRef}
          id={inputId}
          className="input"
          value={form.name}
          maxLength={MAX_TEMPLATE_NAME}
          onChange={(e) => onName(e.target.value)}
          disabled={form.busy}
          autoFocus
        />
        <button type="submit" className="btn btn-primary btn-small" disabled={form.busy}>
          {form.busy ? t("Ukládám…") : t("Uložit")}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel} disabled={form.busy}>
          {t("Zrušit")}
        </button>
      </div>
      {replaces && !form.error && <p className="muted small">{t("Přepíše šablonu „{replaces}“.", { replaces })}</p>}
      {form.error && (
        <p className="alert alert-error" role="alert">
          {form.error}
        </p>
      )}
    </form>
  )
}

function ExerciseList({ workout, units, records, onOpenExercise }) {
  const groups = groupExercises(workout.exercises)
  const supersets = supersetLabels(groups)
  return (
    <ul className="exercise-list">
      {groups.map((group, i) => (
        <li key={group.entries[0].id ?? group.start}>
          <span className="exercise-name">
            <SupersetTag label={supersets[i]} />
            <ExerciseName name={group.name} onOpen={onOpenExercise} />
            <RecordMark kind={groupRecord(records, group)} />
          </span>
          <ExerciseSets className="exercise-sets" entries={group.entries} units={units} />
        </li>
      ))}
    </ul>
  )
}

// The workout changed somewhere else while this change waited: both versions, and a choice.
// The card itself shows this device's version.
function Conflict({ workout, units, onResolve }) {
  const { local, returned } = workout.conflict
  const theirs = workout.conflict.theirs && readableWorkout(workout.conflict.theirs)
  const deleting = workout.change === "delete"
  let text
  let mine = t("Nechat tuhle")
  let other = local ? t("Nechat tu z jiné záložky") : t("Nechat tu z účtu")
  if (!theirs) {
    text = local
      ? t("Trénink se mezitím v jiné záložce smazal. Tahle úprava se zatím neuložila.")
      : t("Trénink se mezitím jinde smazal. Tahle úprava se zatím neuložila.")
    mine = t("Uložit ho znovu")
    other = t("Zahodit úpravu")
  } else if (deleting) {
    if (returned) text = t("Trénink byl smazaný, ale opožděné odeslání ho do účtu nejspíš vrátilo:")
    else if (local) text = t("Trénink se má smazat, ale mezitím se v jiné záložce změnil:")
    else text = t("Trénink se má smazat, ale mezitím se jinde změnil:")
    mine = t("Přesto smazat")
    other = t("Nemazat")
  } else {
    text = local
      ? t("Trénink se mezitím v jiné záložce změnil. Tahle karta ukazuje tvoji úpravu, druhá verze je:")
      : t("Trénink se mezitím jinde změnil. Tahle karta ukazuje tvoji úpravu, druhá verze je:")
  }
  return (
    <div className="workout-conflict" role="group" aria-label={t("Dvě verze tréninku")}>
      <p>{text}</p>
      {theirs && (
        <div className="workout-conflict-other">
          <div className="workout-meta">
            <span className="workout-date">{formatWorkoutDate(theirs.date)}</span>
            <span className={`pill pill-${theirs.type || "other"}`}>{workoutTypeLabel(theirs.type)}</span>
          </div>
          <ExerciseList workout={theirs} units={units} />
          {theirs.note && <p className="workout-note">{theirs.note}</p>}
        </div>
      )}
      <div className="workout-conflict-actions">
        <button type="button" className="btn btn-secondary btn-small" onClick={() => onResolve("theirs")}>
          {other}
        </button>
        <button type="button" className={`btn btn-small ${deleting ? "btn-danger" : "btn-primary"}`} onClick={() => onResolve("mine")}>
          {mine}
        </button>
      </div>
    </div>
  )
}

// returnFocusTo marker: the list became empty, focus its empty text.
const EMPTY = Symbol("empty")

function WorkoutList({
  workouts,
  records,
  units,
  onEdit,
  onDelete,
  onUndo,
  onResolve,
  onSaveTemplate,
  onOpenExercise,
  templates = [],
  emptyText = t("Zatím žádné tréninky."),
  pageSize = Infinity,
}) {
  const all = Array.isArray(workouts) ? workouts : []
  const [shown, setShown] = useState(pageSize)
  const list = all.slice(0, shown)
  const hidden = all.length - list.length
  const weight = (kg, decimals = 1) => formatWeight(kg, units, { decimals })

  // Deleting is two steps inside the card: the trash button asks, "Smazat" deletes.
  const [confirmId, setConfirmId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [errors, setErrors] = useState({})
  const cancelRef = useRef(null)
  const trashRefs = useRef(new Map())
  const cardRefs = useRef(new Map())
  const returnFocusTo = useRef(null)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const emptyRef = useRef(null)

  // Saving as a template, also inside the card: { id, name, busy, error } while open,
  // and a short note in the card once it's saved.
  const [templateForm, setTemplateForm] = useState(null)
  const [templateSaved, setTemplateSaved] = useState(null) // { id, name }
  const bookmarkRefs = useRef(new Map())

  const openTemplateForm = (w) => {
    setTemplateSaved(null)
    setTemplateForm({ id: w.id, name: workoutTypeLabel(w.type), busy: false, error: "" })
  }

  const closeTemplateForm = () => {
    const id = templateForm?.id
    setTemplateForm(null)
    if (id != null) requestAnimationFrame(() => bookmarkRefs.current.get(id)?.focus())
  }

  const submitTemplate = async (w) => {
    const message = templateNameError(templateForm.name)
    if (message) {
      setTemplateForm((f) => ({ ...f, error: message }))
      return
    }
    setTemplateForm((f) => ({ ...f, busy: true, error: "" }))
    try {
      const saved = await onSaveTemplate(w, templateForm.name.trim())
      if (!mounted.current) return
      setTemplateForm(null)
      setTemplateSaved({ id: w.id, name: saved?.name ?? templateForm.name.trim() })
      // The form is gone; the focus goes back to the bookmark button, next to the note.
      requestAnimationFrame(() => bookmarkRefs.current.get(w.id)?.focus())
    } catch (err) {
      if (mounted.current) {
        setTemplateForm((f) => f && { ...f, busy: false, error: t("Šablonu se nepodařilo uložit: ") + (err?.message || t("neznámá chyba")) })
      }
    }
  }

  // Focus "Zrušit" when asking (the safe choice), and the trash button again after cancelling
  // or after a failed delete (once it is enabled again). After a delete, the next workout's
  // trash button (or the previous one's, or the empty list), so the keyboard focus isn't lost.
  useEffect(() => {
    if (confirmId != null) {
      cancelRef.current?.focus()
    } else if (busyId == null && returnFocusTo.current != null) {
      const target = returnFocusTo.current
      returnFocusTo.current = null
      if (target === EMPTY) emptyRef.current?.focus()
      else trashRefs.current.get(target)?.focus()
    }
  }, [confirmId, busyId])

  const ask = (id) => {
    setErrors((prev) => withoutKey(prev, id))
    setConfirmId(id)
  }

  const cancel = () => {
    returnFocusTo.current = confirmId
    setConfirmId(null)
  }

  const confirmDelete = async (id) => {
    // Where the focus goes once the card is gone: the next card, else the previous one.
    const index = list.findIndex((w) => w.id === id)
    const neighbour = list[index + 1] ?? list[index - 1]
    setConfirmId(null)
    setBusyId(id)
    try {
      const undo = list[index]?.change === "edit" && list[index].refusal
      const stays = (await (undo ? onUndo : onDelete)(id)) === false || undo
      if (mounted.current) returnFocusTo.current = stays ? id : neighbour ? neighbour.id : EMPTY
    } catch (err) {
      if (mounted.current) {
        setErrors((prev) => ({ ...prev, [id]: t("Nepovedlo se smazat trénink: ") + (err?.message || t("neznámá chyba")) }))
        returnFocusTo.current = id
      }
    } finally {
      if (mounted.current) setBusyId((current) => (current === id ? null : current))
    }
  }

  // The buttons of the card change with it, so the focus goes to the card itself.
  const settle = async (id, action) => {
    await action
    requestAnimationFrame(() => cardRefs.current.get(id)?.focus())
  }

  if (all.length === 0) {
    return (
      <p className="empty" ref={emptyRef} tabIndex={-1}>
        {emptyText}
      </p>
    )
  }

  return (
    <ul className="workout-list">
      {list.map((w) => {
        const asking = confirmId === w.id
        const busy = busyId === w.id
        const date = formatWorkoutDate(w.date, { withYear: true })
        return (
          <li
            key={w.id}
            ref={(el) => {
              if (el) cardRefs.current.set(w.id, el)
              else cardRefs.current.delete(w.id)
            }}
            tabIndex={-1}
            className={`workout-card${asking || busy ? " is-deleting" : ""}${w.change === "delete" ? " is-leaving" : ""}`}
          >
            <div className="workout-head">
              <div className="workout-meta">
                <span className="workout-date">{formatWorkoutDate(w.date)}</span>
                <span className={`pill pill-${w.type || "other"}`}>{workoutTypeLabel(w.type)}</span>
                {queueMark(w) && <span className="workout-pending">{queueMark(w)}</span>}
              </div>
              {w.change === "delete" && !w.conflict && (
                <button
                  ref={(el) => {
                    if (el) trashRefs.current.set(w.id, el)
                    else trashRefs.current.delete(w.id)
                  }}
                  className="btn btn-ghost btn-small"
                  type="button"
                  onClick={() => settle(w.id, onUndo(w.id))}
                  aria-label={t("Nemazat trénink {date}", { date })}
                >
                  {t("Nemazat")}
                </button>
              )}
              {w.change !== "delete" && !w.conflict && <div className="workout-actions">
                {onSaveTemplate && !w.pending && (w.exercises || []).length > 0 && (
                  <button
                    ref={(el) => {
                      if (el) bookmarkRefs.current.set(w.id, el)
                      else bookmarkRefs.current.delete(w.id)
                    }}
                    className="icon-btn"
                    type="button"
                    onClick={() => openTemplateForm(w)}
                    aria-label={t("Uložit trénink {date} jako šablonu", { date })}
                    aria-expanded={templateForm?.id === w.id}
                    title={t("Uložit jako šablonu")}
                    disabled={busy}
                  >
                    <Icon name="bookmark" size={18} />
                  </button>
                )}
                <button
                  className="icon-btn"
                  type="button"
                  onClick={() => onEdit(w.id)}
                  aria-label={t("Upravit trénink {date}", { date })}
                  title={t("Upravit")}
                  disabled={busy}
                >
                  <Icon name="edit" size={18} />
                </button>
                {/* A refused one goes away for good, or back to the account's version. */}
                <button
                  ref={(el) => {
                    if (el) trashRefs.current.set(w.id, el)
                    else trashRefs.current.delete(w.id)
                  }}
                  className={w.refusal ? "btn btn-ghost btn-small" : "icon-btn icon-btn-danger"}
                  type="button"
                  onClick={() => ask(w.id)}
                  aria-label={
                    w.refusal
                      ? w.change
                        ? t("Zahodit úpravu tréninku {date}", { date })
                        : t("Zahodit trénink {date}", { date })
                      : t("Smazat trénink {date}", { date })
                  }
                  aria-expanded={asking}
                  title={w.refusal ? undefined : t("Smazat")}
                  disabled={busy || asking}
                >
                  {w.refusal ? t("Zahodit") : <Icon name="trash" size={18} />}
                </button>
              </div>}
            </div>

            {w.refusal && !w.conflict && <p className="alert alert-error workout-error">{t("Důvod: {reason}", { reason: w.refusal })}</p>}
            {w.conflict && <Conflict workout={w} units={units} onResolve={(keep) => settle(w.id, onResolve(w.id, keep))} />}

            {asking && (
              <div
                className="delete-confirm"
                role="group"
                aria-label={t("Potvrzení smazání")}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation()
                    cancel()
                  }
                }}
              >
                <span className="delete-confirm-text">
                  {w.refusal && w.change
                    ? t("Zahodit úpravu? Trénink zůstane, jak byl předtím.")
                    : w.pending
                      ? t("Zahodit trénink? Je jen v tomhle prohlížeči. Nejde to vrátit.")
                      : t("Smazat celý trénink? Nejde to vrátit.")}
                </span>
                <div className="delete-confirm-actions">
                  <button ref={cancelRef} className="btn btn-ghost btn-small" type="button" onClick={cancel}>
                    {t("Zrušit")}
                  </button>
                  <button className="btn btn-danger btn-small" type="button" onClick={() => confirmDelete(w.id)}>
                    {w.refusal || w.pending ? t("Zahodit") : t("Smazat")}
                  </button>
                </div>
              </div>
            )}

            {templateForm?.id === w.id && (
              <TemplateForm
                form={templateForm}
                replaces={findTemplate(templates, templateForm.name)?.name}
                onName={(name) => setTemplateForm((f) => ({ ...f, name, error: "" }))}
                onSubmit={() => submitTemplate(w)}
                onCancel={closeTemplateForm}
              />
            )}

            {templateSaved?.id === w.id && (
              <p className="muted small template-saved" role="status">
                {t("Uloženo jako šablona „{name}“. Najdeš ji v novém tréninku.", { name: templateSaved.name })}
              </p>
            )}

            {busy && (
              <p className="muted small" role="status">
                {t("Mažu…")}
              </p>
            )}

            {errors[w.id] && (
              <p className="alert alert-error workout-error" role="alert">
                {errors[w.id]}
              </p>
            )}

            <ExerciseList workout={w} units={units} records={records?.get(w.id)} onOpenExercise={onOpenExercise} />

            <div className="workout-foot">
              {w.note ? <p className="workout-note">{w.note}</p> : <span />}
              <span className="workout-volume">{weight(workoutVolume(w), 0)}</span>
            </div>
          </li>
        )
      })}
      {hidden > 0 && (
        <li className="workout-more">
          <button type="button" className="btn btn-secondary" onClick={() => setShown((n) => n + pageSize)}>
            {t("Zobrazit další ({next} z {hidden})", { next: Math.min(hidden, pageSize), hidden })}
          </button>
        </li>
      )}
    </ul>
  )
}

function withoutKey(obj, key) {
  if (!(key in obj)) return obj
  const next = { ...obj }
  delete next[key]
  return next
}

export default WorkoutList
