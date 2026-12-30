// src/components/ExerciseSets.jsx
// What was done of one exercise, "4×8 · 80 kg", with its warm-ups on a line of their own.
import { formatSets, formatWarmups } from "../lib/setLog"
import { t } from "../lib/i18n.js"

function ExerciseSets({ entries, units, className }) {
  const warmups = formatWarmups(entries, units)
  return (
    <>
      <span className={className}>{formatSets(entries, units)}</span>
      {warmups && <span className="exercise-warmups">{t("Rozcvička: {warmups}", { warmups })}</span>}
    </>
  )
}

export default ExerciseSets
