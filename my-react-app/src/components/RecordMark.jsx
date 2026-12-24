// src/components/RecordMark.jsx
// The mark next to an exercise that holds a personal record (lib/records.js).
import { recordLabel } from "../lib/records"

function RecordMark({ kind }) {
  if (!kind) return null
  return (
    <>
      {" "}
      <span className="record-mark" title={kind === "weight" ? "Tvoje nejvyšší váha v tomhle cviku" : "Tvůj nejlepší odhad 1RM v tomhle cviku"}>
        {recordLabel(kind)}
      </span>
    </>
  )
}

export default RecordMark
