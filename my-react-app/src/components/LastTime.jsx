// src/components/LastTime.jsx
// What helps with the chosen exercise in the workout form: its note, what was done last time, the record,
// the goal, and what to do now (*Návrh*).
import { useId, useMemo } from "react"
import { OPTIONS, formatWeight, repRangeFor } from "../lib/preferences"
import { lastPerformance } from "../lib/history"
import { formatSets, workingSets } from "../lib/setLog"
import { beats, bestLifts } from "../lib/records"
import { estimateOneRepMax, parseLocalDate } from "../lib/stats"
import { reserveLabel, reserveText } from "../lib/effort"
import { exerciseSessions } from "../lib/exerciseHistory"
import { exerciseNotes } from "../lib/exerciseNotes"
import { goalFor, goalText, isReached, reaches } from "../lib/goals"
import { liftProgress, lighterWorkout } from "../lib/stall"
import { TIME_STEP, isTimed } from "../lib/timed"
import { parseRepRange, suggestProgression } from "../lib/progression"
import { formatWorkoutDate, workoutCount } from "../lib/format"
import { exerciseKey } from "../lib/plates"
import { t } from "../lib/i18n.js"

// "6-10" -> "6–10"
const rangeLabel = (range) => parseRepRange(range).join("–")

// typed: { weight (kg), reps, timed } in the form's fields; warmup: they are for a warm-up.
// soFar: this workout and the ones before it, for the record to beat.
// onUse(entry) fills an entry in, onUseLast(last) the working sets of last time.
function LastTime({ name, date, history, soFar, typed, warmup, units, template, templateEntry, goals, notes, repRange, exerciseRepRanges, onRepRangeChange, onOpenExercise, onUse, onUseLast }) {
  const id = useId()
  const timed = isTimed(typed)
  const formatEntry = (entry) => formatSets([entry], units)

  // These read the whole log, and the note or a weight typed in the form doesn't change them.
  const last = useMemo(() => lastPerformance(history, name, { onOrBefore: date }), [history, name, date])
  const best = useMemo(() => (last ? bestLifts(soFar, name) : null), [last, soFar, name])
  const beaten = warmup ? null : beats(typed, best)
  const formatKg = (kg) => formatWeight(kg, units)

  // Next step from last time's working sets, in this exercise's rep range.
  const exerciseRange = repRangeFor(name, exerciseRepRanges, repRange)
  const ownRange = exerciseRepRanges[exerciseKey(name)] ?? ""
  // Unless the lift is stuck, or the last workout was a lighter one.
  const sessions = useMemo(() => exerciseSessions(history.filter((w) => !date || w.date <= date), name), [history, date, name])
  const progress = useMemo(() => liftProgress(sessions, { on: parseLocalDate(date) }), [sessions, date])
  const goal = goalFor(goals, name)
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
    help: t("horní hranice {range} → uber dopomoc", { range: rangeLabel(exerciseRange) }),
    limit: t("minule na doraz, zopakuj to"),
  }[suggestion?.reason]

  const cue = exerciseNotes.find(notes, name)?.note
  const note = cue && <p className="exercise-cue">{cue}</p>
  if (!last && !templateEntry) return note || null

  return (
    <>
      {note}
      <div className="last-time" aria-live="polite">
        {templateEntry && (
          <p className="last-time-row">
            <span>
              <span className="last-time-label">{t("Šablona {name}:", { name: template.name })}</span> {formatEntry(templateEntry)}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={() => onUse(templateEntry)}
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
                <button type="button" className="btn btn-ghost btn-small" aria-haspopup="dialog" onClick={() => onOpenExercise(name)}>
                  {t("Historie")}
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-small" onClick={() => onUseLast(last)}>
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
            <button type="button" className="btn btn-secondary btn-small" onClick={() => onUse(suggestion)}>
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
              onChange={(e) => onRepRangeChange(name, e.target.value)}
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
    </>
  )
}

export default LastTime
