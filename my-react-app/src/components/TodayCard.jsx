// src/components/TodayCard.jsx
// "Dnes" on the mobile overview: today's planned type and everything already
// logged today, so mid-workout you can see what's done at a glance.
// Before anything is logged it is the start of the workout: last time's exercises
// of today's type and a button that opens the form for them (the same as +).
import { workoutTypeLabel } from "../lib/workoutTypes"
import { groupRecord } from "../lib/records"
import { groupExercises } from "../lib/setLog"
import { supersetLabels } from "../lib/supersets"
import { formatWorkoutDate } from "../lib/format"
import { queueMark } from "../lib/pendingChanges"
import ExerciseName from "./ExerciseName"
import ExerciseSets from "./ExerciseSets"
import RecordMark from "./RecordMark"
import SupersetTag from "./SupersetTag"
import { t } from "../lib/i18n.js"

function TodayCard({ today, workouts, records, units, onEdit, onStart, onOpenExercise }) {
  const planned = today.type === "off" ? t("Volno") : workoutTypeLabel(today.type)

  return (
    <section className="card today-card" aria-labelledby="today-title">
      <div className="card-head">
        <h2 id="today-title" className="card-title">
          {t("Dnes")}
        </h2>
        <span className={`pill pill-${today.type === "off" ? "other" : today.type}`}>{t("Plán: {planned}", { planned })}</span>
      </div>

      {workouts.length === 0 ? (
        <TodayStart today={today} planned={planned} onStart={onStart} onOpenExercise={onOpenExercise} />
      ) : (
        workouts.map((w) => (
          <div key={w.id} className="today-workout">
            <ul className="today-exercises">
              {groupExercises(w.exercises).map((group, i, groups) => (
                <li key={group.entries[0].id ?? group.start}>
                  <span className="today-exercise-name">
                    <SupersetTag label={supersetLabels(groups)[i]} />
                    <ExerciseName name={group.name} onOpen={onOpenExercise} />
                    <RecordMark kind={groupRecord(records?.get(w.id), group)} />
                  </span>
                  <ExerciseSets className="today-exercise-sets" entries={group.entries} units={units} />
                </li>
              ))}
            </ul>
            {queueMark(w) && <span className="workout-pending">{queueMark(w)}</span>}
            {!w.conflict && (
              <button type="button" className="btn btn-ghost btn-small" onClick={() => onEdit(w.id)}>
                {t("Upravit")}
              </button>
            )}
          </div>
        ))
      )}
    </section>
  )
}

function TodayStart({ today, planned, onStart, onOpenExercise }) {
  if (today.type === "off") {
    return (
      <>
        <p className="muted today-text">{t("Dnes je v plánu volno.")}</p>
        <button type="button" className="btn btn-secondary today-start" onClick={onStart}>
          {t("Zapsat trénink")}
        </button>
      </>
    )
  }

  const names = today.exerciseNames ?? []
  return (
    <>
      {names.length > 0 ? (
        <div className="today-last">
          <div className="today-last-label">{t("Minule ({date})", { date: formatWorkoutDate(today.sourceDate) })}</div>
          <ul className="today-last-list">
            {names.map((name) => (
              <li key={name}>
                <ExerciseName name={name} onOpen={onOpenExercise} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="muted today-text">{t("Zatím žádný předchozí trénink tohoto typu.")}</p>
      )}
      <button type="button" className="btn btn-primary today-start" onClick={onStart}>
        {t("Začít {planned}", { planned })}
      </button>
    </>
  )
}

export default TodayCard
