// src/components/RestTimerPanel.jsx
// The big rest timer on the mobile overview, made to be used between sets:
// a large clock, and buttons big enough to hit with a thumb without looking twice.
// `timer` comes from useRestTimer() in App, so it is the same timer as everywhere else.
import RestClock from "./RestClock"
import { formatClock, DEFAULT_REST_SECONDS } from "../lib/restTimer"
import { t } from "../lib/i18n.js"

const PRESETS = [60, 90, 120, 180]

// `primary`: the idle start button is the screen's main action (mid-workout). Before
// the first exercise of the day, starting the workout is, so the timer steps back.
function RestTimerPanel({ timer, restSeconds, primary = true }) {
  const defaultSeconds = restSeconds ?? DEFAULT_REST_SECONDS

  if (timer.running) {
    return (
      <section className="card card-featured rest-panel is-running" aria-label={t("Pauza")}>
        <div className="rest-panel-label">{t("Pauza")}</div>
        <RestClock className="rest-panel-clock" endsAt={timer.endsAt} />
        <div className="rest-panel-actions">
          <button type="button" className="btn btn-secondary rest-panel-btn" onClick={() => timer.addTime(30)}>
            +30 s
          </button>
          <button type="button" className="btn btn-ghost rest-panel-btn" onClick={timer.stop}>
            {t("Zastavit")}
          </button>
        </div>
      </section>
    )
  }

  if (timer.finished) {
    return (
      <section className="card rest-panel is-finished" aria-label={t("Pauza")}>
        <div className="rest-panel-clock" role="status">
          {t("Pauza skončila")}
        </div>
        <div className="rest-panel-actions">
          <button type="button" className="btn btn-primary rest-panel-btn" onClick={timer.dismiss}>
            {t("Jdu na sérii")}
          </button>
        </div>
      </section>
    )
  }

  return (
    <section className="card rest-panel" aria-label={t("Pauza")}>
      <div className="rest-panel-label">{t("Pauza")}</div>
      <button
        type="button"
        className={`btn ${primary ? "btn-primary" : "btn-secondary"} rest-panel-start`}
        onClick={() => timer.start(defaultSeconds)}
      >
        {t("Spustit {clock}", { clock: formatClock(defaultSeconds) })}
      </button>
      <div className="rest-panel-presets" role="group" aria-label={t("Jiná délka pauzy")}>
        {PRESETS.filter((s) => s !== defaultSeconds).map((s) => (
          <button key={s} type="button" className="btn btn-secondary rest-panel-btn" onClick={() => timer.start(s)}>
            {formatClock(s)}
          </button>
        ))}
      </div>
    </section>
  )
}

export default RestTimerPanel
