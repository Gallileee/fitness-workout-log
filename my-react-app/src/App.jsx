// src/App.jsx
import { useState, useEffect, useEffectEvent, useMemo, useRef, useCallback } from "react"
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
import { OFFLINE_FULL, OFFLINE_LIST, useWorkoutLog } from "./lib/useWorkoutLog"
import { todaysWorkout } from "./lib/todaysWorkout"
import { useRestTimer, restSecondsFromPreference, signalRestDone } from "./lib/restTimer"
import { loadFontTheme } from "./lib/fonts"
import { supabase } from "./supabaseClient"
import { filterWorkouts, parseLocalDate, EMPTY_FILTERS } from "./lib/stats"
import { DEMO_USER, isDemo } from "./lib/demoMode"
import {
  browserStorage,
  loadPreferences,
  savePreferences,
  resolveLayout,
  platesKey,
  withExerciseRepRange,
  withPlateLoading,
} from "./lib/preferences"
import { useWakeLock } from "./lib/wakeLock"
import { useWorkoutInProgress } from "./lib/workoutSession"
import { useRestNotifications, showRestDoneNotification, closeRestNotifications } from "./lib/restNotification"
import { useMediaQuery } from "./lib/useMediaQuery"
import { saveTemplate, withTemplate } from "./lib/templates"
import { browserCopyIsFromAccount } from "./lib/exerciseMusclesStore"
import { loadDraft, saveDraft, clearDraft, sanitizeDraft, dayTimeText } from "./lib/workoutDraft"
import { clearCopies } from "./lib/deviceCopy"
import { standingRecords } from "./lib/records"
import { summarizeWorkout } from "./lib/workoutSummary"
import { goalFor, goalStore } from "./lib/goals"
import { mergeSettings } from "./lib/settingsFile"
import { exerciseNotes } from "./lib/exerciseNotes"
import { planRename, renameInPreferences, renameInTemplates } from "./lib/renameExercise"
import { isNetworkError, pendingText, refusedText } from "./lib/pendingWorkouts"
import {
  changesText,
  conflictsText,
  forgetChanges,
  isQueued,
  queueChange,
  refusedChangesText,
  resolveConflict,
  sameVersion,
  undoChange,
  versionOf,
} from "./lib/pendingChanges"
import { isSessionUnreachable, signOut } from "./lib/session"
import { useAppUpdate } from "./lib/appUpdate"
import { useOnline } from "./lib/useOnline"
import { useInstall, OFFER_AFTER_WORKOUTS } from "./lib/installApp"
import { loadLastImport, saveLastImport, clearLastImport, presentImportIds, deleteWorkoutsByIds, sanitizeLastImport } from "./lib/lastImport"
import { msg, t, useLanguage } from "./lib/i18n.js"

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

// The user is gone from this device, and the copies of the account with them.
function forgetUser() {
  browserStorage()?.removeItem("user")
  clearCopies(browserStorage())
}
const SAVE_AGAIN = msg("První verze je uložená. Od té doby přibyly změny, ulož je taky.")
// The last signed-in user from localStorage, so a reload shows the dashboard
// straight away. Read once when App mounts (not in an effect, which would render
// the login screen first). Corrupt or blocked storage means "not signed in".
function loadStoredUser() {
  if (isDemo()) return DEMO_USER
  try {
    const stored = browserStorage().getItem("user")
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

function App() {
  const [editingId, setEditingId] = useState(null)
  // The version the open form started from.
  const [editedVersion, setEditedVersion] = useState(null)
  const online = useOnline()
  const appUpdate = useAppUpdate()
  const install = useInstall()
  const [loggingOut, setLoggingOut] = useState(false)
  const [user, setUser] = useState(loadStoredUser)

  const [currentDate, setCurrentDate] = useState("")
  const [currentType, setCurrentType] = useState("push")
  const [currentExercises, setCurrentExercises] = useState([])
  const [currentNote, setCurrentNote] = useState("")
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [saveNote, setSaveNote] = useState("")
  // The new workout in the form: { id, sent }. It keeps its id until it's saved, so another attempt
  // can't make a second row. sent: versions that may have arrived although an error came back.
  const newWorkoutRef = useRef({ id: null, sent: [] })
  // An unsaved new workout from the browser that the open form started from (lib/workoutDraft.js),
  // and a counter that remounts the form for each workout, also when the draft is thrown away.
  const [restoredDraft, setRestoredDraft] = useState(null)
  const [formRound, setFormRound] = useState(0)
  const [focusForm, setFocusForm] = useState(false)
  // Which form is open: an answer to a save from an earlier one leaves this one alone.
  const formRef = useRef(0)
  const [plannedExercises, setPlannedExercises] = useState([])

  const [view, setView] = useState("dashboard")
  const [page, setPage] = useState("overview")
  const [finished, setFinished] = useState(null) // the workout that was just saved, for its summary
  const [historyOf, setHistoryOf] = useState(null) // the exercise whose history is open
  // The weekly plan comes first: it matters more day to day than the records.
  const [sideTab, setSideTab] = useState("plan")
  // Mobile "Tréninky" page: the history list, or progress (summary, 1RM, sets per muscle, records).
  const [workoutsView, setWorkoutsView] = useState("list")
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [statsSource, setStatsSource] = useState("all")
  // The last CSV import (lib/lastImport.js) of the signed-in user, kept in the browser:
  // { userId, record }, read again whenever the user changes.
  const [lastImportState, setLastImportState] = useState({ userId: null, record: null })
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
  // A workout is in progress while the workout form is open or a rest is running / just ended.
  const workout = useWorkoutInProgress(view !== "dashboard" || restTimer.running || restTimer.finished)
  const wakeLockStatus = useWakeLock(
    preferences.keepAwake === "on" || (preferences.keepAwake === "workout" && workout.active)
  )

  const queueUserId = user?.userId ?? null
  const log = useWorkoutLog(user, units)
  const { account, listed, workouts, templates, loading, loadError, templatesError, queueState: pendingSync } = log
  const { setRows, setTemplates, applyRow, refreshQueue, syncPending, changeWorkout, insertWorkout } = log
  const handleAssignMuscle = useAssignedMuscles(user, setPreferences)
  const weekly = useWeeklyPlan(user)
  const goals = usePerExercise(goalStore, queueUserId)
  const notes = usePerExercise(exerciseNotes, queueUserId)
  const filteredWorkouts = useMemo(() => filterWorkouts(workouts, filters), [workouts, filters])
  const filtersActive = filters.type !== "all" || Boolean(filters.from || filters.to)

  const statsWorkouts = statsSource === "all" ? workouts : filteredWorkouts
  // As a day, so that at midnight the cards change too.
  const todayIso = useToday()
  const todayDate = useMemo(() => parseLocalDate(todayIso), [todayIso])
  const today = useMemo(() => todaysWorkout(weekly.plan, workouts, todayDate), [weekly.plan, workouts, todayDate])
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

  // AUTH (the stored user is read in useState above; Supabase confirms or clears it here)
  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (data.session) {
        const u = data.session.user
        const userInfo = { userId: u.id, email: u.email }
        setUser(userInfo)
        browserStorage()?.setItem("user", JSON.stringify(userInfo))
      } else if (!isSessionUnreachable(error)) {
        setUser(null)
        forgetUser()
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session?.user) {
          const u = session.user
          const userInfo = { userId: u.id, email: u.email }
          setUser(userInfo)
          browserStorage()?.setItem("user", JSON.stringify(userInfo))
        } else if (event !== "INITIAL_SESSION") {
          // INITIAL_SESSION has no session also when an old one can't be renewed offline;
          // getSession above says which it is.
          setUser(null)
          forgetUser()
        }
      }
    )

    return () => listener.subscription.unsubscribe()
  }, [])

  const handleLogin = (userInfo) => {
    setUser(userInfo)
    browserStorage()?.setItem("user", JSON.stringify(userInfo))
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await signOut(supabase)
    } finally {
      setLoggingOut(false)
    }
    setUser(null)
    restTimer.stop()
    // Once the browser's copy of the assigned muscles mirrors an account, it goes with the user.
    if (browserCopyIsFromAccount(browserStorage())) setPreferences((p) => ({ ...p, exerciseMuscles: {} }))
    setPage("overview")
    forgetUser()
  }

  const resetEditing = () => {
    formRef.current += 1
    setSaving(false)
    setSaveError("")
    setSaveNote("")
    setRestoredDraft(null)
    setFocusForm(false)
    setPlannedExercises([])
    setEditingId(null)
    setEditedVersion(null)
    setCurrentDate("")
    setCurrentType("push")
    setCurrentExercises([])
    setCurrentNote("")
  }

  const closeForm = () => {
    resetEditing()
    setView("dashboard")
  }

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
    if (historyOf === null) closeForm() // the browser closes the history over it
  })
  useEffect(() => {
    if (!dialogOpen) return
    const onKey = (e) => {
      if (e.key === "Escape") onEscape()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dialogOpen])

  // The draft of a workout that is saved now, unless something was typed into it since.
  const clearSavedDraft = (id, version, isLast) => {
    const draft = loadDraft(browserStorage(), user.userId)
    if (!draft || (editingId !== null && draft.id !== id)) return
    if (isLast || sameVersion(draft, sanitizeDraft(version))) clearDraft(browserStorage(), user.userId)
  }

  // On failure the form stays open with the error, so what was typed isn't lost. It also stays when
  // something was typed while the save was on its way (hasNewer), and goes on from what was saved.
  const handleSave = async (values, hasNewer) => {
    const form = formRef.current
    const isOpen = () => formRef.current === form
    const version = versionOf(values)
    const { sent } = newWorkoutRef.current
    let id = editingId ?? newWorkoutRef.current.id
    setSaving(true)
    setSaveError("")
    setSaveNote("")
    try {
      if (editingId !== null) {
        if (!sameVersion(editedVersion, version)) await changeWorkout(id, editedVersion, version)
      } else if (id === null) {
        id = await insertWorkout(version)
      } else {
        const known = sent.length ? [null, ...sent] : []
        const from = sent.at(-1) ?? null
        sent.push(version)
        await changeWorkout(id, from, version, known)
      }
    } catch (err) {
      console.error("Chyba při ukládání:", err)
      if (isOpen()) {
        setSaving(false)
        setSaveError(t("Nepovedlo se uložit trénink: ") + (id === null && isNetworkError(err) ? t(OFFLINE_FULL) : err.message))
      } else if (editingId !== null) {
        // Nobody would see the error, and an edit has no draft: the list shows it instead.
        queueChange(browserStorage(), user.userId, { id, from: editedVersion, next: version, tried: true })
        refreshQueue()
        syncPending()
      }
      return
    }
    const isLast = isOpen() && !hasNewer()
    clearSavedDraft(id, version, isLast)
    if (isLast) {
      workout.finish()
      closeForm()
      if (editingId === null) {
        const saved = { id, ...version }
        const summary = summarizeWorkout(saved, workouts, goals.all)
        if (summary.lifts.length) setFinished({ workout: saved, summary, waiting: isQueued(browserStorage(), user.userId, id) })
      }
    } else if (isOpen()) {
      setSaving(false)
      setSaveNote(t(SAVE_AGAIN))
      setEditingId(id)
      setEditedVersion(version)
      setView("editWorkout")
    }
  }

  // Saves the workouts from a CSV import in one request, so either all of them
  // are saved or none. Returns how many were saved; throws on failure, and
  // Settings shows the error.
  // Another user (or sign-out): read that user's record while rendering, React's pattern
  // for state that follows a prop, so there's no frame with the previous user's import.
  const userId = user?.userId ?? null
  if (lastImportState.userId !== userId) {
    setLastImportState({ userId, record: userId ? loadLastImport(browserStorage(), userId) : null })
  }
  const lastImport = lastImportState.userId === userId ? lastImportState.record : null
  const lastImportIds = presentImportIds(lastImport, workouts)

  // Deletes the last import's workouts that still exist. Returns how many were deleted;
  // throws on failure, after removing those that were deleted before it.
  const handleUndoImport = async () => {
    const storage = browserStorage()
    let deleted = []
    try {
      deleted = await deleteWorkoutsByIds(supabase, user.userId, lastImportIds)
      clearLastImport(storage, user.userId)
      setLastImportState({ userId: user.userId, record: null })
      return deleted.length
    } catch (err) {
      deleted = err.deleted ?? []
      const rest = lastImportIds.filter((id) => !deleted.includes(id))
      setLastImportState({ userId: user.userId, record: saveLastImport(storage, user.userId, { ...lastImport, ids: rest }) })
      throw err
    } finally {
      const gone = new Set(deleted.map(String))
      forgetChanges(storage, user.userId, deleted)
      refreshQueue()
      log.touch()
      setRows((prev) => prev.filter((w) => !gone.has(String(w.id))))
    }
  }

  const handleImport = async (imported, { fileName = "" } = {}) => {
    const payload = imported.map((w, i) => ({
      user_id: user.userId,
      date: w.date,
      type: w.type,
      note: w.note,
      exercises: w.exercises.map((ex, j) => ({ ...ex, id: Date.now() + i * 1000 + j + Math.random() })),
    }))
    const { data, error } = await supabase.from("workouts").insert(payload).select()
    if (error) throw new Error(error.message)
    const saved = data || []
    log.touch()
    setRows((prev) => [...saved, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)))
    const record = saveLastImport(browserStorage(), user.userId, { fileName, ids: saved.map((w) => w.id) })
    // Even if the browser couldn't store it, this session can still undo the import.
    setLastImportState({ userId: user.userId, record: record ?? sanitizeLastImport({ fileName, ids: saved.map((w) => w.id), at: new Date().toISOString() }) })
    return saved.length
  }

  // Opens an empty form for a new workout, or one with a draft.
  const startNewWorkout = (draft) => {
    const id = draft?.id ?? globalThis.crypto?.randomUUID?.() ?? null
    if (newWorkoutRef.current.id !== id || id === null) newWorkoutRef.current = { id, sent: [] }
    setRestoredDraft(draft)
    setFormRound((n) => n + 1)
  }

  // A new workout starts as today's: today's date and, on a training day, the
  // planned type with last time's exercises as one-tap choices ("Dnešní cviky").
  const handleNewWorkout = () => {
    resetEditing()
    setCurrentDate(today.date)
    if (today.type !== "off") {
      setCurrentType(today.type)
      setPlannedExercises(today.exerciseNames)
    }
    // A workout left unsaved (reload, closed tab, closed dialog) comes back.
    const draft = loadDraft(browserStorage(), user.userId)
    startNewWorkout(draft)
    setView("newWorkout")
  }

  // Keeps the new workout in the browser after every change; edits of saved workouts don't.
  const userIdForDraft = user?.userId
  const handleDraftChange = useCallback(
    (values) => {
      if (userIdForDraft) saveDraft(browserStorage(), userIdForDraft, { ...values, id: newWorkoutRef.current.id })
    },
    [userIdForDraft],
  )

  // Throws the draft away and starts again as today's workout (the form remounts).
  const handleDiscardDraft = () => {
    clearDraft(browserStorage(), user.userId)
    formRef.current += 1
    setSaving(false)
    startNewWorkout(null)
    setFocusForm(true)
  }

  const handleEditWorkout = (id) => {
    const workout = workouts.find((w) => w.id === id)
    if (!workout || workout.conflict) return
    // The list has the account's version; one that is just being saved is newer.
    const onItsWay = log.versionOnItsWay(id)
    const version = onItsWay === undefined ? versionOf(workout) : onItsWay // null: it is being deleted
    if (!version) return
    resetEditing()
    setFormRound((n) => n + 1)
    setEditingId(id)
    setEditedVersion(version)
    setCurrentDate(version.date || "")
    setCurrentType(version.type || "push")
    setCurrentExercises(version.exercises || [])
    setCurrentNote(version.note || "")
    setView("editWorkout")
  }

  // WorkoutList asks for confirmation in the card and shows a failure there. Returns false when
  // the deletion waits for the connection and the card stays.
  const handleDeleteWorkout = async (id) => {
    const workout = workouts.find((w) => w.id === id)
    if (!workout) return true
    try {
      const deleted = await changeWorkout(id, versionOf(workout), null)
      if (editingId === id) resetEditing()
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
        <Login onLogin={handleLogin} />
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
        onEdit={handleEditWorkout}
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
      onImport={handleImport}
      lastImport={lastImport && lastImportIds.length ? { fileName: lastImport.fileName, at: lastImport.at, count: lastImportIds.length } : null}
      onUndoImport={handleUndoImport}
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
    <div key="dialog" className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeForm()}>
      <WorkoutForm
        key={formRound}
        initialDate={restoredDraft?.date || currentDate}
        initialType={restoredDraft?.type ?? currentType}
        initialExercises={restoredDraft?.exercises ?? currentExercises}
        initialNote={restoredDraft?.note ?? currentNote}
        initialDone={restoredDraft?.done}
        onDraftChange={editingId === null ? handleDraftChange : undefined}
        restoredDraft={restoredDraft}
        onDiscardDraft={handleDiscardDraft}
        focusOnMount={focusForm}
        units={units}
        saving={saving}
        saveError={saveError}
        saveNote={saveNote}
        history={formHistory}
        onOpenExercise={setHistoryOf}
        goals={goals.all}
        notes={notes.all}
        repRange={preferences.repRange}
        exerciseRepRanges={preferences.exerciseRepRanges}
        onRepRangeChange={(name, range) =>
          setPreferences((p) => ({ ...p, exerciseRepRanges: withExerciseRepRange(p.exerciseRepRanges, name, range) }))
        }
        plannedExercises={plannedExercises}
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
        onCancel={closeForm}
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
          handleEditWorkout={handleEditWorkout}
          handleNewWorkout={handleNewWorkout}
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
          handleNewWorkout={handleNewWorkout}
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
