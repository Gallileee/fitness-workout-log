// src/components/WorkoutSummary.jsx
// Right after a new workout is saved: what it was like next to the last ones. summary: lib/workoutSummary.js.
import { useId, useLayoutEffect, useRef, useState } from "react"
import Icon from "./Icon"
import { reserveText } from "../lib/effort"
import { formatNumber, formatWorkoutDate } from "../lib/format"
import { goalText } from "../lib/goals"
import { formatWeight } from "../lib/preferences"
import { formatSets } from "../lib/setLog"
import { workoutTypeLabel } from "../lib/workoutTypes"
import { msg, t } from "../lib/i18n.js"

const CHANGES = {
  up: { mark: "↑", label: msg("lepší než minule") },
  same: { mark: "=", label: msg("stejné jako minule") },
  down: { mark: "↓", label: msg("slabší než minule") },
}

const setsText = (entries, units) => [formatSets(entries, units), reserveText(entries)].filter(Boolean).join(", ")

const recordText = ({ kind, was }, units) =>
  kind === "weight"
    ? t("Rekord, dosud {was}", { was: formatWeight(was, units) })
    : t("Rekord v odhadu 1RM, dosud {was}", { was: formatWeight(was, units) })

function volumeText({ volume, previous }) {
  if (!previous) return ""
  const change = Math.round((volume / previous.volume - 1) * 100)
  const date = formatWorkoutDate(previous.date)
  return change === 0 ? t("stejně jako {date}", { date }) : t("{change} % proti {date}", { change: `${change > 0 ? "+" : "−"}${formatNumber(Math.abs(change), 0)}`, date })
}

// The same as plain text, for a message to someone.
function shareText(workout, summary, units) {
  const lines = summary.lifts.map((lift) =>
    [`${lift.name}: ${formatSets(lift.entries, units).replaceAll("\u00a0", " ")}`, lift.record && t("rekord"), lift.goal && t("splněný cíl")].filter(Boolean).join(", "),
  )
  return [`${workoutTypeLabel(workout.type)}, ${formatWorkoutDate(workout.date)}`, ...lines].join("\n")
}

function WorkoutSummary({ workout, summary, waiting, units, onClose }) {
  const id = useId()
  const dialogRef = useRef(null)
  const [copied, setCopied] = useState("")
  const doneRef = useRef(null)
  useLayoutEffect(() => {
    dialogRef.current.showModal() // focuses the first button, the ×
    doneRef.current.focus()
  }, [])
  const close = () => dialogRef.current.close()

  const share = async () => {
    const text = shareText(workout, summary, units)
    try {
      if (navigator.share) await navigator.share({ text })
      else {
        await navigator.clipboard.writeText(text)
        setCopied(t("Zkopírováno."))
      }
    } catch (err) {
      if (err?.name !== "AbortError") setCopied(t("Sdílet se nepovedlo.")) // the lifter closed the menu
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog history-dialog"
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return // only the backdrop
        e.preventDefault()
        close()
      }}
    >
      <header className="dialog-header">
        <h2 id={`${id}-title`} className="dialog-title">
          {t("Trénink uložený")}
        </h2>
        <button type="button" className="icon-btn" onClick={close} aria-label={t("Zavřít")}>
          <Icon name="close" />
        </button>
      </header>

      <div className="dialog-body history-body">
        <p className="muted small">
          {workoutTypeLabel(workout.type)}, {formatWorkoutDate(workout.date, { withYear: true })}
          {waiting && `. ${t("Je v tomhle zařízení a odešle se, až bude připojení.")}`}
        </p>
        <div className="summary-tiles">
          <div className="kpi">
            <div className="kpi-label">{t("Série")}</div>
            <div className="kpi-value">{summary.sets}</div>
          </div>
          <div className="kpi">
            <div className="kpi-label">{t("Objem")}</div>
            <div className="kpi-value">{formatWeight(summary.volume, units, { decimals: 0 })}</div>
            <div className="muted small">{volumeText(summary)}</div>
          </div>
        </div>

        <ul className="summary-lifts">
          {summary.lifts.map((lift) => (
            <li key={lift.name}>
              <div className="summary-lift-head">
                <strong>{lift.name}</strong>
                <span>{setsText(lift.entries, units)}</span>
              </div>
              {lift.before && (
                <p className="muted small">
                  {lift.change && (
                    <span className={`summary-change is-${lift.change}`}>
                      <span aria-hidden="true">{CHANGES[lift.change].mark}</span> {t(CHANGES[lift.change].label)}
                    </span>
                  )}
                  <span>
                    {t("Minule ({date})", { date: formatWorkoutDate(lift.before.date) })}: {setsText(lift.before.entries, units)}
                  </span>
                </p>
              )}
              {lift.record && <p className="summary-good small">{recordText(lift.record, units)}</p>}
              {lift.goal && <p className="summary-good small">{t("Splněný cíl: {goal}", { goal: goalText(lift.goal, units) })}</p>}
            </li>
          ))}
        </ul>
      </div>

      <footer className="dialog-footer">
        <p className="dialog-footer-start muted small" role="status">
          {copied}
        </p>
        <button type="button" className="btn btn-ghost" onClick={share}>
          {t("Sdílet")}
        </button>
        <button ref={doneRef} type="button" className="btn btn-primary" onClick={close}>
          {t("Hotovo")}
        </button>
      </footer>
    </dialog>
  )
}

export default WorkoutSummary
