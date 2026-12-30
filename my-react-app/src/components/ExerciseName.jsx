// src/components/ExerciseName.jsx
// An exercise's name that opens its history (ExerciseHistory.jsx), or plain text without onOpen.
import { t } from "../lib/i18n.js"
function ExerciseName({ name, onOpen }) {
  if (!onOpen || !String(name ?? "").trim()) return name
  return (
    <button type="button" className="exercise-link" aria-haspopup="dialog" title={t("Historie cviku")} onClick={() => onOpen(name)}>
      {name}
    </button>
  )
}

export default ExerciseName
