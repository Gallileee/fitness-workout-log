// src/components/ExerciseName.jsx
// An exercise's name that opens its history (ExerciseHistory.jsx), or plain text without onOpen.
function ExerciseName({ name, onOpen }) {
  if (!onOpen || !String(name ?? "").trim()) return name
  return (
    <button type="button" className="exercise-link" aria-haspopup="dialog" title="Historie cviku" onClick={() => onOpen(name)}>
      {name}
    </button>
  )
}

export default ExerciseName
