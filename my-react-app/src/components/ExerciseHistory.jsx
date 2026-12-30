// src/components/ExerciseHistory.jsx
// Everything about one exercise, over whatever is on the screen (also over the workout form): its best
// sets, the 1RM chart and every session.
import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from "react"
import ExerciseNote from "./ExerciseNote"
import ExerciseSets from "./ExerciseSets"
import GoalSection from "./GoalSection"
import Icon from "./Icon"
import OneRepMaxChart from "./OneRepMaxChart"
import RecordMark from "./RecordMark"
import RenameExercise from "./RenameExercise"
import { bestSets, exerciseSessions } from "../lib/exerciseHistory"
import { formatWorkoutDate, workoutCount } from "../lib/format"
import { goalProgress } from "../lib/goals"
import { formatWeight } from "../lib/preferences"
import { formatSets, workingSets } from "../lib/setLog"
import { liftProgress, lighterWorkout } from "../lib/stall"
import { isTimed, repsText } from "../lib/timed"
import { oneRepMaxHistory } from "../lib/stats"
import { workoutTypeLabel } from "../lib/workoutTypes"
import { t } from "../lib/i18n.js"

const PAGE_SIZE = 10
const fullDate = (date) => formatWorkoutDate(date, { withYear: true })

// workouts: the whole log. records: standingRecords in lib/records.js.
// today: a lift is called stuck only while it is being trained.
// goal: { weight, reps } or null; onGoalChange(goal or null) as in GoalSection.jsx.
// note, onNoteChange(value or null) as in ExerciseNote.jsx.
// onRename(name, onProgress) as in RenameExercise.jsx; without it the name stays.
// onClose() is called once the dialog has closed, however that happened.
function ExerciseHistory({ name, workouts, records, units, today = null, goal = null, onGoalChange, note = null, onNoteChange, onRename, onClose }) {
  const id = useId()
  const dialogRef = useRef(null)
  const [shown, setShown] = useState(PAGE_SIZE)
  const sessions = useMemo(() => exerciseSessions(workouts, name, records), [workouts, name, records])
  const best = useMemo(() => bestSets(sessions), [sessions])
  const oneRepMax = useMemo(() => oneRepMaxHistory(workouts, name), [workouts, name])
  const progress = useMemo(() => liftProgress(sessions, { on: today }), [sessions, today])
  const goalNow = useMemo(() => goal && goalProgress(sessions, oneRepMax, goal, { on: today ?? new Date() }), [sessions, oneRepMax, goal, today])
  const hidden = sessions.length - shown

  // A modal dialog of the browser: on top of the form, with the focus kept inside and given back after.
  useLayoutEffect(() => dialogRef.current.showModal(), [])
  const close = () => dialogRef.current.close()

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
      <div className="dialog-header">
        <h2 id={`${id}-title`} className="dialog-title">
          {name}
        </h2>
        <button type="button" className="icon-btn" onClick={close} aria-label={t("Zavřít historii")}>
          <Icon name="close" />
        </button>
      </div>

      <div className="dialog-body history-body">
        <p className="muted small">{summary(sessions)}</p>

        {progress.stalled && (
          <p className="alert">
            {t("{workouts} po sobě bez zlepšení, naposledy to šlo nahoru {date}. Zkus jednou lehčí trénink, {lighter}, a pak se vrať k tomu, co děláš teď.", {
              workouts: workoutCount(progress.attempts),
              date: fullDate(progress.betterOn),
              lighter: formatSets([lighterWorkout(workingSets(sessions[0].entries), units)], units).replaceAll(" ", "\u00a0"),
            })}
          </p>
        )}

        {onGoalChange && oneRepMax.length > 0 && (
          <GoalSection goal={goal} progress={goalNow} heaviest={best[0]} units={units} today={today ?? new Date()} onChange={onGoalChange} />
        )}

        {/* The key: another name after a rename may have a note of its own. */}
        {onNoteChange && <ExerciseNote key={name} value={note} onChange={onNoteChange} />}

        {best.length > 0 && (
          <section>
            <h3 className="history-title">{t("Nejlepší série")}</h3>
            <p className="muted small">{best.every(isTimed)
                ? t("Žádná jiná série neměla stejnou nebo vyšší váhu a zároveň aspoň takový čas.")
                : t("Žádná jiná série neměla stejnou nebo vyšší váhu a zároveň aspoň tolik opakování.")}</p>
            <table className="records-table">
              <thead>
                <tr>
                  <th scope="col">{t("Váha")}</th>
                  <th scope="col">{best.every(isTimed) ? t("Čas") : t("Opakování")}</th>
                  <th scope="col">{t("Kdy")}</th>
                </tr>
              </thead>
              <tbody>
                {best.map((set) => (
                  <tr key={repsText(set)}>
                    <th scope="row">{set.weight > 0 ? formatWeight(set.weight, units) : t("bez zátěže")}</th>
                    <td>{repsText(set)}</td>
                    <td>{fullDate(set.date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {oneRepMax.length > 1 && (
          <section>
            <OneRepMaxChart history={oneRepMax} exercise={name} units={units} goal={goalNow && goalNow.state !== "reached" ? goalNow.needed : null}>
              <h3 className="history-title">{t("Vývoj odhadu 1RM")}</h3>
            </OneRepMaxChart>
          </section>
        )}

        {sessions.length > 0 && (
          <section>
            <h3 id={`${id}-sessions`} className="history-title">
              {t("Tréninky")}
            </h3>
            <ul className="history-sessions" aria-labelledby={`${id}-sessions`}>
              {sessions.slice(0, shown).map((s) => (
                <li key={s.id}>
                  <span className="history-session-head">
                    <span className="workout-date">{fullDate(s.date)}</span>
                    <span className={`pill pill-${s.type || "other"}`}>{workoutTypeLabel(s.type)}</span>
                    <RecordMark kind={s.record} />
                  </span>
                  <ExerciseSets className="history-session-sets" entries={s.entries} units={units} />
                </li>
              ))}
            </ul>
            {hidden > 0 && (
              <div className="workout-more">
                <button type="button" className="btn btn-secondary" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                  {t("Zobrazit další ({next} z {hidden})", { next: Math.min(hidden, PAGE_SIZE), hidden })}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Also without a session: that is how it is for a moment after the last workout was renamed. */}
        {onRename && <RenameExercise name={name} workouts={workouts} onRename={onRename} />}
      </div>
    </dialog>
  )
}

function summary(sessions) {
  if (!sessions.length) return t("V historii už tenhle cvik není.")
  const first = fullDate(sessions.at(-1).date)
  const count = workoutCount(sessions.length)
  return sessions.length === 1 ? `${count}, ${first}` : t("{count}, první {first}", { count, first })
}

export default memo(ExerciseHistory)
