// src/App.jsx
import { useState, useEffect, useEffectEvent, useMemo, useRef, useCallback } from "react"
import "./App.css"
import WorkoutForm from "./components/WorkoutForm"
import WorkoutList from "./components/WorkoutList"
import WorkoutFilters from "./components/WorkoutFilters"
import StatsSummary from "./components/StatsSummary"
import PersonalRecords from "./components/PersonalRecords"
import MuscleVolume from "./components/MuscleVolume"
import DemoNote from "./components/DemoNote"
import ExerciseHistory from "./components/ExerciseHistory"
import ProgressChart from "./components/ProgressChart"
import WeeklyPlan from "./components/WeeklyPlan"
import PlanAdherence from "./components/PlanAdherence"
import WorkoutSummary from "./components/WorkoutSummary"
import TrainingCalendar from "./components/TrainingCalendar"
import TodayCard from "./components/TodayCard"
import RestTimerPanel from "./components/RestTimerPanel"
import RestTimer from "./components/RestTimer"
import Settings from "./components/Settings"
import InstallOffer from "./components/InstallOffer"
import Login from "./components/Login"
import Icon from "./components/Icon"
import { createDefaultWeeklyPlan } from "./lib/weeklyPlan"
import {
  loadWeeklyPlan,
  loadPlanHistory,
  saveWeeklyPlan,
  createLatestSaver,
} from "./lib/weeklyPlanStore"
import { useToday } from "./lib/useToday"
import { todaysWorkout } from "./lib/todaysWorkout"
import { useRestTimer, restSecondsFromPreference, signalRestDone, DEFAULT_REST_SECONDS } from "./lib/restTimer"
import { loadFontTheme } from "./lib/fonts"
import { supabase } from "./supabaseClient"
import { filterWorkouts, parseLocalDate, EMPTY_FILTERS } from "./lib/stats"
import { DEMO_USER, isDemo } from "./lib/demoMode"
import { browserStorage, loadPreferences, savePreferences, resolveLayout, platesKey, withExerciseMuscle, withExerciseRepRange, withPlateLoading } from "./lib/preferences"
import { useWakeLock } from "./lib/wakeLock"
import { useWorkoutInProgress } from "./lib/workoutSession"
import { useRestNotifications, showRestDoneNotification, closeRestNotifications } from "./lib/restNotification"
import { useMediaQuery } from "./lib/useMediaQuery"
import { loadTemplates, saveTemplate, deleteTemplate, templateFromWorkout, templateSaveName, withTemplate } from "./lib/templates"
import { browserCopyIsFromAccount, createSerialQueue, saveExerciseMuscle, syncExerciseMuscles, withEdits } from "./lib/exerciseMusclesStore"
import { exerciseKey } from "./lib/plates"
import { loadDraft, saveDraft, clearDraft, sanitizeDraft, dayTimeText } from "./lib/workoutDraft"
import {
  changeTemplatesCopy,
  changeWorkoutsCopy,
  clearCopies,
  loadHistoryCopy,
  loadPlanCopy,
  loadTemplatesCopy,
  loadWorkoutsCopy,
  saveHistoryCopy,
  savePlanCopy,
  saveTemplatesCopy,
  saveWorkoutsCopy,
} from "./lib/deviceCopy"
import { standingRecords } from "./lib/records"
import { summarizeWorkout } from "./lib/workoutSummary"
import { goalFor, goalStore, goalsKey, loadGoals, renameGoal, saveGoal } from "./lib/goals"
import { mergeSettings } from "./lib/settingsFile"
import { exerciseNotes } from "./lib/exerciseNotes"
import { planRename, renameInPreferences, renameInTemplates } from "./lib/renameExercise"
import { addPending, isNetworkError, pendingKey, pendingText, refusedText } from "./lib/pendingWorkouts"
import {
  changesKey,
  changesText,
  conflictsText,
  forgetChanges,
  isQueued,
  queueChange,
  readQueue,
  refusedChangesText,
  resolveConflict,
  sameVersion,
  undoChange,
  versionOf,
  withQueue,
} from "./lib/pendingChanges"
import { applyChange, sendQueue } from "./lib/workoutSync"
import { inOneTab } from "./lib/otherTabs"
import { isSessionUnreachable, requireSession, signOut } from "./lib/session"
import { useAppUpdate } from "./lib/appUpdate"
import { formatSets, formatWarmups, groupExercises } from "./lib/setLog"
import { formatWorkoutDate } from "./lib/format"
import { workoutTypeLabel } from "./lib/workoutTypes"
import { hasWarmups } from "./lib/warmups"
import { useOnline } from "./lib/useOnline"
import { useInstall, OFFER_AFTER_WORKOUTS } from "./lib/installApp"
import { loadLastImport, saveLastImport, clearLastImport, presentImportIds, deleteWorkoutsByIds, sanitizeLastImport } from "./lib/lastImport"
import { msg, t, useLanguage } from "./lib/i18n.js"

// Below this width "auto" layout switches to the mobile layout.
const NARROW_VIEWPORT = "(max-width: 760px)"
// The history list shows this many workouts, then "Zobrazit další".
const WORKOUTS_PAGE_SIZE = 10

const MOBILE_NAV = [
  { page: "overview", label: msg("Přehled"), icon: "home" },
  { page: "workouts", label: msg("Tréninky"), icon: "list" },
  { page: "plan", label: msg("Plán"), icon: "calendar" },
  { page: "settings", label: msg("Nastavení"), icon: "settings" },
]

const DESKTOP_NAV = [
  { page: "overview", label: msg("Přehled"), icon: "home" },
  { page: "settings", label: msg("Nastavení"), icon: "settings" },
]

const OFFLINE_LIST = msg("Nejde se připojit. Uložené tréninky se načtou, až bude signál. Nový trénink si můžeš zapsat i teď.")

// The list comes from the copy in the browser (lib/deviceCopy.js), and why the account's isn't here.
function copyText({ at, partial }, reason) {
  const when = dayTimeText(new Date(at))
  const from = partial ? t("novější tréninky uložené v zařízení z {when}", { when }) : t("tréninky uložené v zařízení z {when}", { when })
  if (reason === OFFLINE_LIST) return t("Nejde se připojit. Vidíš {from}. Zapisovat a upravovat můžeš i teď.", { from })
  return t("{reason}. Vidíš {from}.", { reason, from })
}

// What is known about a user's account before it answers: the copy from the last visit. `workouts` is
// { rows, at, partial }: at null means they were never loaded.
function openAccount(userId) {
  const copy = userId ? loadWorkoutsCopy(browserStorage(), userId) : null
  return {
    userId,
    workouts: { rows: copy?.workouts ?? [], at: copy?.at ?? null, partial: copy?.partial ?? false },
    templates: (userId && loadTemplatesCopy(browserStorage(), userId)) || [],
  }
}

// The user is gone from this device, and the copies of the account with them.
function forgetUser() {
  browserStorage()?.removeItem("user")
  clearCopies(browserStorage())
}
const OFFLINE_FULL = msg("nejde se připojit a nevešel se ani do fronty v prohlížeči. Nech formulář otevřený a zkus to znovu, až se připojíš.")
const SAVE_AGAIN = msg("První verze je uložená. Od té doby přibyly změny, ulož je taky.")
// Why a change couldn't be queued (queueChange in lib/pendingChanges.js).
const QUEUE_ERRORS = {
  full: msg("ve frontě už čeká příliš mnoho změn, nejdřív se musí odeslat"),
  storage: msg("změna musí počkat v prohlížeči, ale jeho úložiště je plné nebo vypnuté. Uvolni ho, nebo to zkus znovu s připojením"),
  conflict: msg("nejdřív v seznamu vyber, která verze tréninku platí"),
}

// The account has another version, but the browser can't keep both for the lifter to choose.
function unkeptConflictText(theirs, units) {
  const advice = t("Obě verze nejde nechat vedle sebe, úložiště prohlížeče je plné nebo vypnuté")
  if (!theirs) return t("trénink mezitím někdo jinde smazal, proto se nic neuložilo. {advice}.", { advice })
  const exercises = groupExercises(theirs.exercises).map(({ name, entries }) => {
    const warmups = formatWarmups(entries, units)
    return [name, formatSets(entries, units), warmups && t("(rozcvička {warmups})", { warmups })].filter(Boolean).join(" ")
  })
  const version = [formatWorkoutDate(theirs.date), workoutTypeLabel(theirs.type), ...exercises, theirs.note].filter(Boolean).join(", ")
  return t("trénink se mezitím jinde změnil, proto se nic nepřepsalo. V účtu je: {version}. {advice}. Seznam už ukazuje verzi z účtu, změny udělej v ní.", { version, advice })
}

// Puts the account's version of a workout into the loaded ones (null: it's not there).
function withRow(rows, id, row) {
  const same = (w) => String(w.id) === String(id)
  if (!row) return rows.filter((w) => !same(w))
  return rows.some(same) ? rows.map((w) => (same(w) ? row : w)) : [row, ...rows]
}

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
  // The workouts and templates as they are in the account (or were, in the browser's copy), read
  // again whenever the user changes. What waits in the browser is laid over the workouts below.
  const [account, setAccount] = useState(() => ({ ...openAccount(null), userId: undefined }))
  // Counts the rows written since: a load that started before one of them has old data.
  const writesRef = useRef(0)
  const [editingId, setEditingId] = useState(null)
  // The version the open form started from.
  const [editedVersion, setEditedVersion] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState("")
  // Bumped to load again what failed to load: the workouts by "Zkusit znovu", all of them
  // when the connection comes back.
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [templatesAttempt, setTemplatesAttempt] = useState(0)
  const [musclesAttempt, setMusclesAttempt] = useState(0)
  const [planAttempt, setPlanAttempt] = useState(0)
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
  // Saves of a workout that haven't been answered: id -> { done, versions }, the versions being the
  // one it started from and the ones sent since. A later change of the workout builds on them.
  const savesRef = useRef(new Map())
  // The new workout in the form: { id, sent }. It keeps its id until it's saved, so another attempt
  // can't make a second row. sent: versions that may have arrived although an error came back.
  const newWorkoutRef = useRef({ id: null, sent: [] })
  // New workouts, edits and deletions waiting in the browser (lib/pendingChanges.js), read again
  // whenever the user changes, and sending them: { busy, error }.
  const [queue, setQueue] = useState(() => readQueue(browserStorage(), user?.userId ?? null))
  const [pendingSync, setPendingSync] = useState({ busy: false, error: "" })
  // The user whose queue is being sent.
  const syncingRef = useRef(null)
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
  const [weeklyPlan, setWeeklyPlan] = useState(createDefaultWeeklyPlan)
  // Plans of past weeks, for the adherence chart (lib/planHistory.js). Loaded once:
  // a change made now only applies to this week, which uses weeklyPlan anyway.
  const [planHistory, setPlanHistory] = useState([])
  // { state: "idle" | "loading" | "load-error" | "saving" | "saved" | "error", message? }
  const [planStatus, setPlanStatus] = useState({ state: "idle" })
  const planSaverRef = useRef(null)
  // The plan on screen is the lifter's own, from the browser's copy, not the default one.
  const [planFromCopy, setPlanFromCopy] = useState(false)
  // Workout templates (lib/templates.js) are in `account`; templatesError when they couldn't be
  // loaded, e.g. before the migration is run: the app works on without them.
  const [templatesError, setTemplatesError] = useState("")
  // The last CSV import (lib/lastImport.js) of the signed-in user, kept in the browser:
  // { userId, record }, read again whenever the user changes.
  const [lastImportState, setLastImportState] = useState({ userId: null, record: null })
  // Muscles assigned by hand live in the account (lib/exerciseMusclesStore.js), with
  // preferences.exerciseMuscles as the browser's copy. For the signed-in user:
  // { userId, status: "loading" | "account" | "local", edits made before "account", save queue }.
  const musclesSyncRef = useRef(null)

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
  if (queue.userId !== queueUserId) setQueue(readQueue(browserStorage(), queueUserId))
  if (account.userId !== queueUserId) {
    const plan = queueUserId ? loadPlanCopy(browserStorage(), queueUserId) : null
    setAccount(openAccount(queueUserId))
    setWeeklyPlan(plan ?? createDefaultWeeklyPlan())
    setPlanFromCopy(plan !== null)
    setPlanHistory(queueUserId ? loadHistoryCopy(browserStorage(), queueUserId) : [])
  }
  // Goals of the user by exercise (lib/goals.js), read again whenever the user changes.
  const [goalState, setGoalState] = useState({ userId: null, goals: {} })
  if (goalState.userId !== queueUserId) setGoalState({ userId: queueUserId, goals: queueUserId ? loadGoals(browserStorage(), queueUserId) : {} })
  const { goals } = goalState
  // Notes and rests of single exercises, in the same way (lib/exerciseNotes.js).
  const [notesState, setNotesState] = useState({ userId: null, notes: {} })
  if (notesState.userId !== queueUserId) setNotesState({ userId: queueUserId, notes: queueUserId ? exerciseNotes.load(browserStorage(), queueUserId) : {} })
  const { notes } = notesState
  const handleNoteChange = useCallback(
    (value) => {
      const next = exerciseNotes.save(browserStorage(), queueUserId, historyOf, value)
      if (next) setNotesState({ userId: queueUserId, notes: next })
      return next !== null
    },
    [queueUserId, historyOf],
  )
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
    const movedGoals = renameGoal(browserStorage(), queueUserId, historyOf, plan.to)
    if (movedGoals) setGoalState({ userId: queueUserId, goals: movedGoals })
    const movedNotes = exerciseNotes.rename(browserStorage(), queueUserId, historyOf, plan.to)
    if (movedNotes) setNotesState({ userId: queueUserId, notes: movedNotes })
    setHistoryOf((open) => (open === historyOf ? plan.to : open)) // unless it was closed meanwhile
  }

  const handleGoalChange = useCallback(
    (goal) => {
      const next = saveGoal(browserStorage(), queueUserId, historyOf, goal)
      if (next) setGoalState({ userId: queueUserId, goals: next })
      return next !== null
    },
    [queueUserId, historyOf],
  )
  const { rows } = account.workouts
  const { templates } = account
  // Changes that reached the account go into the state (unless another user has signed in since)
  // and into the browser's copy.
  const setRows = useCallback(
    (update) => {
      setAccount((prev) =>
        prev.userId === queueUserId ? { ...prev, workouts: { ...prev.workouts, rows: update(prev.workouts.rows) } } : prev,
      )
      changeWorkoutsCopy(browserStorage(), queueUserId, update)
    },
    [queueUserId],
  )
  const setTemplates = useCallback(
    (update) => {
      setAccount((prev) => (prev.userId === queueUserId ? { ...prev, templates: update(prev.templates) } : prev))
      changeTemplatesCopy(browserStorage(), queueUserId, update)
    },
    [queueUserId],
  )
  // Everything below goes through the whole log, so it is done again only when that changes: the cards
  // are memoized, and rendering App (the timer, the form, a tab) must give them the same props.
  const listed = useMemo(() => withQueue(rows, queue, queueUserId), [rows, queue, queueUserId])
  // One waiting to be deleted is only in the list, so it can be taken back.
  const workouts = useMemo(() => listed.filter((w) => w.change !== "delete"), [listed])

  const filteredWorkouts = useMemo(() => filterWorkouts(workouts, filters), [workouts, filters])
  const filtersActive = filters.type !== "all" || Boolean(filters.from || filters.to)

  const statsWorkouts = statsSource === "all" ? workouts : filteredWorkouts
  // As a day, so that at midnight the cards change too.
  const todayIso = useToday()
  const todayDate = useMemo(() => parseLocalDate(todayIso), [todayIso])
  const today = useMemo(() => todaysWorkout(weeklyPlan, workouts, todayDate), [weeklyPlan, workouts, todayDate])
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
    setPendingSync({ busy: false, error: "" })
    setLoadError("")
    setPlanStatus({ state: "idle" })
    setTemplatesError("")
    // Once the browser's copy of the assigned muscles mirrors an account, it goes with the user.
    if (browserCopyIsFromAccount(browserStorage())) setPreferences((p) => ({ ...p, exerciseMuscles: {} }))
    setPage("overview")
    forgetUser()
  }

  const applyRow = useCallback((id, row) => {
    writesRef.current += 1
    setRows((prev) => withRow(prev, id, row))
  }, [setRows])

  const refreshQueue = useCallback(() => setQueue(readQueue(browserStorage(), queueUserId)), [queueUserId])

  // Sends what waits in the browser (lib/workoutSync.js), one run at a time. A lost connection
  // says nothing: the list still marks what is waiting.
  const syncPending = useCallback(async () => {
    if (!queueUserId || syncingRef.current === queueUserId) return
    if (globalThis.navigator?.onLine === false) return
    const waiting = readQueue(browserStorage(), queueUserId)
    if (!waiting.added.length && !waiting.changes.some((c) => !c.conflict)) return
    syncingRef.current = queueUserId
    setPendingSync({ busy: true, error: "" })
    let message = ""
    try {
      // Two tabs could send the same workout, and the slower one bring it back after it was deleted.
      await inOneTab(`fitness.sync.${queueUserId}`, () =>
        sendQueue(supabase, browserStorage(), queueUserId, { onRow: applyRow, onQueue: refreshQueue }),
      )
    } catch (err) {
      if (!isNetworkError(err)) message = t("Nepovedlo se odeslat trénink: ") + (err?.message || t("neznámá chyba"))
    }
    // Another user has signed in and is sending theirs.
    if (syncingRef.current !== queueUserId) return
    syncingRef.current = null
    refreshQueue()
    setPendingSync({ busy: false, error: message })
  }, [queueUserId, applyRow, refreshQueue])

  // Send the queue whenever the connection comes back (and after the workouts load, above).
  useEffect(() => {
    window.addEventListener("online", syncPending)
    return () => window.removeEventListener("online", syncPending)
  }, [syncPending])

  // Another tab changed the queue. What it sent is in the account now, so load that.
  useEffect(() => {
    const onStorage = (e) => {
      if (queueUserId && e.key === goalsKey(queueUserId)) setGoalState({ userId: queueUserId, goals: loadGoals(browserStorage(), queueUserId) })
      if (queueUserId && e.key === exerciseNotes.keyFor(queueUserId)) setNotesState({ userId: queueUserId, notes: exerciseNotes.load(browserStorage(), queueUserId) })
      if (!queueUserId || ![pendingKey(queueUserId), changesKey(queueUserId), null].includes(e.key)) return
      const next = readQueue(browserStorage(), queueUserId)
      const left = new Set([...next.added, ...next.changes].map((item) => String(item.id)))
      setQueue(next)
      if ([...queue.added, ...queue.changes].some((item) => !left.has(String(item.id)))) setLoadAttempt((n) => n + 1)
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [queueUserId, queue])

  // LOAD WORKOUTS
  useEffect(() => {
    if (!user) return
    // A slow answer for an earlier user or attempt must not overwrite a newer one.
    let cancelled = false

    const fetchWorkouts = async () => {
      try {
        setLoading(true)
        setLoadError("")
        await requireSession(supabase, user.userId)
        // Something was written while the answer was on its way: it may be out of date already.
        for (let writes = -1; !cancelled && writes !== writesRef.current; ) {
          writes = writesRef.current
          const { data, error } = await supabase
            .from("workouts")
            .select("*")
            .eq("user_id", user.userId)
            .order("date", { ascending: false })

          if (error) throw error
          if (!cancelled && writes === writesRef.current) {
            const at = new Date().toISOString()
            const loaded = { rows: data || [], at, partial: false }
            saveWorkoutsCopy(browserStorage(), user.userId, { workouts: loaded.rows, at })
            setAccount((prev) => (prev.userId === user.userId ? { ...prev, workouts: loaded } : prev))
          }
        }
        if (!cancelled) syncPending()
      } catch (err) {
        console.error("Chyba při načítání:", err)
        if (!cancelled) setLoadError(isNetworkError(err) ? OFFLINE_LIST : t("Nepovedlo se načíst tréninky: ") + (err?.message || t("neznámá chyba")))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchWorkouts()
    return () => {
      cancelled = true
    }
  }, [user, loadAttempt, syncPending])

  // LOAD TEMPLATES
  useEffect(() => {
    if (!user) return
    let cancelled = false
    requireSession(supabase, user.userId)
      .then(() => loadTemplates(supabase, user.userId))
      .then((list) => {
        if (cancelled) return
        setAccount((prev) => (prev.userId === user.userId ? { ...prev, templates: list } : prev))
        saveTemplatesCopy(browserStorage(), user.userId, list)
        setTemplatesError("")
      })
      .catch((err) => {
        console.error("Chyba při načítání šablon:", err)
        if (!cancelled) setTemplatesError(err?.message || t("neznámá chyba"))
      })
    return () => {
      cancelled = true
    }
  }, [user, templatesAttempt])

  // LOAD ASSIGNED MUSCLES from the account. The first load on this device uploads the
  // browser's earlier choices (the account wins on a name it already has). Without the
  // table (migration not run) the browser's copy keeps working and a warning is logged.
  useEffect(() => {
    if (!user) return
    const userId = user.userId
    let cancelled = false
    // Choices made while the account couldn't be reached are saved to it now.
    const previous = musclesSyncRef.current
    const unsaved = previous?.userId === userId && previous.status !== "account" ? previous.edits : {}
    const sync = { userId, status: "loading", edits: unsaved, enqueue: createSerialQueue() }
    musclesSyncRef.current = sync
    const storage = browserStorage()
    requireSession(supabase, userId)
      .then(() => syncExerciseMuscles(supabase, userId, loadPreferences(storage).exerciseMuscles, storage))
      .then((map) => {
        if (cancelled) return
        sync.status = "account"
        for (const [name, muscle] of Object.entries(unsaved)) {
          sync
            .enqueue(() => saveExerciseMuscle(supabase, userId, name, muscle))
            .catch((err) => console.warn("Přiřazení partie se do účtu neuložilo:", err))
        }
        setPreferences((p) => ({ ...p, exerciseMuscles: withEdits(map, sync.edits) }))
      })
      .catch((err) => {
        if (cancelled) return
        sync.status = "local"
        console.warn("Přiřazené partie se nepovedlo načíst z účtu, zůstávají jen v prohlížeči:", err)
      })
    return () => {
      cancelled = true
    }
  }, [user, musclesAttempt])

  // A muscle chosen in the card ("" undoes it): kept in the browser at once and saved to
  // the account in order; if the account couldn't be loaded, once it is.
  const handleAssignMuscle = useCallback((name, muscle) => {
    setPreferences((p) => ({ ...p, exerciseMuscles: withExerciseMuscle(p.exerciseMuscles, name, muscle) }))
    const sync = musclesSyncRef.current
    if (!user || !sync) return
    if (sync.status !== "account") sync.edits = { ...sync.edits, [exerciseKey(name)]: muscle }
    if (sync.status === "local") return
    const userId = user.userId
    sync
      .enqueue(() => saveExerciseMuscle(supabase, userId, name, muscle))
      .catch((err) => console.warn("Přiřazení partie se do účtu neuložilo:", err))
  }, [user])

  // Saves a workout as a template under `name` (replacing one with that name).
  // Throws on failure; the list card shows the error.
  const handleSaveTemplate = async (workout, name) => {
    const template = templateFromWorkout(workout, templateSaveName(templates, name))
    if (!template) {
      throw new Error(hasWarmups(workout) ? t("trénink má jen rozcvičovací série a ty do šablony nepatří.") : t("Trénink nemá žádné cviky."))
    }
    const saved = await saveTemplate(supabase, user.userId, template)
    setTemplates((prev) => withTemplate(prev, saved))
    setTemplatesError("")
    return saved
  }

  const handleDeleteTemplate = async (id) => {
    await deleteTemplate(supabase, user.userId, id)
    setTemplates((prev) => prev.filter((t) => t.id !== id))
  }

  // LOAD WEEKLY PLAN, and set up saving it for this user
  useEffect(() => {
    if (!user) return
    const userId = user.userId
    let cancelled = false

    planSaverRef.current = createLatestSaver(
      async (plan) => {
        await saveWeeklyPlan(supabase, userId, plan, {
          onHistoryError: (error) => console.warn("Historie plánu se neuložila:", error),
        })
        if (!cancelled) savePlanCopy(browserStorage(), userId, plan)
      },
      (state, error) => {
        if (error) console.error("Chyba při ukládání plánu:", error)
        if (!cancelled) setPlanStatus({ state, message: error?.message })
      }
    )

    const fetchPlan = async () => {
      setPlanStatus({ state: "loading" })
      try {
        await requireSession(supabase, userId)
        const plan = await loadWeeklyPlan(supabase, userId)
        if (cancelled) return
        setWeeklyPlan(plan)
        setPlanFromCopy(false)
        savePlanCopy(browserStorage(), userId, plan)
        setPlanStatus({ state: "idle" })
      } catch (err) {
        console.error("Chyba při načítání plánu:", err)
        if (!cancelled) setPlanStatus({ state: "load-error", message: err.message })
      }
    }

    // Without the history (e.g. its migration wasn't run) the chart measures
    // every week by the current plan, so a failure here is only logged.
    const fetchHistory = async () => {
      try {
        await requireSession(supabase, userId)
        const history = await loadPlanHistory(supabase, userId)
        if (cancelled) return
        setPlanHistory(history)
        saveHistoryCopy(browserStorage(), userId, history)
      } catch (err) {
        console.warn("Historii plánu se nepovedlo načíst:", err)
      }
    }

    fetchPlan()
    fetchHistory()
    return () => {
      cancelled = true
      planSaverRef.current = null
    }
  }, [user, planAttempt])

  // The connection is back: load what couldn't be loaded without it.
  const planFailed = planStatus.state === "load-error"
  useEffect(() => {
    const onOnline = () => {
      if (loadError) setLoadAttempt((n) => n + 1)
      if (templatesError) setTemplatesAttempt((n) => n + 1)
      if (planFailed) setPlanAttempt((n) => n + 1)
      if (musclesSyncRef.current?.status === "local") setMusclesAttempt((n) => n + 1)
    }
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [loadError, templatesError, planFailed])

  const handlePlanChange = (plan) => {
    setWeeklyPlan(plan)
    planSaverRef.current?.(plan)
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

  const closeHistory = useCallback(() => setHistoryOf(null), [])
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

  // Saves a version of a workout, or deletes it (next: null): straight in the account when nothing
  // of it waits in the browser, else through the queue. `from` is the version the lifter saw (null: a
  // new workout), `known` others from this device that may be in the account. Only those are
  // replaced; when the account has another one, the list asks which to keep.
  // Returns true once it is in the account, false when it waits. Throws when neither worked.
  const changeWorkout = async (id, from, next, known = []) => {
    const saves = savesRef.current
    const earlier = saves.get(String(id))
    const seen = earlier ? earlier.versions.at(-1) : versionOf(from)
    const versions = [...known, ...(earlier?.versions ?? [])]
    const work = async () => {
      // The answer to the last save decides what this one replaces.
      await earlier?.done.catch(() => {})
      return writeWorkout(id, seen, versionOf(next), versions)
    }
    const save = { versions: [...versions, seen, versionOf(next)], done: work() }
    saves.set(String(id), save)
    try {
      return await save.done
    } finally {
      if (saves.get(String(id)) === save) saves.delete(String(id))
    }
  }

  const writeWorkout = async (id, from, next, known) => {
    const storage = browserStorage()
    const keep = ({ tried = false, conflict } = {}) => {
      if (!from && !known.length && !conflict && !isQueued(storage, user.userId, id) && !hasWarmups(next)) {
        if (!addPending(storage, user.userId, { id, ...next }, { unsent: !tried })) throw new Error(t(OFFLINE_FULL))
      } else {
        const problem = queueChange(storage, user.userId, { id, from, next, known, tried, conflict })
        if (problem && conflict) {
          applyRow(id, conflict.theirs)
          throw new Error(unkeptConflictText(conflict.theirs, units))
        }
        if (problem) throw new Error(t(QUEUE_ERRORS[problem]))
      }
      refreshQueue()
      return false
    }
    if (isQueued(storage, user.userId, id)) {
      keep()
      syncPending()
      return false
    }
    // Known to be offline: don't wait for a request (or a new session) that can't come.
    if (globalThis.navigator?.onLine === false) return keep()

    let sent = false
    let result
    try {
      await requireSession(supabase, user.userId)
      sent = true
      result = await applyChange(supabase, user.userId, { id, base: from, known, next })
    } catch (err) {
      // The request may have arrived even though its answer didn't.
      if (isNetworkError(err)) return keep({ tried: sent })
      throw err
    }
    if (result.conflict) return keep({ conflict: result.conflict })
    applyRow(id, result.row)
    return true
  }

  // Without crypto.randomUUID (plain http) the database makes the id, and the workout can't be queued.
  const insertWorkout = async (version) => {
    await requireSession(supabase, user.userId)
    const { data, error } = await supabase
      .from("workouts")
      .insert({ user_id: user.userId, ...version })
      .select()
      .single()
    if (error) throw error
    applyRow(data.id, data)
    return data.id
  }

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
        const summary = summarizeWorkout(saved, workouts, goals)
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
      writesRef.current += 1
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
    writesRef.current += 1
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
    const onItsWay = savesRef.current.get(String(id))
    const version = onItsWay ? onItsWay.versions.at(-1) : versionOf(workout)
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
    const merged = mergeSettings({ preferences, goals, notes }, file)
    const storage = browserStorage()
    if (!goalStore.write(storage, queueUserId, merged.goals) || !exerciseNotes.write(storage, queueUserId, merged.notes)) return false
    setPreferences(merged.preferences)
    setGoalState({ userId: queueUserId, goals: merged.goals })
    setNotesState({ userId: queueUserId, notes: merged.notes })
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
            onClick={() => setLoadAttempt((n) => n + 1)}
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
        onSaveTemplate={handleSaveTemplate}
        onOpenExercise={setHistoryOf}
        emptyText={emptyText}
        pageSize={WORKOUTS_PAGE_SIZE}
      />
    </>
  )

  const chart = <ProgressChart workouts={statsWorkouts} log={workouts} units={units} goals={goals} today={todayDate} />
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
      <PlanAdherence plan={weeklyPlan} workouts={workouts} today={todayDate} history={planHistory} />
      <WeeklyPlan
        plan={weeklyPlan}
        onChange={handlePlanChange}
        onDayClick={handlePlanDayClick}
        activeType={filters.type}
        status={planStatus}
        fromCopy={planFromCopy}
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
      onDeleteTemplate={handleDeleteTemplate}
      wakeLockStatus={wakeLockStatus}
      workoutActive={workout.active}
      notifyStatus={restNotify.status}
      onEnableNotify={restNotify.enable}
      demo={demo}
      installWay={install.way}
      onInstall={install.install}
      kept={{ preferences, goals, notes }}
      onLoadSettings={handleLoadSettings}
    />
  )

  // The whole log, whatever the filter: the question is about the exercise. The key is for the same reason as below.
  const exerciseHistory = historyOf !== null && (
    <ExerciseHistory key="exercise-history" name={historyOf} workouts={workouts} records={records} units={units} today={todayDate} goal={goalFor(goals, historyOf)} onGoalChange={handleGoalChange} note={exerciseNotes.find(notes, historyOf)} onNoteChange={handleNoteChange} onRename={dialogOpen ? undefined : handleRename} onClose={closeHistory} />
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
        goals={goals}
        notes={notes}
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

  // --- MOBILE LAYOUT: one section per tab, bottom navigation ---
  if (layout === "mobile") {
    const current = MOBILE_NAV.find((n) => n.page === page) ?? MOBILE_NAV[0]
    return (
      <div key={language} className="app-shell" data-layout="mobile" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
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

        {dialog}
        {exerciseHistory}
        {summary}
      </div>
    )
  }

  // --- DESKTOP LAYOUT: everything important on one dashboard ---
  const desktopPage = page === "settings" ? "settings" : "overview"
  return (
    <div key={language} className="app-shell" data-layout="desktop" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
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

      {dialog}
      {exerciseHistory}
      {summary}
    </div>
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

export default App
