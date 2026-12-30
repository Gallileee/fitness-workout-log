// src/components/HoldTimer.jsx
// Counts down a timed set (lib/timed.js), for whoever is face down in a plank: a few seconds to get ready, a beep, the hold,
// a beep. The times are kept as moments, not counted, so they stay right in a slowed-down tab.
import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"
import { formatClock, openSound, signal, useRemainingSeconds } from "../lib/restTimer"
import { timeText } from "../lib/timed"
import { t } from "../lib/i18n.js"

export const READY_SECONDS = 5

// seconds: how long the next set should be. onStart(): the count began. onDone(seconds): how long it was held,
// less than planned when the lifter ended it.
function HoldTimer({ name, seconds, onStart, onDone }) {
  const [hold, setHold] = useState(null) // { from, to, sound }: the hold itself, as moments
  // The buttons take each other's place, and the focus goes with them.
  const [left, setLeft] = useState(false)
  const start = () => {
    const from = Date.now() + READY_SECONDS * 1000
    onStart?.()
    // The sound is opened by the tap: an iPhone doesn't allow it later.
    setHold({ from, to: from + seconds * 1000, sound: openSound() })
  }
  const leave = () => {
    hold.sound?.close()
    setHold(null)
    setLeft(true)
  }

  if (!hold) {
    return (
      <button type="button" className="btn btn-ghost hold-start" autoFocus={left} onClick={start} aria-label={t("Odpočítat {time}, {name}", { time: timeText(seconds), name })}>
        <Icon name="timer" size={18} />
        {t("Odpočítat {time}", { time: timeText(seconds) })}
      </button>
    )
  }
  return (
    <Running
      name={name}
      hold={hold}
      onCancel={leave}
      onDone={(held) => {
        setHold(null) // the last beep closes the sound
        onDone(held)
      }}
    />
  )
}

function Running({ name, hold, onCancel, onDone }) {
  const { from, to, sound } = hold
  const ready = useRemainingSeconds(from)
  const left = useRemainingSeconds(to)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  })
  useEffect(() => {
    const go = setTimeout(() => signal(sound), Math.max(0, from - Date.now()))
    const end = setTimeout(() => {
      signal(sound, { last: true })
      done.current(Math.round((to - from) / 1000))
    }, Math.max(0, to - Date.now()))
    return () => {
      clearTimeout(go)
      clearTimeout(end)
    }
  }, [from, to, sound])

  const finish = () => {
    sound?.close()
    onDone(Math.max(1, Math.round((Date.now() - from) / 1000)))
  }

  return (
    <div className="hold-timer" role="group" aria-label={t("Odpočet, {name}", { name })}>
      <span className="hold-timer-text">
        <span className="muted small">{ready > 0 ? t("Připrav se") : t("Drž")}</span>
        <span className="hold-timer-clock" role="timer" aria-label={t("Zbývá")}>
          {formatClock(ready > 0 ? ready : left)}
        </span>
      </span>
      {ready === 0 && (
        <button type="button" className="btn btn-secondary btn-small" onClick={finish}>
          {t("Dost, zapsat")}
        </button>
      )}
      <button type="button" className="icon-btn" autoFocus onClick={onCancel} aria-label={t("Zrušit odpočet")}>
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}

export default HoldTimer
