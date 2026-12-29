// src/components/ExerciseSets.jsx
// What was done of one exercise, "4×8 · 80 kg", with its warm-ups on a line of their own.
import { formatSets, formatWarmups } from "../lib/setLog"

function ExerciseSets({ entries, units, className }) {
  const warmups = formatWarmups(entries, units)
  return (
    <>
      <span className={className}>{formatSets(entries, units)}</span>
      {warmups && <span className="exercise-warmups">Rozcvička: {warmups}</span>}
    </>
  )
}

export default ExerciseSets
