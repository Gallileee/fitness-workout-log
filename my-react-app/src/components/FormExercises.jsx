// src/components/FormExercises.jsx
// The exercises of the workout in the form: their sets, ticking them off, their order and supersets.
import { Fragment, useRef, useState } from "react"
import SetTracker from "./SetTracker"
import SetList from "./SetList"
import HoldTimer from "./HoldTimer"
import ExerciseSets from "./ExerciseSets"
import ReservePicker from "./ReservePicker"
import Icon from "./Icon"
import RecordMark from "./RecordMark"
import SupersetTag from "./SupersetTag"
import { weightUnit } from "../lib/preferences"
import { addSet, addWarmups, changeSet, groupExercises, moveExercise, removeSet, repeatSet, setCount, setsOf, setTitle, workingSets } from "../lib/setLog"
import { isWarmup } from "../lib/warmups"
import { joinNext, roundGoesOn, splitAfter, supersetLabels, supersetsOf, turnIn } from "../lib/supersets"
import { proposeWarmups } from "../lib/warmupPlan"
import { groupRecord } from "../lib/records"
import { reserveOf, rpeOf } from "../lib/effort"
import { isTimed } from "../lib/timed"
import { WEIGHT_STEP } from "../lib/progression"
import { loadingFor } from "../lib/plates"
import { t } from "../lib/i18n.js"
import { MAX_SET_BUTTONS, SET_LIMITS, hasSetButtons, repsError, secondsError, weightError } from "../lib/exerciseFields"

const newId = () => Date.now() + Math.random()

// done: how many sets of each exercise are ticked off, { [id of its first entry]: n }; tracksSets: whether they can be.
// records: Map of an entry's position -> the record it holds. gymPlates: for the proposed warm-ups.
// onChange(update), onDoneChange(update): as setState with a function. onSetDone(name): the rest may start.
// onHoldStart(): a timed set is being counted down, so no rest is.
// onSetError(group, message): the open set has a value that can't be saved ("" when it is gone).
function FormExercises({ exercises, done, tracksSets, records, units, bar, gymPlates, plateLoading, onChange, onDoneChange, onSetDone, onHoldStart, onSetError }) {
  const unit = weightUnit(units)
  const [doneMessage, setDoneMessage] = useState("")
  const cardRefs = useRef(new Map())

  // Entries of one exercise next to each other are one exercise with sets that differ (lib/setLog.js).
  const groups = groupExercises(exercises)
  const doneOf = (group) =>
    Math.min(
      setCount(group.entries),
      group.entries.reduce((sum, ex) => sum + (done[ex.id] ?? 0), 0),
    )
  // Kept under the exercise's first entry, whose id stays when its sets change.
  const setDoneOf = (group, count) =>
    onDoneChange((prev) => {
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
    onChange((prev) => (joined ? splitAfter : joinNext)(groupExercises(prev), at))
    setDoneMessage(joined ? t("{a} a {b} už nejsou superset", names) : t("{a} a {b} jsou superset, pauza je až po obou", names))
  }

  const handleRemoveExercise = (group) => {
    onChange((prev) => prev.filter((ex) => !group.entries.includes(ex)))
  }

  // A machine is taken, so another exercise comes first. The button moves with its exercise and keeps the focus; at the
  // end of the list it can't go on, and the other one takes it.
  const handleMove = (group, by, button) => {
    onChange((prev) => moveExercise(prev, group.start, by))
    setDoneMessage(t("{name}: přesunuto na {place}. místo", { name: group.name, place: groups.indexOf(group) + by + 1 }))
    requestAnimationFrame(() => (button.disabled ? (button.nextElementSibling ?? button.previousElementSibling) : button).focus())
  }

  // change: one of the functions of lib/setLog.js that change an exercise's sets.
  const updateSets = (group, change, ...args) => {
    onChange((prev) => change(prev, group.start, ...args, newId))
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

  const handleDoneChange = (group, count) => {
    const added = count > doneOf(group)
    setDoneOf(group, count)
    setDoneMessage(t("{name}: hotové série {count} z celkem {all}", { name: group.name, count, all: setCount(group.entries) }))
    if (!added) return
    // In a superset the rest comes after the last exercise of the round. A warm-up isn't part of a round.
    const at = groups.indexOf(group)
    const goesOn = supersets[at] && !setsOf(group.entries)[count - 1]?.warmup && roundGoesOn(supersets[at], workingCounts(at, count), at)
    if (!goesOn) onSetDone(group.name)
    // On a phone the other exercise can be under the edge of the screen.
    const turn = supersets[at] && turnIn(supersets[at], workingCounts(at, count))
    if (turn != null && turn !== at) {
      const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      cardRefs.current.get(groups[turn].entries[0].id)?.scrollIntoView?.({ block: "nearest", behavior: calm ? "auto" : "smooth" })
    }
  }

  return (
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
                  <RecordMark kind={groupRecord(records, group)} />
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
                  onError={(message) => onSetError(group, message)}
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
              {tracksSets && isTimed(sets[doneOf(group)]) && hasSetButtons(group.entries) && (
                <HoldTimer
                  key={doneOf(group)}
                  name={group.name}
                  seconds={sets[doneOf(group)].reps}
                  onStart={onHoldStart}
                  onDone={(held) => {
                    const at = doneOf(group)
                    if (held !== sets[at].reps) updateSets(group, changeSet, at, { reps: held })
                    handleDoneChange(group, at + 1)
                    // The countdown goes away, and the focus would with it.
                    const card = cardRefs.current.get(group.entries[0].id)
                    if (card?.contains(document.activeElement)) card.querySelector(".set-tracker-next")?.focus({ preventScroll: true })
                  }}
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
  )
}

export default FormExercises
