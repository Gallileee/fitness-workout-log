// src/components/DesktopLayout.jsx
// Wide screens: everything important on one dashboard. The cards come ready from App.
import DemoNote from "./DemoNote"
import Icon from "./Icon"
import RestTimer from "./RestTimer"
import WorkoutFilters from "./WorkoutFilters"
import { DEFAULT_REST_SECONDS } from "../lib/restTimer"
import { msg, t } from "../lib/i18n.js"

const DESKTOP_NAV = [
  { page: "overview", label: msg("Přehled"), icon: "home" },
  { page: "settings", label: msg("Nastavení"), icon: "settings" },
]

function DesktopLayout({
  page,
  settings,
  setPage,
  dialogOpen,
  restTimer,
  restSeconds,
  handleNewWorkout,
  demo,
  updateNote,
  installOffer,
  statsSummary,
  listCount,
  loading,
  filters,
  setFilters,
  workoutList,
  chart,
  plan,
  muscles,
  sideTab,
  setSideTab,
  recordsTable,
  calendar,
}) {
  const desktopPage = page === "settings" ? "settings" : "overview"
  return (
    <>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="brand" size={18} />
          </span>
          <span className="brand-name">Fitness tracker</span>
        </div>

        <nav className="topnav" aria-label={t("Hlavní navigace")}>
          {DESKTOP_NAV.map((n) => (
            <button
              key={n.page}
              type="button"
              className={`topnav-item ${desktopPage === n.page ? "is-active" : ""}`}
              aria-current={desktopPage === n.page ? "page" : undefined}
              onClick={() => setPage(n.page)}
            >
              <Icon name={n.icon} size={18} />
              {t(n.label)}
            </button>
          ))}
        </nav>

        <div className="topbar-end">
          {/* Start button while idle, countdown while running. Email and logout are in Settings. */}
          {!dialogOpen && <RestTimer timer={restTimer} defaultSeconds={restSeconds ?? DEFAULT_REST_SECONDS} />}
          <button type="button" className="btn btn-primary" onClick={handleNewWorkout}>
            <Icon name="plus" size={18} />
            {t("Nový trénink")}
          </button>
        </div>
      </header>

      {desktopPage === "settings" ? (
        <main className="page page-scroll">
          {demo && <DemoNote />}
          {updateNote}
          {settings}
        </main>
      ) : (
        <main className="page dashboard">
          {demo && <DemoNote />}
          {updateNote}
          {installOffer}
          {statsSummary}

          <div className="dashboard-grid">
            <section className="card panel" aria-labelledby="workouts-title">
              <div className="card-head">
                <h2 id="workouts-title" className="card-title">
                  {t("Tréninky")} <span className="count">{listCount}</span>
                </h2>
                {loading && <span className="muted small">{t("Načítám…")}</span>}
              </div>
              <WorkoutFilters filters={filters} onChange={setFilters} />
              {workoutList}
            </section>

            <div className="dashboard-side">
              <section className="card card-featured" aria-labelledby="chart-title">
                <h2 id="chart-title" className="card-title">
                  {t("Vývoj odhadu 1RM")}
                </h2>
                {chart}
              </section>

              <section className="card panel">
                <div className="tabs" role="tablist" aria-label={t("Plán, partie a rekordy")}>
                  {[
                    { id: "plan", label: t("Týdenní plán") },
                    { id: "muscles", label: t("Partie") },
                    { id: "records", label: t("Osobní rekordy") },
                  ].map((t) => (
                    <button
                      key={t.id}
                      id={`tab-${t.id}`}
                      type="button"
                      role="tab"
                      aria-selected={sideTab === t.id}
                      aria-controls={`tabpanel-${t.id}`}
                      className="tab"
                      onClick={() => setSideTab(t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div
                  role="tabpanel"
                  id={`tabpanel-${sideTab}`}
                  aria-labelledby={`tab-${sideTab}`}
                >
                  {sideTab === "records" ? recordsTable : sideTab === "muscles" ? muscles : plan}
                </div>
              </section>

              <section className="card" aria-labelledby="calendar-title">
                <h2 id="calendar-title" className="card-title">
                  {t("Kalendář")}
                </h2>
                {calendar}
              </section>
            </div>
          </div>
        </main>
      )}
    </>
  )
}

export default DesktopLayout
