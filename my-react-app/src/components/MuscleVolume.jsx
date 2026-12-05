// src/components/MuscleVolume.jsx
// This week's sets per muscle group against a 10–20 set band, with last week's
// number next to each, so an under-trained muscle is visible before the week ends.
import { MUSCLES, TARGET_SETS, targetZone, weeklyMuscleSets } from "../lib/muscles"
import { formatWorkoutDate } from "../lib/format"

const ZONE_TEXT = { below: "pod pásmem", within: "v pásmu", above: "nad pásmem" }

const number = (n) => n.toLocaleString("cs-CZ", { maximumFractionDigits: 1 })

// Czech plural for "série" (1 série, 2–4 série, 5 sérií, 1,5 série).
function setsWord(n) {
  if (!Number.isInteger(n)) return "série"
  if (n >= 1 && n <= 4) return "série"
  return "sérií"
}

function MuscleVolume({ workouts, today = new Date() }) {
  const { thisWeek, lastWeek, unknown } = weeklyMuscleSets(workouts, today)
  const anything =
    MUSCLES.some(({ id }) => thisWeek.totals[id] > 0 || lastWeek.totals[id] > 0) || unknown.length > 0

  const range = `${formatWorkoutDate(thisWeek.from)} – ${formatWorkoutDate(thisWeek.to)}`

  if (!anything) {
    return (
      <p className="empty">
        Tento ani minulý týden žádné série. Po prvním tréninku tu uvidíš, kolik sérií dostala každá partie.
      </p>
    )
  }

  // The scale fits the band with room above it, or the biggest number.
  const highest = Math.max(...MUSCLES.map(({ id }) => Math.max(thisWeek.totals[id], lastWeek.totals[id])))
  const scale = Math.max(TARGET_SETS.max * 1.25, highest)
  const pct = (n) => `${Math.min(100, (n / scale) * 100)}%`

  return (
    <div className="muscles">
      <div className="muscles-head">
        <span className="muscles-range">Tento týden · {range}</span>
        <span className="muscles-legend">
          <span className="muscles-legend-band" aria-hidden="true" /> {TARGET_SETS.min}–{TARGET_SETS.max} sérií
        </span>
      </div>

      <ul className="muscles-list" aria-label={`Série na partii, tento týden (${range})`}>
        {MUSCLES.map(({ id, label }) => {
          const sets = thisWeek.totals[id]
          const before = lastWeek.totals[id]
          const zone = targetZone(sets)
          return (
            <li key={id} className={`muscles-row is-${zone}`}>
              <span className="muscles-name">{label}</span>
              <span className="muscles-track" aria-hidden="true">
                <span
                  className="muscles-band"
                  style={{ left: pct(TARGET_SETS.min), width: `calc(${pct(TARGET_SETS.max)} - ${pct(TARGET_SETS.min)})` }}
                />
                <span className="muscles-fill" style={{ width: pct(sets) }} />
                {before > 0 && <span className="muscles-before" style={{ left: pct(before) }} />}
              </span>
              <span className="muscles-value">
                {number(sets)}
                <span className="visually-hidden">
                  {" "}
                  {setsWord(sets)}, {ZONE_TEXT[zone]}, minulý týden {number(before)}
                </span>
              </span>
              <span className="muscles-before-value" aria-hidden="true">
                {before > 0 ? `minule ${number(before)}` : "minule –"}
              </span>
            </li>
          )
        })}
      </ul>

      {unknown.length > 0 && (
        <p className="muscles-note">
          Nezapočítáno, neznámá partie:{" "}
          {unknown.map((u) => `${u.name} (${number(u.sets)} ${setsWord(u.sets)})`).join(", ")}
        </p>
      )}
      <p className="muscles-note">
        Hlavní sval počítá sérii celou, pomocný napůl (4 série přítahů = 4 záda + 2 biceps). Svislá čárka je minulý
        týden.
      </p>
    </div>
  )
}

export default MuscleVolume
