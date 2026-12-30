// src/components/ExerciseSets.jsx
// What was done of one exercise, "4×8 · 80 kg", with its warm-ups on a line of their own.
import { reserveText } from "../lib/effort"
import { formatSets, formatWarmups } from "../lib/setLog"
import { t } from "../lib/i18n.js"

function ExerciseSets({ entries, units, className }) {
  const warmups = formatWarmups(entries, units)
  const reserve = reserveText(entries)
  return (
    <>
      <span className={className}>
        {formatSets(entries, units)}
        {reserve && <span className="exercise-reserve">, {reserve}</span>}
      </span>
      {warmups && <span className="exercise-warmups">{t("Rozcvička: {warmups}", { warmups })}</span>}
    </>
  )
}

export default ExerciseSets
