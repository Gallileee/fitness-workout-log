// src/components/RenameExercise.jsx
// At the end of an exercise's history: another name for it, in all workouts at once. Says what will happen before it does.
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { knownExerciseNames } from "../lib/exerciseNames"
import { workoutCount } from "../lib/format"
import { MAX_NAME, planRename } from "../lib/renameExercise"
import { plural, t } from "../lib/i18n.js"

// onRename(name, onProgress): resolves once everything has the new name; onProgress(done) after each workout.
function RenameExercise({ name, workouts, onRename }) {
  const id = useId()
  const buttonRef = useRef(null)
  const formRef = useRef(null)
  const [draft, setDraft] = useState(null)
  const [progress, setProgress] = useState(null) // { done, all } while it runs
  const [error, setError] = useState("")
  const [finished, setFinished] = useState("")
  const isOpen = draft !== null
  const names = useMemo(() => (isOpen ? knownExerciseNames(workouts).filter((known) => known !== name) : []), [isOpen, workouts, name])
  // It opens at the end of a scrolled dialog, and the field alone would come into view without what it does.
  useEffect(() => {
    if (isOpen) formRef.current.scrollIntoView?.({ block: "nearest" })
  }, [isOpen])
  const plan = draft === null ? null : planRename(workouts, name, draft)

  const close = (message = "") => {
    setDraft(null)
    setError("")
    setFinished(message)
    requestAnimationFrame(() => buttonRef.current?.focus())
  }

  const run = async (e) => {
    e.preventDefault()
    if (!plan || progress) return
    const all = plan.workouts.length
    let done = 0
    setError("")
    setProgress({ done, all })
    try {
      await onRename(plan.to, (count) => {
        done = count
        setProgress({ done, all })
      })
      close(t("Hotovo, přejmenováno: {workouts}.", { workouts: workoutCount(all) }))
    } catch (err) {
      const reason = err?.message || t("neznámá chyba")
      setError(
        done > 0
          ? t("Přejmenováno {done} z {all}, pak to selhalo: {reason}. Zkus to znovu, naváže se.", { done, all, reason })
          : t("Přejmenovat se nepovedlo: {reason}", { reason }),
      )
    } finally {
      setProgress(null)
    }
  }

  return (
    <section>
      {draft === null ? (
        <div className="rename-start">
          <button
            ref={buttonRef}
            type="button"
            className="btn btn-ghost btn-small"
            onClick={() => {
              setFinished("")
              setDraft(name)
            }}
          >
            {t("Přejmenovat cvik")}
          </button>
          <p className="muted small" role="status">
            {finished}
          </p>
        </div>
      ) : (
        <form
          ref={formRef}
          className="goal-form"
          noValidate
          onSubmit={run}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return
            e.preventDefault() // the browser would close the whole history
            e.stopPropagation()
            if (!progress) close()
          }}
        >
          <div className="field">
            <label className="label" htmlFor={`${id}-name`}>
              {t("Nový název cviku")}
            </label>
            <input
              id={`${id}-name`}
              className="input"
              type="text"
              list={`${id}-names`}
              value={draft}
              maxLength={MAX_NAME}
              disabled={Boolean(progress)}
              aria-describedby={`${id}-what`}
              autoFocus
              onChange={(e) => {
                setDraft(e.target.value)
                setError("")
              }}
            />
            <datalist id={`${id}-names`}>
              {names.map((known) => (
                <option key={known} value={known} />
              ))}
            </datalist>
          </div>
          <p id={`${id}-what`} className="small" role="status">
            {progress
              ? t("Přejmenovávám {done} z {all}…", progress)
              : plan?.joins
                ? t("Spojí se s cvikem {name} ({workouts}). Nejde to vrátit.", { name: plan.to, workouts: workoutCount(plan.joins) })
                : plan
                  ? plural(
                      plan.workouts.length,
                      "Změní se {n} trénink, šablony i nastavení cviku.",
                      "Změní se {n} tréninky, šablony i nastavení cviku.",
                      "Změní se {n} tréninků, šablony i nastavení cviku.",
                    )
                  : t("Napiš jiný název. Název jiného cviku je spojí do jednoho.")}
          </p>
          {error && (
            <p className="alert alert-error" role="alert">
              {error}
            </p>
          )}
          <div className="goal-actions">
            {/* aria-disabled, not disabled: the focus stays on it. */}
            <button type="submit" className={`btn btn-small ${plan?.joins ? "btn-danger" : "btn-primary"}`} aria-disabled={!plan || Boolean(progress) || undefined}>
              {plan?.joins ? t("Spojit cviky") : t("Přejmenovat")}
            </button>
            <button type="button" className="btn btn-ghost btn-small" onClick={() => close()} disabled={Boolean(progress)}>
              {t("Zrušit")}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}

export default RenameExercise
