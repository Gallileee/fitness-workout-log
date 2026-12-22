// src/components/WorkoutList.jsx
import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"
import { workoutVolume } from "../lib/stats"
import { formatWeight } from "../lib/preferences"
import { formatWorkoutDate } from "../lib/format"
import { workoutTypeLabel } from "../lib/workoutTypes"
import { findTemplate, templateNameError, MAX_TEMPLATE_NAME } from "../lib/templates"

// onDelete(id) may return a promise: the card shows "Mažu…" until it settles, and if it
// rejects, the error message stays in the card (the workout is still there).
// onDiscard(id): the same for a queued workout the server refused (`refusal`: why).
// `pageSize`: how many workouts to show at first; *Zobrazit další* adds as many again,
// so the page stays short without a scroll area inside the card.
// onSaveTemplate(workout, name): when given, a bookmark button saves the workout as a
// template; it may return a promise (an error stays in the card). templates: the saved
// ones, to say when a name replaces one.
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
      aria-label="Uložit jako šablonu"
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
        Název šablony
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
          {form.busy ? "Ukládám…" : "Uložit"}
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel} disabled={form.busy}>
          Zrušit
        </button>
      </div>
      {replaces && !form.error && <p className="muted small">Přepíše šablonu „{replaces}“.</p>}
      {form.error && (
        <p className="alert alert-error" role="alert">
          {form.error}
        </p>
      )}
    </form>
  )
}

// returnFocusTo marker: the list became empty, focus its empty text.
const EMPTY = Symbol("empty")

function WorkoutList({
  workouts,
  units,
  onEdit,
  onDelete,
  onDiscard,
  onSaveTemplate,
  templates = [],
  emptyText = "Zatím žádné tréninky.",
  pageSize = Infinity,
}) {
  const all = Array.isArray(workouts) ? workouts : []
  const [shown, setShown] = useState(pageSize)
  const list = all.slice(0, shown)
  const hidden = all.length - list.length
  const weight = (kg, decimals = 1) => formatWeight(kg, units, { decimals, locale: "cs-CZ" })

  // Deleting is two steps inside the card: the trash button asks, "Smazat" deletes.
  const [confirmId, setConfirmId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [errors, setErrors] = useState({})
  const cancelRef = useRef(null)
  const trashRefs = useRef(new Map())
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
        setTemplateForm((f) => f && { ...f, busy: false, error: `Šablonu se nepodařilo uložit: ${err?.message || "neznámá chyba"}` })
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
      await (list[index]?.pending ? onDiscard : onDelete)(id)
      if (mounted.current) returnFocusTo.current = neighbour ? neighbour.id : EMPTY
    } catch (err) {
      if (mounted.current) {
        setErrors((prev) => ({ ...prev, [id]: `Nepovedlo se smazat trénink: ${err?.message || "neznámá chyba"}` }))
        returnFocusTo.current = id
      }
    } finally {
      if (mounted.current) setBusyId((current) => (current === id ? null : current))
    }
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
        return (
          <li key={w.id} className={`workout-card${asking || busy ? " is-deleting" : ""}`}>
            <div className="workout-head">
              <div className="workout-meta">
                <span className="workout-date">{formatWorkoutDate(w.date)}</span>
                <span className={`pill pill-${w.type || "other"}`}>{workoutTypeLabel(w.type)}</span>
                {w.pending && <span className="workout-pending">{w.refusal ? "Server ho odmítl" : "Čeká na připojení"}</span>}
              </div>
              {/* A queued workout isn't in the database yet: nothing to edit, delete or copy.
                  One the server refused can be thrown away; the others will be sent. */}
              {w.pending && w.refusal && onDiscard && (
                <button
                  ref={(el) => {
                    if (el) trashRefs.current.set(w.id, el)
                    else trashRefs.current.delete(w.id)
                  }}
                  className="btn btn-ghost btn-small"
                  type="button"
                  onClick={() => ask(w.id)}
                  aria-label={`Zahodit trénink ${formatWorkoutDate(w.date, { withYear: true })}`}
                  aria-expanded={asking}
                  disabled={busy || asking}
                >
                  Zahodit
                </button>
              )}
              {!w.pending && <div className="workout-actions">
                {onSaveTemplate && (w.exercises || []).length > 0 && (
                  <button
                    ref={(el) => {
                      if (el) bookmarkRefs.current.set(w.id, el)
                      else bookmarkRefs.current.delete(w.id)
                    }}
                    className="icon-btn"
                    type="button"
                    onClick={() => openTemplateForm(w)}
                    aria-label={`Uložit trénink ${formatWorkoutDate(w.date, { withYear: true })} jako šablonu`}
                    aria-expanded={templateForm?.id === w.id}
                    title="Uložit jako šablonu"
                    disabled={busy}
                  >
                    <Icon name="bookmark" size={18} />
                  </button>
                )}
                <button
                  className="icon-btn"
                  type="button"
                  onClick={() => onEdit(w.id)}
                  aria-label={`Upravit trénink ${formatWorkoutDate(w.date, { withYear: true })}`}
                  title="Upravit"
                  disabled={busy}
                >
                  <Icon name="edit" size={18} />
                </button>
                <button
                  ref={(el) => {
                    if (el) trashRefs.current.set(w.id, el)
                    else trashRefs.current.delete(w.id)
                  }}
                  className="icon-btn icon-btn-danger"
                  type="button"
                  onClick={() => ask(w.id)}
                  aria-label={`Smazat trénink ${formatWorkoutDate(w.date, { withYear: true })}`}
                  aria-expanded={asking}
                  title="Smazat"
                  disabled={busy || asking}
                >
                  <Icon name="trash" size={18} />
                </button>
              </div>}
            </div>

            {w.pending && w.refusal && (
              <p className="alert alert-error workout-error">Důvod: {w.refusal}</p>
            )}

            {asking && (
              <div
                className="delete-confirm"
                role="group"
                aria-label="Potvrzení smazání"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation()
                    cancel()
                  }
                }}
              >
                <span className="delete-confirm-text">
                  {w.pending ? "Zahodit trénink? Je jen v tomhle prohlížeči." : "Smazat celý trénink?"} Nejde to vrátit.
                </span>
                <div className="delete-confirm-actions">
                  <button ref={cancelRef} className="btn btn-ghost btn-small" type="button" onClick={cancel}>
                    Zrušit
                  </button>
                  <button className="btn btn-danger btn-small" type="button" onClick={() => confirmDelete(w.id)}>
                    {w.pending ? "Zahodit" : "Smazat"}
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
                Uloženo jako šablona „{templateSaved.name}“. Najdeš ji v novém tréninku.
              </p>
            )}

            {busy && (
              <p className="muted small" role="status">
                Mažu…
              </p>
            )}

            {errors[w.id] && (
              <p className="alert alert-error workout-error" role="alert">
                {errors[w.id]}
              </p>
            )}

            <ul className="exercise-list">
              {(w.exercises || []).map((ex) => (
                <li key={ex.id}>
                  <span className="exercise-name">{ex.name}</span>
                  <span className="exercise-sets">
                    {ex.sets}×{ex.reps}
                    {Number(ex.weight) > 0 && <> · {weight(ex.weight)}</>}
                  </span>
                </li>
              ))}
            </ul>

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
            Zobrazit další ({Math.min(hidden, pageSize)} z {hidden})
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
