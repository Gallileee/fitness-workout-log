// src/App.jsx
import { useState, useEffect, useEffectEvent, useMemo, useCallback } from "react"
import "./App.css"
import WorkoutForm from "./components/WorkoutForm"
import WorkoutList from "./components/WorkoutList"
import StatsSummary from "./components/StatsSummary"
import PersonalRecords from "./components/PersonalRecords"
import MuscleVolume from "./components/MuscleVolume"
import ExerciseHistory from "./components/ExerciseHistory"
import ProgressChart from "./components/ProgressChart"
import WeeklyPlan from "./components/WeeklyPlan"
import PlanAdherence from "./components/PlanAdherence"
import WorkoutSummary from "./components/WorkoutSummary"
import TrainingCalendar from "./components/TrainingCalendar"
import Settings from "./components/Settings"
import InstallOffer from "./components/InstallOffer"
import Login from "./components/Login"
import DesktopLayout from "./components/DesktopLayout"
import MobileLayout from "./components/MobileLayout"
import { useToday } from "./lib/useToday"
import { useAssignedMuscles } from "./lib/useAssignedMuscles"
import { usePerExercise } from "./lib/usePerExercise"
import { useWeeklyPlan } from "./lib/useWeeklyPlan"
import { OFFLINE_LIST, useWorkoutLog } from "./lib/useWorkoutLog"
import { todaysWorkout } from "./lib/todaysWorkout"
import { useRestTimer, restSecondsFromPreference, signalRestDone } from "./lib/restTimer"
import { loadFontTheme } from "./lib/fonts"
import { supabase } from "./supabaseClient"
import { filterWorkouts, parseLocalDate, EMPTY_FILTERS } from "./lib/stats"
import { isDemo } from "./lib/demoMode"
import { browserStorage, loadPreferences, savePreferences, resolveLayout, platesKey, withExerciseRepRange, withPlateLoading } from "./lib/preferences"
import { useWakeLock } from "./lib/wakeLock"
import { useWorkoutInProgress } from "./lib/workoutSession"
import { useRestNotifications, showRestDoneNotification, closeRestNotifications } from "./lib/restNotification"
import { useMediaQuery } from "./lib/useMediaQuery"
import { saveTemplate, withTemplate } from "./lib/templates"
import { browserCopyIsFromAccount } from "./lib/exerciseMusclesStore"
import { dayTimeText } from "./lib/workoutDraft"
import { standingRecords } from "./lib/records"
import { summarizeWorkout } from "./lib/workoutSummary"
import { goalFor, goalStore } from "./lib/goals"
import { mergeSettings } from "./lib/settingsFile"
import { exerciseNotes } from "./lib/exerciseNotes"
import { planRename, renameInPreferences, renameInTemplates } from "./lib/renameExercise"
import { pendingText, refusedText } from "./lib/pendingWorkouts"
import { changesText, conflictsText, isQueued, refusedChangesText, resolveConflict, undoChange, versionOf } from "./lib/pendingChanges"
import { useAppUpdate } from "./lib/appUpdate"
import { useOnline } from "./lib/useOnline"
import { useInstall, OFFER_AFTER_WORKOUTS } from "./lib/installApp"
import { t, useLanguage } from "./lib/i18n.js"
import { useUser } from "./lib/useUser"
import { useCsvImport } from "./lib/useCsvImport"
import { useWorkoutEditor } from "./lib/useWorkoutEditor"

// Below this width "auto" layout switches to the mobile layout.
const NARROW_VIEWPORT = "(max-width: 760px)"
// The history list shows this many workouts, then "Zobrazit další".
const WORKOUTS_PAGE_SIZE = 10

// The list comes from the copy in the browser (lib/deviceCopy.js), and why the account's isn't here.
function copyText({ at, partial }, reason) {
  const when = dayTimeText(new Date(at))
  const from = partial ? t("novější tréninky uložené v zařízení z {when}", { when }) : t("tréninky uložené v zařízení z {when}", { when })
  if (reason === OFFLINE_LIST) return t("Nejde se připojit. Vidíš {from}. Zapisovat a upravovat můžeš i teď.", { from })
  return t("{reason}. Vidíš {from}.", { reason, from })
}

function App() {
  const { user, login, logout, loggingOut } = useUser()
  const online = useOnline()
  const appUpdate = useAppUpdate()
  const install = useInstall()

  const [page, setPage] = useState("overview")
  const [finished, setFinished] = useState(null) // the workout that was just saved, for its summary
  const [historyOf, setHistoryOf] = useState(null) // the exercise whose history is open
  // The weekly plan comes first: it matters more day to day than the records.
  const [sideTab, setSideTab] = useState("plan")
  // Mobile "Tréninky" page: the history list, or progress (summary, 1RM, sets per muscle, records).
  const [workoutsView, setWorkoutsView] = useState("list")
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [statsSource, setStatsSource] = useState("all")
  // Every text on the screen is made while rendering, so another language draws everything below again (key).
  const language = useLanguage()
  const [preferences, setPreferences] = useState(() => loadPreferences(browserStorage()))
  const isNarrow = useMediaQuery(NARROW_VIEWPORT)
  const layout = resolveLayout(preferences.layout, isNarrow)
  const units = preferences.units
  const restNotify = useRestNotifications(preferences.restNotify === "on")
  const notifyOnRestDone = restNotify.status === "on"
  const handleRestDone = useCallback(() => {
    signalRestDone()
    if (notifyOnRestDone) showRestDoneNotification()
  }, [notifyOnRestDone])
  const restTimer = useRestTimer({ onDone: handleRestDone, storage: browserStorage() })
  const restSeconds = restSecondsFromPreference(preferences.restTimer)
  const queueUserId = user?.userId ?? null
  const log = useWorkoutLog(user, units)
  const { account, listed, workouts, templates, loading, loadError, templatesError, queueState: pendingSync } = log
  const { setTemplates, applyRow, refreshQueue, syncPending, changeWorkout } = log
  const handleAssignMuscle = useAssignedMuscles(user, setPreferences)
  const weekly = useWeeklyPlan(user)
  const goals = usePerExercise(goalStore, queueUserId)
  const notes = usePerExercise(exerciseNotes, queueUserId)
  const csv = useCsvImport(user, log)
  const filteredWorkouts = useMemo(() => filterWorkouts(workouts, filters), [workouts, filters])
  const filtersActive = filters.type !== "all" || Boolean(filters.from || filters.to)

  const statsWorkouts = statsSource === "all" ? workouts : filteredWorkouts
  // As a day, so that at midnight the cards change too.
  const todayIso = useToday()
  const todayDate = useMemo(() => parseLocalDate(todayIso), [todayIso])
  const today = useMemo(() => todaysWorkout(weekly.plan, workouts, todayDate), [weekly.plan, workouts, todayDate])
  const editor = useWorkoutEditor(user, log, today)
  const { view, editingId } = editor
  // A workout is in progress while the workout form is open or a rest is running / just ended.
  const workout = useWorkoutInProgress(view !== "dashboard" || restTimer.running || restTimer.finished)
  const wakeLockStatus = useWakeLock(
    preferences.keepAwake === "on" || (preferences.keepAwake === "workout" && workout.active)
  )
  const todaysWorkouts = workouts.filter((w) => w.date === today.date)
  const records = useMemo(() => standingRecords(workouts), [workouts])
  const formHistory = useMemo(() => workouts.filter((w) => w.id !== editingId), [workouts, editingId])

  useEffect(() => {
    savePreferences(browserStorage(), preferences)
  }, [preferences])

  // "OK" / "Jdu na sérii" or a new pause: the system notification is stale too.
  useEffect(() => {
    if (!restTimer.finished && notifyOnRestDone) closeRestNotifications()
  }, [restTimer.finished, notifyOnRestDone])

  // Download the chosen heading font (only that one; Settings loads the rest for its previews).
  useEffect(() => {
    loadFontTheme(preferences.font)
  }, [preferences.font])

  const handleSave = async (values, hasNewer) => {
    const saved = await editor.save(values, hasNewer)
    if (!saved) return
    workout.finish()
    if (!saved.isNew) return
    const summary = summarizeWorkout(saved.workout, workouts, goals.all)
    if (summary.lifts.length) setFinished({ workout: saved.workout, summary, waiting: isQueued(browserStorage(), user.userId, saved.workout.id) })
  }

  const handleLogout = () =>
    logout(() => {
      restTimer.stop()
      // Once the browser's copy of the assigned muscles mirrors an account, it goes with the user.
      if (browserCopyIsFromAccount(browserStorage())) setPreferences((p) => ({ ...p, exerciseMuscles: {} }))
      setPage("overview")
    })

  // The exercise in the open history gets another name everywhere (lib/renameExercise.js). One workout after another, each
  // written only over the version that is on the screen. Stopped half way, the rest still has the old name, so
  // the same again finishes it.
  const handleRename = async (name, onProgress) => {
    const plan = planRename(workouts, historyOf, name)
    if (!plan) return
    if (globalThis.navigator?.onLine === false) throw new Error(t("není připojení"))
    if (listed.some((w) => w.pending || w.change)) throw new Error(t("nejdřív se musí odeslat tréninky, které čekají"))
    // The templates first: once the workouts are done, there is nothing left to try again with.
    for (const template of renameInTemplates(templates, historyOf, plan.to)) {
      const saved = await saveTemplate(supabase, user.userId, template)
      setTemplates((prev) => withTemplate(prev, saved))
    }
    let done = 0
    for (const { workout: w, exercises } of plan.workouts) {
      const version = versionOf(w)
      if (!(await changeWorkout(w.id, version, { ...version, exercises }))) throw new Error(t("připojení vypadlo nebo se trénink mezitím změnil"))
      onProgress(++done)
    }
    const { muscle } = renameInPreferences(preferences, historyOf, plan.to)
    setPreferences((p) => renameInPreferences(p, historyOf, plan.to).preferences)
    if (muscle) handleAssignMuscle(plan.to, muscle)
    goals.rename(historyOf, plan.to)
    notes.rename(historyOf, plan.to)
    setHistoryOf((open) => (open === historyOf ? plan.to : open)) // unless it was closed meanwhile
  }

  const closeHistory = useCallback(() => setHistoryOf(null), [])
  const { save: saveGoal } = goals
  const handleGoalChange = useCallback((goal) => saveGoal(historyOf, goal), [saveGoal, historyOf])
  const { save: saveExerciseNote } = notes
  const handleNoteChange = useCallback((value) => saveExerciseNote(historyOf, value), [saveExerciseNote, historyOf])
  // Escape closes the workout dialog.
  const dialogOpen = view !== "dashboard"
  const onEscape = useEffectEvent(() => {
    if (historyOf === null) editor.close() // the browser closes the history over it
  })
  useEffect(() => {
    if (!dialogOpen) return
    const onKey = (e) => {
      if (e.key === "Escape") onEscape()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dialogOpen])

  // WorkoutList asks for confirmation in the card and shows a failure there. Returns false when
  // the deletion waits for the connection and the card stays.
  const handleDeleteWorkout = async (id) => {
    const workout = workouts.find((w) => w.id === id)
    if (!workout) return true
    try {
      const deleted = await changeWorkout(id, versionOf(workout), null)
      if (editingId === id) editor.reset()
      return deleted || !isQueued(browserStorage(), user.userId, id)
    } catch (err) {
      console.error("Chyba při mazání:", err)
      throw err
    }
  }

  // Takes back a waiting deletion or an edit the server refused.
  const handleUndoChange = async (id) => {
    undoChange(browserStorage(), user.userId, id)
    refreshQueue()
    syncPending()
  }

  // Two versions of a workout: "mine" or "theirs".
  const handleResolveConflict = async (id, keep) => {
    const { conflict } = listed.find((w) => w.id === id) ?? {}
    if (!conflict) return
    resolveConflict(browserStorage(), user.userId, id, keep)
    if (keep === "theirs" && !conflict.local) applyRow(id, conflict.theirs)
    refreshQueue()
    syncPending()
  }

  const handlePlanDayClick = (_index, dayPlan) => {
    setFilters((prev) => ({ ...prev, type: dayPlan.type === "off" ? "all" : dayPlan.type }))
    setStatsSource("filtered")
    // On mobile the list is on its own tab, so show it.
    if (layout === "mobile") setPage("workouts")
  }

  // From a file made on another device (lib/settingsFile.js).
  const handleLoadSettings = (file) => {
    const merged = mergeSettings({ preferences, goals: goals.all, notes: notes.all }, file)
    if (!goals.replace(merged.goals) || !notes.replace(merged.notes)) return false
    setPreferences(merged.preferences)
    return true
  }

  const handleShowDay = useCallback(
    (date) => {
      setFilters({ ...EMPTY_FILTERS, from: date, to: date })
      setWorkoutsView("list")
    },
    [],
  )

  // LOGIN VIEW
  if (!user) {
    if (historyOf !== null) setHistoryOf(null) // not for whoever signs in next
    if (finished !== null) setFinished(null)
    return (
      <div key={language} className="app-shell" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
        <Login onLogin={login} />
      </div>
    )
  }

  // --- building blocks shared by both layouts ---

  const queued = listed.filter((w) => w.pending || w.change)
  const conflicts = queued.filter((w) => w.conflict)
  const refused = queued.filter((w) => w.refusal && !w.conflict)
  const waiting = queued.filter((w) => !w.refusal && !w.conflict)
  // One sentence per kind: new workouts and changes, waiting, refused and to be decided.
  const queueText = [
    [waiting.filter((w) => w.pending), pendingText],
    [waiting.filter((w) => w.change), changesText],
    [refused.filter((w) => w.pending), refusedText],
    [refused.filter((w) => w.change), refusedChangesText],
    [conflicts, conflictsText],
  ]
    .filter(([items]) => items.length)
    .map(([items, text]) => text(items.length))
    .join(" ")
  // While offline the load may take a while to give up, so say it straight away.
  const loadProblem = loadError || (loading && !online ? OFFLINE_LIST : "")
  const hasCopy = account.workouts.at !== null
  const loadMessage = loadProblem && hasCopy ? copyText(account.workouts, loadProblem) : t(loadProblem)
  const demo = isDemo()
  // Reloading loses the form and the rest timer, so not during a workout.
  const updateNote = appUpdate.ready && !workout.active && (
    <div className="alert load-error app-update" role="status">
      <span>{t("Je tu nová verze aplikace.")}</span>
      <button className="btn btn-secondary btn-small" type="button" onClick={appUpdate.apply}>
        {t("Načíst novou verzi")}
      </button>
    </div>
  )
  // Only to someone who uses the app, and when nothing else needs attention. On an iPhone the installed
  // app has its own storage, so a queue has to be sent from here first.
  const installOffer = !demo && (install.way === "prompt" || install.way === "ios") &&
    !install.dismissed &&
    !workout.active &&
    !appUpdate.ready &&
    !loading &&
    !loadMessage &&
    queued.length === 0 &&
    workouts.length >= OFFER_AFTER_WORKOUTS && (
      <InstallOffer way={install.way} onInstall={install.install} onDismiss={install.dismiss} />
    )
  // What needs a decision comes first whatever the filter, so it isn't lost on a later page.
  const attention = [...conflicts, ...refused]
  const listItems = [...attention, ...filterWorkouts(listed, filters).filter((w) => !attention.includes(w))]
  const listCount = filtersActive ? t("{shown} z {all}", { shown: filteredWorkouts.length, all: workouts.length }) : `${workouts.length}`

  const statsSummary = (
    <StatsSummary
      workouts={statsWorkouts}
      today={todayDate}
      units={units}
      source={statsSource}
      onSourceChange={setStatsSource}
      filtersActive={filtersActive}
    />
  )

  const emptyText = loadMessage && !hasCopy
    ? t("Tréninky se nenačetly.")
    : filtersActive
      ? t("Filtru neodpovídá žádný trénink.")
      : t("Zatím žádné tréninky. Přidej první!")

  const workoutList = (
    <>
      {loadMessage && (
        <div className={`alert load-error${loadProblem === OFFLINE_LIST ? "" : " alert-error"}`} role="alert">
          <span>{loadMessage}</span>
          <button
            className="btn btn-secondary btn-small"
            type="button"
            onClick={log.reload}
            disabled={loading}
          >
            {t("Zkusit znovu")}
          </button>
        </div>
      )}
      {queued.length > 0 && (
        <div className="alert load-error pending-sync" role="status">
          <span>{queueText}</span>
          {conflicts.length < queued.length && (
            <button className="btn btn-secondary btn-small" type="button" onClick={syncPending} disabled={pendingSync.busy}>
              {pendingSync.busy ? t("Odesílám…") : waiting.length > 0 ? t("Odeslat teď") : t("Odeslat znovu")}
            </button>
          )}
        </div>
      )}
      {queued.length > 0 && pendingSync.error && (
        <div className="alert alert-error load-error" role="alert">
          {pendingSync.error}
        </div>
      )}
      <WorkoutList
        key={JSON.stringify(filters)} // a new filter starts from the first page again
        workouts={listItems}
        records={records}
        units={units}
        onEdit={editor.edit}
        onDelete={handleDeleteWorkout}
        onUndo={handleUndoChange}
        onResolve={handleResolveConflict}
        templates={templates}
        onSaveTemplate={log.addTemplate}
        onOpenExercise={setHistoryOf}
        emptyText={emptyText}
        pageSize={WORKOUTS_PAGE_SIZE}
      />
    </>
  )

  const chart = <ProgressChart workouts={statsWorkouts} log={workouts} units={units} goals={goals.all} today={todayDate} />
  // The whole log, whatever the filter: it is what one filters by.
  const calendar = <TrainingCalendar workouts={workouts} today={todayDate} units={units} onShowDay={handleShowDay} />
  const recordsTable = <PersonalRecords workouts={statsWorkouts} log={workouts} today={todayDate} units={units} onOpenExercise={setHistoryOf} />
  // Always the whole log: a week is a week, whatever the history filter shows.
  const muscles = (
    <MuscleVolume
      workouts={workouts}
      today={todayDate}
      assigned={preferences.exerciseMuscles}
      onAssign={handleAssignMuscle}
    />
  )
  const plan = (
    <>
      <PlanAdherence plan={weekly.plan} workouts={workouts} today={todayDate} history={weekly.history} />
      <WeeklyPlan
        plan={weekly.plan}
        onChange={weekly.changePlan}
        onDayClick={handlePlanDayClick}
        activeType={filters.type}
        status={weekly.status}
        fromCopy={weekly.fromCopy}
      />
    </>
  )

  const settings = (
    <Settings
      preferences={preferences}
      onChange={setPreferences}
      user={user}
      onLogout={handleLogout}
      loggingOut={loggingOut}
      workouts={workouts}
      workoutsFrom={loadProblem && hasCopy ? { time: dayTimeText(new Date(account.workouts.at)), partial: account.workouts.partial } : null}
      onImport={csv.importWorkouts}
      lastImport={csv.lastImport && csv.lastImportIds.length ? { fileName: csv.lastImport.fileName, at: csv.lastImport.at, count: csv.lastImportIds.length } : null}
      onUndoImport={csv.undoImport}
      templates={templates}
      templatesError={templatesError}
      onDeleteTemplate={log.removeTemplate}
      wakeLockStatus={wakeLockStatus}
      workoutActive={workout.active}
      notifyStatus={restNotify.status}
      onEnableNotify={restNotify.enable}
      demo={demo}
      installWay={install.way}
      onInstall={install.install}
      kept={{ preferences, goals: goals.all, notes: notes.all }}
      onLoadSettings={handleLoadSettings}
    />
  )

  // The whole log, whatever the filter: the question is about the exercise. The key is for the same reason as below.
  const exerciseHistory = historyOf !== null && (
    <ExerciseHistory key="exercise-history" name={historyOf} workouts={workouts} records={records} units={units} today={todayDate} goal={goalFor(goals.all, historyOf)} onGoalChange={handleGoalChange} note={exerciseNotes.find(notes.all, historyOf)} onNoteChange={handleNoteChange} onRename={dialogOpen ? undefined : handleRename} onClose={closeHistory} />
  )

  const summary = finished && <WorkoutSummary key="summary" {...finished} units={units} onClose={() => setFinished(null)} />

  // The key keeps the open form when the layout changes (a turned phone): the two layouts render
  // it after a different number of siblings, and without it the form would start again.
  const dialog = dialogOpen && (
    <div key="dialog" className="overlay" onMouseDown={(e) => e.target === e.currentTarget && editor.close()}>
      <WorkoutForm
        key={editor.formRound}
        initialDate={editor.restoredDraft?.date || editor.initial.date}
        initialType={editor.restoredDraft?.type ?? editor.initial.type}
        initialExercises={editor.restoredDraft?.exercises ?? editor.initial.exercises}
        initialNote={editor.restoredDraft?.note ?? editor.initial.note}
        initialDone={editor.restoredDraft?.done}
        onDraftChange={editingId === null ? editor.changeDraft : undefined}
        restoredDraft={editor.restoredDraft}
        onDiscardDraft={editor.discardDraft}
        focusOnMount={editor.focusForm}
        units={units}
        saving={editor.saving}
        saveError={editor.saveError}
        saveNote={editor.saveNote}
        history={formHistory}
        onOpenExercise={setHistoryOf}
        goals={goals.all}
        notes={notes.all}
        repRange={preferences.repRange}
        exerciseRepRanges={preferences.exerciseRepRanges}
        onRepRangeChange={(name, range) =>
          setPreferences((p) => ({ ...p, exerciseRepRanges: withExerciseRepRange(p.exerciseRepRanges, name, range) }))
        }
        plannedExercises={editor.plannedExercises}
        templates={editingId === null ? templates : []}
        restTimer={restTimer}
        restSeconds={restSeconds}
        bar={preferences.bar}
        plates={preferences[platesKey(units)]}
        plateLoading={preferences.plateLoading}
        onPlateLoadingChange={(name, loading) =>
          setPreferences((p) => ({ ...p, plateLoading: withPlateLoading(p.plateLoading, name, loading) }))
        }
        onSave={handleSave}
        onCancel={editor.close}
        isEditing={view === "editWorkout" && editingId !== null}
      />
    </div>
  )

  // The form, the history and the summary stand next to either layout: a turned phone changes it, and they stay.
  return (
    <div
      key={language}
      className="app-shell"
      data-layout={layout}
      data-accent={preferences.accent}
      data-font={preferences.font}
      data-density={preferences.density}
    >
      {layout === "mobile" ? (
        <MobileLayout
          page={page}
          dialogOpen={dialogOpen}
          restTimer={restTimer}
          loading={loading}
          demo={demo}
          updateNote={updateNote}
          attention={attention}
          conflicts={conflicts}
          setWorkoutsView={setWorkoutsView}
          setPage={setPage}
          restSeconds={restSeconds}
          today={today}
          todaysWorkouts={todaysWorkouts}
          records={records}
          units={units}
          handleEditWorkout={editor.edit}
          handleNewWorkout={editor.startNew}
          setHistoryOf={setHistoryOf}
          loadProblem={loadProblem}
          hasCopy={hasCopy}
          loadMessage={loadMessage}
          installOffer={installOffer}
          workoutsView={workoutsView}
          statsSummary={statsSummary}
          calendar={calendar}
          chart={chart}
          muscles={muscles}
          recordsTable={recordsTable}
          filters={filters}
          filtersActive={filtersActive}
          setFilters={setFilters}
          listCount={listCount}
          workoutList={workoutList}
          plan={plan}
          settings={settings}
        />
      ) : (
        <DesktopLayout
          page={page}
          settings={settings}
          setPage={setPage}
          dialogOpen={dialogOpen}
          restTimer={restTimer}
          restSeconds={restSeconds}
          handleNewWorkout={editor.startNew}
          demo={demo}
          updateNote={updateNote}
          installOffer={installOffer}
          statsSummary={statsSummary}
          listCount={listCount}
          loading={loading}
          filters={filters}
          setFilters={setFilters}
          workoutList={workoutList}
          chart={chart}
          plan={plan}
          muscles={muscles}
          sideTab={sideTab}
          setSideTab={setSideTab}
          recordsTable={recordsTable}
          calendar={calendar}
        />
      )}
      {dialog}
      {exerciseHistory}
      {summary}
    </div>
  )
}

export default App
