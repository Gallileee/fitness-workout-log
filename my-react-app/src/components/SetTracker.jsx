// src/components/SetTracker.jsx
// Ticks off the sets of one exercise while training: one wide button for the next set, which
// stays in place from set to set, and one to take the last set back.
// Both use aria-disabled instead of disabled or disappearing, so the focus isn't lost.
import Icon from "./Icon"
import { t } from "../lib/i18n.js"

// next: the name of the set to do now, "Série 2" or "Rozcvička 1".
function SetTracker({ name, sets, done, next, onChange }) {
  const finished = done >= sets
  const label = finished ? t("Všechny série hotové") : t("{next} hotová", { next })

  return (
    <div className="set-tracker">
      <button
        type="button"
        className={`btn btn-secondary set-tracker-next ${finished ? "is-finished" : ""}`}
        aria-label={`${label}, ${name}`}
        aria-disabled={finished || undefined}
        onClick={() => !finished && onChange(done + 1)}
      >
        <Icon name="check" size={18} />
        {label}
      </button>
      <span className="set-tracker-count muted small" aria-hidden="true">
        {done}/{sets}
      </span>
      <button
        type="button"
        className="icon-btn"
        aria-label={t("Vrátit sérii, {name}", { name })}
        aria-disabled={done === 0 || undefined}
        onClick={() => done > 0 && onChange(done - 1)}
      >
        <Icon name="undo" size={18} />
      </button>
    </div>
  )
}

export default SetTracker
