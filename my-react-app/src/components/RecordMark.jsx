// src/components/RecordMark.jsx
// The mark next to an exercise that holds a personal record (lib/records.js).
import { recordLabel } from "../lib/records"
import { t } from "../lib/i18n.js"

function RecordMark({ kind }) {
  if (!kind) return null
  return (
    <>
      {" "}
      <span className="record-mark" title={kind === "weight" ? t("Tvoje nejvyšší váha v tomhle cviku") : t("Tvůj nejlepší odhad 1RM v tomhle cviku")}>
        {recordLabel(kind)}
      </span>
    </>
  )
}

export default RecordMark
