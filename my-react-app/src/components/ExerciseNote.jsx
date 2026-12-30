// src/components/ExerciseNote.jsx
// In the history of an exercise: a note to it and its own rest (lib/exerciseNotes.js).
import { useId, useState } from "react"
import { MAX_NOTE, RESTS, sanitizeExerciseNote } from "../lib/exerciseNotes"
import { formatClock } from "../lib/restTimer"
import { t } from "../lib/i18n.js"

// value: { note, rest } or null. onChange(value or null): returns false when the browser can't keep it.
function ExerciseNote({ value, onChange }) {
  const id = useId()
  const [note, setNote] = useState(value?.note ?? "")
  const [error, setError] = useState(false)
  const save = (change) => setError(!onChange(sanitizeExerciseNote({ note, rest: value?.rest ?? null, ...change })))

  return (
    <section className="exercise-note">
      <div className="field">
        <label className="label" htmlFor={`${id}-note`}>
          {t("Poznámka ke cviku")}
        </label>
        <textarea
          id={`${id}-note`}
          className="input"
          rows={2}
          maxLength={MAX_NOTE}
          placeholder={t("Např. sedák na 4, úzký úchop")}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            save({ note: e.target.value })
          }}
        />
      </div>
      <div className="field">
        <label className="label" htmlFor={`${id}-rest`}>
          {t("Pauza u tohoto cviku")}
        </label>
        <select id={`${id}-rest`} className="input input-select" value={value?.rest ?? ""} onChange={(e) => save({ rest: Number(e.target.value) || null })}>
          <option value="">{t("Podle nastavení")}</option>
          {RESTS.map((seconds) => (
            <option key={seconds} value={seconds}>
              {formatClock(seconds)}
            </option>
          ))}
        </select>
      </div>
      {error && (
        <p className="alert alert-error" role="alert">
          {t("Nepovedlo se to uložit, úložiště prohlížeče je plné nebo vypnuté.")}
        </p>
      )}
    </section>
  )
}

export default ExerciseNote
