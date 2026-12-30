// src/components/SupersetTag.jsx
// "A1" before the name of an exercise in a superset (lib/supersets.js).
import { t } from "../lib/i18n.js"

function SupersetTag({ label }) {
  if (!label) return null
  return (
    <>
      <span className="superset-tag">
        <span className="visually-hidden">{t("Superset")} </span>
        {label}
      </span>{" "}
    </>
  )
}

export default SupersetTag
