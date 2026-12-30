// src/components/NumberStepper.jsx
// A labelled number input with − / + buttons, so common changes take one tap
// instead of opening the keyboard. The input stays editable for any other value.
import { formatNumber } from "../lib/format"
import { stepNumber } from "../lib/history"
import { t } from "../lib/i18n.js"

function NumberStepper({ id, label, value, onChange, step = 1, min = 0, inputMode = "numeric", autoFocus = false }) {
  const stepText = formatNumber(step, 2)
  return (
    <div className="field">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className="stepper">
        <button
          type="button"
          className="stepper-btn"
          aria-label={t("{label}: ubrat {stepText}", { label, stepText })}
          onClick={() => onChange(stepNumber(value, -step, { min }))}
        >
          −
        </button>
        <input
          id={id}
          className="input stepper-input"
          type="number"
          inputMode={inputMode}
          autoFocus={autoFocus}
          min={min}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="stepper-btn"
          aria-label={t("{label}: přidat {stepText}", { label, stepText })}
          onClick={() => onChange(stepNumber(value, step, { min }))}
        >
          +
        </button>
      </div>
    </div>
  )
}

export default NumberStepper
