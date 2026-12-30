// src/components/MobileLayout.jsx
// Narrow screens: one section per tab, with the navigation at the bottom. The cards come ready from App.
import DemoNote from "./DemoNote"
import Icon from "./Icon"
import RestTimer from "./RestTimer"
import RestTimerPanel from "./RestTimerPanel"
import TodayCard from "./TodayCard"
import WorkoutFilters from "./WorkoutFilters"
import { conflictsText } from "../lib/pendingChanges"
import { msg, t } from "../lib/i18n.js"

const MOBILE_NAV = [
  { page: "overview", label: msg("Přehled"), icon: "home" },
  { page: "workouts", label: msg("Tréninky"), icon: "list" },
  { page: "plan", label: msg("Plán"), icon: "calendar" },
  { page: "settings", label: msg("Nastavení"), icon: "settings" },
]

function MobileLayout({
  page,
  dialogOpen,
  restTimer,
  loading,
  demo,
  updateNote,
  attention,
  conflicts,
  setWorkoutsView,
  setPage,
  restSeconds,
  today,
  todaysWorkouts,
  records,
  units,
  handleEditWorkout,
  handleNewWorkout,
  setHistoryOf,
  loadProblem,
  hasCopy,
  loadMessage,
  installOffer,
  workoutsView,
  statsSummary,
  calendar,
  chart,
  muscles,
  recordsTable,
  filters,
  filtersActive,
  setFilters,
  listCount,
  workoutList,
  plan,
  settings,
}) {
  const current = MOBILE_NAV.find((n) => n.page === page) ?? MOBILE_NAV[0]
  return (
    <>
      <header className="m-appbar">
        <span className="brand-mark" aria-hidden="true">
          <Icon name="brand" size={18} />
        </span>
        <h1 className="m-title">{t(current.label)}</h1>
        {!dialogOpen && current.page !== "overview" && <RestTimer timer={restTimer} compact />}
        {loading && <span className="loading-dot" role="status" aria-label={t("Načítám tréninky")} />}
      </header>

      <main className="m-main">
        {demo && <DemoNote />}
        {updateNote}
        {/* Gym mode: only what you need between sets. Progress is under Tréninky → Pokrok. */}
        {current.page === "overview" && (
          <>
            {attention.length > 0 && (
              <div className="alert load-error app-update" role="status">
                <span>{conflicts.length > 0 ? conflictsText(conflicts.length) : t("Server něco odmítl uložit.")}</span>
                <button
                  className="btn btn-secondary btn-small"
                  type="button"
                  onClick={() => {
                    setWorkoutsView("list")
                    setPage("workouts")
                  }}
                >
                  {t("Ukázat")}
                </button>
              </div>
            )}
            <RestTimerPanel
              timer={restTimer}
              restSeconds={restSeconds}
              primary={todaysWorkouts.length > 0}
            />
            <TodayCard
              today={today}
              workouts={todaysWorkouts}
              records={records}
              units={units}
              onEdit={handleEditWorkout}
              onStart={handleNewWorkout}
              onOpenExercise={setHistoryOf}
            />
            {loadProblem && hasCopy && (
              <p className="muted small" role="status">
                {loadMessage}
              </p>
            )}
            {installOffer}
          </>
        )}

        {current.page === "workouts" && (
          <>
            <div className="segmented m-view-switch" role="radiogroup" aria-label={t("Zobrazit")}>
              {[
                { value: "list", label: t("Seznam") },
                { value: "progress", label: t("Pokrok") },
              ].map((opt) => (
                <label key={opt.value} className="segmented-option">
                  <input
                    type="radio"
                    name="workouts-view"
                    value={opt.value}
                    checked={workoutsView === opt.value}
                    onChange={() => setWorkoutsView(opt.value)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </>
        )}

        {current.page === "workouts" && workoutsView === "progress" && (
          <>
            {statsSummary}
            <section className="card">
              <h2 className="card-title">{t("Kalendář")}</h2>
              {calendar}
            </section>
            <section className="card card-featured">
              <h2 className="card-title">{t("Vývoj odhadu 1RM")}</h2>
              {chart}
            </section>
            <section className="card">
              <h2 className="card-title">{t("Série na partie")}</h2>
              {muscles}
            </section>
            <section className="card">
              <h2 className="card-title">{t("Osobní rekordy")}</h2>
              {recordsTable}
            </section>
          </>
        )}

        {current.page === "workouts" && workoutsView === "list" && (
          <>
            <details className="card filters-card" open={filtersActive}>
              <summary className="card-title">
                <Icon name="filter" size={18} /> {t("Filtry")}
                {filtersActive && <span className="badge">{t("aktivní")}</span>}
              </summary>
              <WorkoutFilters filters={filters} onChange={setFilters} />
            </details>
            <p className="muted small list-count">{t("Tréninků: {listCount}", { listCount })}</p>
            {workoutList}
          </>
        )}

        {current.page === "plan" && (
          <section className="card">
            <h2 className="card-title">{t("Týdenní plán")}</h2>
            <p className="muted small">{t("Klepnutím na den zobrazíš tréninky daného typu.")}</p>
            {plan}
          </section>
        )}

        {current.page === "settings" && settings}
      </main>

      <nav className="m-tabbar" aria-label={t("Hlavní navigace")}>
        {MOBILE_NAV.slice(0, 2).map((n) => (
          <TabButton key={n.page} item={n} active={page === n.page} onSelect={setPage} />
        ))}
        <button type="button" className="m-fab" onClick={handleNewWorkout} aria-label={t("Nový trénink")}>
          <Icon name="plus" size={26} />
        </button>
        {MOBILE_NAV.slice(2).map((n) => (
          <TabButton key={n.page} item={n} active={page === n.page} onSelect={setPage} />
        ))}
      </nav>
    </>
  )
}

function TabButton({ item, active, onSelect }) {
  return (
    <button
      type="button"
      className={`m-tab ${active ? "is-active" : ""}`}
      aria-current={active ? "page" : undefined}
      onClick={() => onSelect(item.page)}
    >
      <Icon name={item.icon} size={22} />
      <span>{t(item.label)}</span>
    </button>
  )
}

export default MobileLayout
