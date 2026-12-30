// src/components/ReservePicker.jsx
// How many repetitions were left in a set (lib/effort.js), one tap.
import { useId } from "react"
import { RESERVES, reserveLabel } from "../lib/effort"
import { t } from "../lib/i18n.js"

// title: the question, on the screen. label: with the exercise too, for a screen reader. value: null when nobody said.
function ReservePicker({ title, label, value, onChange }) {
  const id = useId()
  return (
    <div className="reserve">
      <span className="reserve-title" aria-hidden="true">
        {title}
      </span>
      <div className="segmented segmented-small" role="radiogroup" aria-label={label}>
        {[null, ...RESERVES].map((reserve) => (
          <label key={reserve ?? "none"} className="segmented-option">
            <input type="radio" name={id} checked={value === reserve} onChange={() => onChange(reserve)} />
            {reserve === null ? (
              <span>
                <span aria-hidden="true">–</span>
                <span className="visually-hidden">{t("nevím")}</span>
              </span>
            ) : (
              <span>{reserveLabel(reserve)}</span>
            )}
          </label>
        ))}
      </div>
    </div>
  )
}

export default ReservePicker
