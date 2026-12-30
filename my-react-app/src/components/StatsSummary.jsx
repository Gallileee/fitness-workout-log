// src/components/StatsSummary.jsx
import { memo } from "react"
import { summarize } from "../lib/stats"
import { formatWeight } from "../lib/preferences"
import { t } from "../lib/i18n.js"

function StatsSummary({ workouts, today, units, source, onSourceChange, filtersActive }) {
  const hint = source === "filtered" && !filtersActive ? t("Žádný filtr není nastavený, počítá se ze všech tréninků.") : ""
  const { totalWorkouts, totalVolume, volumeLast7Days, avgVolumePerWorkout } = summarize(workouts, today)
  const weight = (kg) => formatWeight(kg, units, { decimals: 0, locale: "cs-CZ" })

  const tiles = [
    { label: t("Objem za 7 dní"), value: weight(volumeLast7Days), featured: true },
    { label: t("Tréninky"), value: totalWorkouts },
    { label: t("Celkový objem"), value: weight(totalVolume) },
    { label: t("Ø objem / trénink"), value: weight(avgVolumePerWorkout) },
  ]

  return (
    <section className="stats-summary" aria-label={t("Souhrn")}>
      <div className="section-bar">
        <h2 className="section-title">
          Souhrn {hint && <span className="muted small section-hint">· {hint}</span>}
        </h2>
        <div className="segmented segmented-small" role="radiogroup" aria-label={t("Statistiky počítat z")}>
          {[
            { value: "all", label: t("Vše") },
            { value: "filtered", label: t("Podle filtru") },
          ].map((opt) => (
            <label key={opt.value} className="segmented-option">
              <input
                type="radio"
                name="stats-source"
                value={opt.value}
                checked={source === opt.value}
                onChange={() => onSourceChange(opt.value)}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="kpi-grid">
        {tiles.map((t) => (
          <div key={t.label} className={`kpi ${t.featured ? "kpi-featured" : ""}`}>
            <div className="kpi-label">{t.label}</div>
            <div className="kpi-value">{t.value}</div>
          </div>
        ))}
      </div>
    </section>
  )
}

export default memo(StatsSummary)
