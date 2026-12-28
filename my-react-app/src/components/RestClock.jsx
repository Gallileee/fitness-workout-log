// src/components/RestClock.jsx
// The running countdown, the only thing on the screen that changes every second.
import { formatClock, useRemainingSeconds } from "../lib/restTimer"

function RestClock({ endsAt, className }) {
  return (
    <div className={className} role="timer" aria-label="Zbývající pauza">
      {formatClock(useRemainingSeconds(endsAt))}
    </div>
  )
}

export default RestClock
