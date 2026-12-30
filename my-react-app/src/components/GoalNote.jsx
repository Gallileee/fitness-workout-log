// src/components/GoalNote.jsx
// How far a goal is, in words. progress: goalProgress() in lib/goals.js.
import { formatDate } from "../lib/format"
import { formatWeight } from "../lib/preferences"
import { parseLocalDate } from "../lib/stats"
import { t } from "../lib/i18n.js"

const FAR_DAYS = 365

function when({ state, date, from, to }, today, level) {
  switch (state) {
    case "reached":
      return t("Splněno {date}.", { date: formatDate(date) })
    case "few":
      return t("Na odhad, kdy to bude, je zatím málo tréninků.")
    case "old":
      return t("Tenhle cvik tu přes čtyři týdny není, takže nejde odhadnout, kdy to bude.")
    case "ready":
      return t("Podle odhadu 1RM ({level}) na to už máš, stačí to zkusit.", { level })
    case "flat":
      return t("Odhad 1RM teď neroste, takže nejde odhadnout, kdy to bude.")
    case "range":
      return t("Při současném tempu nejspíš mezi {from} a {to}.", { from: formatDate(from), to: formatDate(to) })
    default:
      return (parseLocalDate(from) - today) / 86_400_000 > FAR_DAYS
        ? t("Při současném tempu za víc než rok.")
        : t("Při současném tempu nejdřív {from}, spíš později: pokrok časem zpomaluje.", { from: formatDate(from) })
  }
}

function GoalNote({ progress, units, today, className }) {
  const { needed, level } = progress
  const weight = (kg) => formatWeight(kg, units, { decimals: 0 })
  return (
    <p className={className}>
      {when(progress, today, weight(level))}
      {level !== undefined && progress.state !== "ready" && ` ${t("Odhad 1RM je teď kolem {level}, na cíl je potřeba asi {needed}.", { level: weight(level), needed: weight(needed) })}`}
    </p>
  )
}

export default GoalNote
