// src/components/OneRepMaxChart.jsx
// The best estimated one-rep max per training day as a line, with the latest value and the change since the
// first day. history: oneRepMaxHistory in lib/stats.js. children: what stands next to the value.
import { useId } from "react"
import { scaleSeries } from "../lib/chart"
import { toDisplayWeight, weightUnit } from "../lib/preferences"
import { formatNumber, formatWorkoutDate, workoutCount } from "../lib/format"
import { t } from "../lib/i18n.js"
import { useElementSize } from "../lib/useElementSize"

// The SVG is drawn in real pixels of its box (measured), so it always fills
// the card width and dots stay round at any size.
const FALLBACK_SIZE = { width: 480, height: 150 }
const PADDING = 12
// Left gutter for the axis labels (the highest and lowest value), in pixels.
const AXIS_WIDTH = 40

const number = (value) => formatNumber(value, 1)

// Closer labels would be over each other.
const LABEL_HEIGHT = 12
// A goal further over the best value would press the line to the bottom.
const FAR_GOAL = 1.3

// goal: the estimated 1RM a goal needs (kg), drawn as a line of its own.
function OneRepMaxChart({ history, exercise, units, goal = null, children }) {
  const gradientId = useId()
  const [svgRef, { width: WIDTH, height: HEIGHT }] = useElementSize(FALLBACK_SIZE)
  const unit = weightUnit(units)
  const series = history.map((h) => ({
    date: h.date,
    value: toDisplayWeight(h.e1rm, units),
  }))
  const best = Math.max(...series.map((h) => h.value))
  const goalValue = goal !== null && series.length && toDisplayWeight(goal, units) <= best * FAR_GOAL ? toDisplayWeight(goal, units) : null
  const scaled = scaleSeries(
    series.map((h) => h.value),
    { width: WIDTH - AXIS_WIDTH, height: HEIGHT, padding: PADDING, include: goalValue === null ? [] : [goalValue] }
  )
  const { min } = scaled
  const points = scaled.points.map((p) => ({ x: p.x + AXIS_WIDTH, y: p.y }))
  // The goal, the highest value and the lowest one, as far as there is room; a flat series has one value, in the middle.
  const axis = []
  if (min !== null) {
    for (const [value, isGoal] of [[goalValue, true], [best, false], [Math.min(...series.map((h) => h.value)), false]]) {
      if (value === null) continue
      const y = scaled.yOf(value)
      if (axis.every((a) => Math.abs(a.y - y) >= LABEL_HEIGHT)) axis.push({ value, y, isGoal })
    }
  }

  const first = series[0]
  const last = series[series.length - 1]
  const change = series.length > 1 ? Math.round((last.value - first.value) * 10) / 10 : null

  const line = points.map((p) => `${p.x},${p.y}`).join(" ")
  const area =
    points.length > 1 ? `${AXIS_WIDTH + PADDING},${HEIGHT} ${line} ${WIDTH - PADDING},${HEIGHT}` : ""

  return (
    <div className="progress">
      <div className="progress-head">
        {children}
        {last && (
          <div className="progress-current">
            <span className="progress-value">
              {number(last.value)} {unit}
            </span>
            {change !== null && (
              <span className={`delta ${change >= 0 ? "delta-up" : "delta-down"}`}>
                {change > 0 ? "+" : ""}
                {number(change)} {unit}
              </span>
            )}
          </div>
        )}
      </div>

      <svg
        ref={svgRef}
        className="progress-chart"
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${t("Odhad 1RM pro {exercise}", { exercise })}: ${series.map((h) => `${h.date} ${number(h.value)} ${unit}`).join(", ")}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
            <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        {axis.map((a) => (
          <g key={a.y} className={`progress-axis ${a.isGoal ? "is-goal" : ""}`} aria-hidden="true">
            <line x1={AXIS_WIDTH} x2={WIDTH} y1={a.y} y2={a.y} />
            <text x={AXIS_WIDTH - 8} y={a.y} dominantBaseline="middle" textAnchor="end">
              {number(a.value)}
            </text>
            {a.isGoal && (
              <text x={AXIS_WIDTH + 4} y={a.y - 5}>
                {t("cíl")}
              </text>
            )}
          </g>
        ))}
        {area && <polygon points={area} fill={`url(#${gradientId})`} />}
        {points.length > 1 && (
          <polyline fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinejoin="round" points={line} />
        )}
        {points.map((p, i) => (
          <circle key={series[i].date} cx={p.x} cy={p.y} r="3.25" className="progress-dot">
            <title>{`${formatWorkoutDate(series[i].date, { withYear: true })}: ${number(series[i].value)} ${unit}`}</title>
          </circle>
        ))}
      </svg>

      <p className="progress-caption">
        {workoutCount(series.length)} · {t("osa v {unit}", { unit })}
        {first && series.length > 1 && ` · ${t("od {date}", { date: formatWorkoutDate(first.date, { withYear: true }) })}`}
      </p>
    </div>
  )
}

export default OneRepMaxChart
