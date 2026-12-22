// src/App.jsx
import { useState, useEffect, useRef, useCallback } from "react"
import "./App.css"
import WorkoutForm from "./components/WorkoutForm"
import WorkoutList from "./components/WorkoutList"
import WorkoutFilters from "./components/WorkoutFilters"
import StatsSummary from "./components/StatsSummary"
import PersonalRecords from "./components/PersonalRecords"
import MuscleVolume from "./components/MuscleVolume"
import ProgressChart from "./components/ProgressChart"
import WeeklyPlan from "./components/WeeklyPlan"
import PlanAdherence from "./components/PlanAdherence"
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
import { todaysWorkout } from "./lib/todaysWorkout"
import { useRestTimer, restSecondsFromPreference, signalRestDone, DEFAULT_REST_SECONDS } from "./lib/restTimer"
import { loadFontTheme } from "./lib/fonts"
import { supabase } from "./supabaseClient"
import { filterWorkouts, EMPTY_FILTERS } from "./lib/stats"
import { browserStorage, loadPreferences, savePreferences, resolveLayout, platesKey, withExerciseMuscle, withExerciseRepRange, withPlateLoading } from "./lib/preferences"
import { useWakeLock } from "./lib/wakeLock"
import { useWorkoutInProgress } from "./lib/workoutSession"
import { useRestNotifications, showRestDoneNotification, closeRestNotifications } from "./lib/restNotification"
import { useMediaQuery } from "./lib/useMediaQuery"
import { loadTemplates, saveTemplate, deleteTemplate, templateFromWorkout, templateSaveName, withTemplate } from "./lib/templates"
import { browserCopyIsFromAccount, createSerialQueue, saveExerciseMuscle, syncExerciseMuscles, withEdits } from "./lib/exerciseMusclesStore"
import { exerciseKey } from "./lib/plates"
import { loadDraft, saveDraft, clearDraft } from "./lib/workoutDraft"
import { addPending, isNetworkError, isRefusal, loadPending, markRefused, pendingRow, pendingText, refusedText, removePending } from "./lib/pendingWorkouts"
import { isSessionUnreachable, requireSession, signOut } from "./lib/session"
import { useAppUpdate } from "./lib/appUpdate"
import { useOnline } from "./lib/useOnline"
import { useInstall, OFFER_AFTER_WORKOUTS } from "./lib/installApp"
import { loadLastImport, saveLastImport, clearLastImport, presentImportIds, deleteWorkoutsByIds, sanitizeLastImport } from "./lib/lastImport"

// Below this width "auto" layout switches to the mobile layout.
const NARROW_VIEWPORT = "(max-width: 760px)"
// The history list shows this many workouts, then "Zobrazit další".
const WORKOUTS_PAGE_SIZE = 10

const MOBILE_NAV = [
  { page: "overview", label: "Přehled", icon: "home" },
  { page: "workouts", label: "Tréninky", icon: "list" },
  { page: "plan", label: "Plán", icon: "calendar" },
  { page: "settings", label: "Nastavení", icon: "settings" },
]

const DESKTOP_NAV = [
  { page: "overview", label: "Přehled", icon: "home" },
  { page: "settings", label: "Nastavení", icon: "settings" },
]

const OFFLINE_LIST = "Nejde se připojit. Uložené tréninky se načtou, až bude signál. Nový trénink si můžeš zapsat i teď."
const OFFLINE_EDIT = "Bez připojení se úprava neuloží. Nech formulář otevřený a zkus to znovu, až se připojíš."
const OFFLINE_FULL = "Nejde se připojit a trénink se nevešel ani do fronty v prohlížeči. Nech formulář otevřený a zkus to znovu, až se připojíš."

// Queued workouts (lib/pendingWorkouts.js) first, marked `pending`, then the loaded ones;
// one the server already has isn't shown twice.
function withPending(loaded, queue, userId) {
  const ids = new Set(loaded.map((w) => String(w.id)))
  const waiting = queue.filter((w) => !ids.has(w.id)).map((w) => ({ ...pendingRow(w), user_id: userId, pending: true, refusal: w.refusal }))
  return [...waiting, ...loaded]
}

const ownLoaded = (workouts, userId) => workouts.filter((w) => !w.pending && w.user_id === userId)

// The last signed-in user from localStorage, so a reload shows the dashboard
// straight away. Read once when App mounts (not in an effect, which would render
// the login screen first). Corrupt or blocked storage means "not signed in".
function loadStoredUser() {
  try {
    const stored = localStorage.getItem("user")
    return stored ? JSON.parse(stored) : null
  } catch {
    return null
  }
}

function App() {
  const [workouts, setWorkouts] = useState([])
  const [editingId, setEditingId] = useState(null)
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
  const [saveError, setSaveError] = useState("")
  // Sending the queue of workouts saved with no connection: { busy, error }.
  const [pendingSync, setPendingSync] = useState({ busy: false, error: "" })
  const syncingRef = useRef(false)
  // An unsaved new workout from the browser that the open form started from (lib/workoutDraft.js),
  // and a counter that remounts the form when the user throws the draft away.
  const [restoredDraft, setRestoredDraft] = useState(null)
  const [formRound, setFormRound] = useState(0)
  const [plannedExercises, setPlannedExercises] = useState([])

  const [view, setView] = useState("dashboard")
  const [page, setPage] = useState("overview")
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
  // Workout templates (lib/templates.js); templatesError when they couldn't be loaded,
  // e.g. before the migration is run: the app works on without them.
  const [templates, setTemplates] = useState([])
  const [templatesError, setTemplatesError] = useState("")
  // The last CSV import (lib/lastImport.js) of the signed-in user, kept in the browser:
  // { userId, record }, read again whenever the user changes.
  const [lastImportState, setLastImportState] = useState({ userId: null, record: null })
  // Muscles assigned by hand live in the account (lib/exerciseMusclesStore.js), with
  // preferences.exerciseMuscles as the browser's copy. For the signed-in user:
  // { userId, status: "loading" | "account" | "local", edits made before "account", save queue }.
  const musclesSyncRef = useRef(null)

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
  const restTimer = useRestTimer({ onDone: handleRestDone })
  const restSeconds = restSecondsFromPreference(preferences.restTimer)
  // A workout is in progress while the workout form is open or a rest is running / just ended.
  const workout = useWorkoutInProgress(view !== "dashboard" || restTimer.running || restTimer.finished)
  const wakeLockStatus = useWakeLock(
    preferences.keepAwake === "on" || (preferences.keepAwake === "workout" && workout.active)
  )

  const filteredWorkouts = filterWorkouts(workouts, filters)
  const filtersActive = filters.type !== "all" || Boolean(filters.from || filters.to)

  const statsWorkouts = statsSource === "all" ? workouts : filteredWorkouts
  const today = todaysWorkout(weeklyPlan, workouts)
  const todaysWorkouts = workouts.filter((w) => w.date === today.date)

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
        localStorage.setItem("user", JSON.stringify(userInfo))
      } else if (!isSessionUnreachable(error)) {
        setUser(null)
        localStorage.removeItem("user")
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (session?.user) {
          const u = session.user
          const userInfo = { userId: u.id, email: u.email }
          setUser(userInfo)
          localStorage.setItem("user", JSON.stringify(userInfo))
        } else if (event !== "INITIAL_SESSION") {
          // INITIAL_SESSION has no session also when an old one can't be renewed offline;
          // getSession above says which it is.
          setUser(null)
          localStorage.removeItem("user")
        }
      }
    )

    return () => listener.subscription.unsubscribe()
  }, [])

  const handleLogin = (userInfo) => {
    setUser(userInfo)
    localStorage.setItem("user", JSON.stringify(userInfo))
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    try {
      await signOut(supabase)
    } finally {
      setLoggingOut(false)
    }
    setUser(null)
    setWorkouts([])
    setPendingSync({ busy: false, error: "" })
    setLoadError("")
    setWeeklyPlan(createDefaultWeeklyPlan())
    setPlanHistory([])
    setPlanStatus({ state: "idle" })
    setTemplates([])
    setTemplatesError("")
    // Once the browser's copy of the assigned muscles mirrors an account, it goes with the user.
    if (browserCopyIsFromAccount(browserStorage())) setPreferences((p) => ({ ...p, exerciseMuscles: {} }))
    setPage("overview")
    localStorage.removeItem("user")
  }

  // Sends the workouts saved with no connection, oldest first, one run at a time. Each has
  // its id from the browser, so one that reached the server earlier isn't saved twice
  // (ignoreDuplicates). One the server refuses is marked with its message and the rest go on.
  // Any other failure stops the run; a lost connection says nothing (the list still marks them).
  const userIdForSync = user?.userId
  const syncPending = useCallback(async () => {
    if (!userIdForSync || syncingRef.current) return
    if (globalThis.navigator?.onLine === false) return
    const storage = browserStorage()
    const queue = loadPending(storage, userIdForSync)
    if (!queue.length) return
    syncingRef.current = true
    setPendingSync({ busy: true, error: "" })
    let message = ""
    try {
      await requireSession(supabase, userIdForSync)
      for (const item of [...queue].reverse()) {
        // Thrown away or sent from another tab in the meantime.
        if (!loadPending(storage, userIdForSync).some((w) => w.id === item.id)) continue
        const row = { ...pendingRow(item), user_id: userIdForSync }
        const { data, error, status } = await supabase
          .from("workouts")
          .upsert(row, { onConflict: "id", ignoreDuplicates: true })
          .select()
        if (error && isRefusal(status)) {
          const refusal = error.message || "neznámá chyba"
          markRefused(storage, userIdForSync, item.id, refusal)
          setWorkouts((prev) => prev.map((w) => (w.id === item.id ? { ...w, refusal } : w)))
          continue
        }
        if (error) throw error
        // A duplicate gives no row back; the server's copy is the one we sent.
        const saved = data?.[0] ?? row
        removePending(storage, userIdForSync, item.id)
        setWorkouts((prev) => prev.map((w) => (w.id === item.id ? saved : w)))
      }
    } catch (err) {
      if (!isNetworkError(err)) message = "Nepovedlo se odeslat trénink: " + (err?.message || "neznámá chyba")
    } finally {
      syncingRef.current = false
      setPendingSync({ busy: false, error: message })
    }
  }, [userIdForSync])

  // Send the queue whenever the connection comes back (and after the workouts load, above).
  useEffect(() => {
    window.addEventListener("online", syncPending)
    return () => window.removeEventListener("online", syncPending)
  }, [syncPending])

  // LOAD WORKOUTS
  useEffect(() => {
    if (!user) return
    // A slow answer for an earlier user or attempt must not overwrite a newer one.
    let cancelled = false

    const fetchWorkouts = async () => {
      try {
        setLoading(true)
        setLoadError("")
        // The queue doesn't wait for the connection, and nobody else's workouts stay on screen.
        setWorkouts((prev) => withPending(ownLoaded(prev, user.userId), loadPending(browserStorage(), user.userId), user.userId))
        await requireSession(supabase, user.userId)
        const { data, error } = await supabase
          .from("workouts")
          .select("*")
          .eq("user_id", user.userId)
          .order("date", { ascending: false })

        if (error) throw error
        if (!cancelled) setWorkouts(withPending(data || [], loadPending(browserStorage(), user.userId), user.userId))
        if (!cancelled) syncPending()
      } catch (err) {
        console.error("Chyba při načítání:", err)
        if (!cancelled) setLoadError(isNetworkError(err) ? OFFLINE_LIST : "Nepovedlo se načíst tréninky: " + (err?.message || "neznámá chyba"))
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
        setTemplates(list)
        setTemplatesError("")
      })
      .catch((err) => {
        console.error("Chyba při načítání šablon:", err)
        if (!cancelled) setTemplatesError(err?.message || "neznámá chyba")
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
  const handleAssignMuscle = (name, muscle) => {
    setPreferences((p) => ({ ...p, exerciseMuscles: withExerciseMuscle(p.exerciseMuscles, name, muscle) }))
    const sync = musclesSyncRef.current
    if (!user || !sync) return
    if (sync.status !== "account") sync.edits = { ...sync.edits, [exerciseKey(name)]: muscle }
    if (sync.status === "local") return
    const userId = user.userId
    sync
      .enqueue(() => saveExerciseMuscle(supabase, userId, name, muscle))
      .catch((err) => console.warn("Přiřazení partie se do účtu neuložilo:", err))
  }

  // Saves a workout as a template under `name` (replacing one with that name).
  // Throws on failure; the list card shows the error.
  const handleSaveTemplate = async (workout, name) => {
    const template = templateFromWorkout(workout, templateSaveName(templates, name))
    if (!template) throw new Error("Trénink nemá žádné cviky.")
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
      (plan) =>
        saveWeeklyPlan(supabase, userId, plan, {
          onHistoryError: (error) => console.warn("Historie plánu se neuložila:", error),
        }),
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
        if (!cancelled) setPlanHistory(history)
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
    setSaveError("")
    setRestoredDraft(null)
    setPlannedExercises([])
    setEditingId(null)
    setCurrentDate("")
    setCurrentType("push")
    setCurrentExercises([])
    setCurrentNote("")
  }

  const closeForm = () => {
    resetEditing()
    setView("dashboard")
  }

  // Escape closes the workout dialog.
  const dialogOpen = view !== "dashboard"
  useEffect(() => {
    if (!dialogOpen) return
    const onKey = (e) => {
      if (e.key === "Escape") {
        setSaveError("")
        setEditingId(null)
        setView("dashboard")
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [dialogOpen])

  // Returns true when saved. On failure the dialog stays open with the error,
  // so the user doesn't lose the workout they just typed in.
  const handleSave = async ({ date, type, exercises, note }) => {
    setSaveError("")
    const payload = {
      // A new workout gets its id here, so a retry after a lost connection can't save it twice.
      // randomUUID exists only on https and localhost; without it the database makes the id
      // (and the workout can't be queued).
      ...(editingId === null && globalThis.crypto?.randomUUID ? { id: globalThis.crypto.randomUUID() } : {}),
      user_id: user.userId,
      date,
      type,
      exercises,
      note,
    }

    try {
      // Known to be offline: don't wait for a request (or a new session) that can't come.
      if (globalThis.navigator?.onLine === false) throw new Error("Failed to fetch")
      await requireSession(supabase, user.userId)
      let result
      if (editingId === null) {
        result = await supabase.from("workouts").insert(payload).select().single()
      } else {
        result = await supabase
          .from("workouts")
          .update(payload)
          .eq("id", editingId)
          .eq("user_id", user.userId)
          .select()
          .single()
      }

      const { data: savedWorkout, error } = result
      if (error) throw error
      if (editingId === null) clearDraft(browserStorage(), user.userId)

      setWorkouts((prev) =>
        editingId === null
          ? [savedWorkout, ...prev]
          : prev.map((w) => (w.id === savedWorkout.id ? savedWorkout : w))
      )
      resetEditing()
      return true
    } catch (err) {
      // No connection: keep a new workout in the browser and send it later (syncPending).
      if (editingId === null && isNetworkError(err)) {
        const queued = addPending(browserStorage(), user.userId, payload)
        if (queued) {
          clearDraft(browserStorage(), user.userId)
          setWorkouts((prev) => withPending(prev.filter((w) => w.id !== queued.id), [queued], user.userId))
          resetEditing()
          return true
        }
      }
      console.error("Chyba při ukládání:", err)
      if (isNetworkError(err)) setSaveError(editingId === null ? OFFLINE_FULL : OFFLINE_EDIT)
      else setSaveError("Nepovedlo se uložit trénink: " + err.message)
      return false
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
      setWorkouts((prev) => prev.filter((w) => !gone.has(String(w.id))))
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
    setWorkouts((prev) => [...saved, ...prev].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)))
    const record = saveLastImport(browserStorage(), user.userId, { fileName, ids: saved.map((w) => w.id) })
    // Even if the browser couldn't store it, this session can still undo the import.
    setLastImportState({ userId: user.userId, record: record ?? sanitizeLastImport({ fileName, ids: saved.map((w) => w.id), at: new Date().toISOString() }) })
    return saved.length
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
    setRestoredDraft(loadDraft(browserStorage(), user.userId))
    setView("newWorkout")
  }

  // Keeps the new workout in the browser after every change; edits of saved workouts don't.
  const userIdForDraft = user?.userId
  const handleDraftChange = useCallback(
    (values) => {
      if (userIdForDraft) saveDraft(browserStorage(), userIdForDraft, values)
    },
    [userIdForDraft],
  )

  // Throws the draft away and starts again as today's workout (the form remounts).
  const handleDiscardDraft = () => {
    clearDraft(browserStorage(), user.userId)
    setRestoredDraft(null)
    setFormRound((n) => n + 1)
  }

  const handleEditWorkout = (id) => {
    const workout = workouts.find((w) => w.id === id)
    if (!workout || workout.pending) return
    setEditingId(id)
    setCurrentDate(workout.date || "")
    setCurrentType(workout.type || "push")
    setCurrentExercises(workout.exercises || [])
    setCurrentNote(workout.note || "")
    setView("editWorkout")
  }

  // WorkoutList asks for confirmation in the card and shows the error there, so this only
  // deletes, and rethrows a failure for the list to show.
  const handleDeleteWorkout = async (id) => {
    try {
      const { error } = await supabase
        .from("workouts")
        .delete()
        .eq("id", id)
        .eq("user_id", user.userId)

      if (error) throw new Error(error.message)

      setWorkouts((prev) => prev.filter((w) => w.id !== id))
      if (editingId === id) resetEditing()
    } catch (err) {
      console.error("Chyba při mazání:", err)
      throw err
    }
  }

  // Throws away a queued workout the server refused. The list has asked for confirmation.
  const handleDiscardPending = async (id) => {
    if (syncingRef.current) throw new Error("fronta se právě odesílá, zkus to za chvíli")
    removePending(browserStorage(), user.userId, id)
    setWorkouts((prev) => prev.filter((w) => w.id !== id))
  }

  const handlePlanDayClick = (_index, dayPlan) => {
    setFilters((prev) => ({ ...prev, type: dayPlan.type === "off" ? "all" : dayPlan.type }))
    setStatsSource("filtered")
    // On mobile the list is on its own tab, so show it.
    if (layout === "mobile") setPage("workouts")
  }

  // LOGIN VIEW
  if (!user) {
    return (
      <div className="app-shell" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
        <Login onLogin={handleLogin} />
      </div>
    )
  }

  // --- building blocks shared by both layouts ---

  const refusedCount = workouts.filter((w) => w.pending && w.refusal).length
  const pendingCount = workouts.filter((w) => w.pending).length
  const waitingCount = pendingCount - refusedCount
  // While offline the load may take a while to give up, so say it straight away.
  const loadMessage = loadError || (loading && !online ? OFFLINE_LIST : "")
  // Reloading loses the form and the rest timer, so not during a workout.
  const updateNote = appUpdate.ready && !workout.active && (
    <div className="alert load-error app-update" role="status">
      <span>Je tu nová verze aplikace.</span>
      <button className="btn btn-secondary btn-small" type="button" onClick={appUpdate.apply}>
        Načíst novou verzi
      </button>
    </div>
  )
  // Only to someone who uses the app, and when nothing else needs attention. On an iPhone the installed
  // app has its own storage, so a queue has to be sent from here first.
  const installOffer = (install.way === "prompt" || install.way === "ios") &&
    !install.dismissed &&
    !workout.active &&
    !appUpdate.ready &&
    !loading &&
    !loadMessage &&
    pendingCount === 0 &&
    workouts.length >= OFFER_AFTER_WORKOUTS && (
      <InstallOffer way={install.way} onInstall={install.install} onDismiss={install.dismiss} />
    )
  const listCount = filtersActive ? `${filteredWorkouts.length} z ${workouts.length}` : `${workouts.length}`

  const statsSummary = (
    <StatsSummary
      workouts={statsWorkouts}
      units={units}
      source={statsSource}
      onSourceChange={setStatsSource}
      filtersActive={filtersActive}
    />
  )

  const emptyText = loadMessage
    ? "Tréninky se nenačetly."
    : filtersActive
      ? "Filtru neodpovídá žádný trénink."
      : "Zatím žádné tréninky. Přidej první!"

  const workoutList = (
    <>
      {loadMessage && (
        <div className={`alert load-error${loadMessage === OFFLINE_LIST ? "" : " alert-error"}`} role="alert">
          <span>{loadMessage}</span>
          <button
            className="btn btn-secondary btn-small"
            type="button"
            onClick={() => setLoadAttempt((n) => n + 1)}
            disabled={loading}
          >
            Zkusit znovu
          </button>
        </div>
      )}
      {pendingCount > 0 && (
        <div className="alert load-error pending-sync" role="status">
          <span>
            {waitingCount > 0 && pendingText(waitingCount)} {refusedCount > 0 && refusedText(refusedCount)}
          </span>
          <button className="btn btn-secondary btn-small" type="button" onClick={syncPending} disabled={pendingSync.busy}>
            {pendingSync.busy ? "Odesílám…" : waitingCount > 0 ? "Odeslat teď" : "Odeslat znovu"}
          </button>
        </div>
      )}
      {pendingCount > 0 && pendingSync.error && (
        <div className="alert alert-error load-error" role="alert">
          {pendingSync.error}
        </div>
      )}
      <WorkoutList
        key={JSON.stringify(filters)} // a new filter starts from the first page again
        workouts={filteredWorkouts}
        units={units}
        onEdit={handleEditWorkout}
        onDelete={handleDeleteWorkout}
        onDiscard={handleDiscardPending}
        templates={templates}
        onSaveTemplate={handleSaveTemplate}
        emptyText={emptyText}
        pageSize={WORKOUTS_PAGE_SIZE}
      />
    </>
  )

  const chart = <ProgressChart workouts={statsWorkouts} units={units} />
  const records = <PersonalRecords workouts={statsWorkouts} units={units} />
  // Always the whole log: a week is a week, whatever the history filter shows.
  const muscles = (
    <MuscleVolume
      workouts={workouts}
      assigned={preferences.exerciseMuscles}
      onAssign={handleAssignMuscle}
    />
  )
  const plan = (
    <>
      <PlanAdherence plan={weeklyPlan} workouts={workouts} history={planHistory} />
      <WeeklyPlan
        plan={weeklyPlan}
        onChange={handlePlanChange}
        onDayClick={handlePlanDayClick}
        activeType={filters.type}
        status={planStatus}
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
      installWay={install.way}
      onInstall={install.install}
    />
  )

  const dialog = dialogOpen && (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && closeForm()}>
      <WorkoutForm
        key={editingId ?? `new-${formRound}`}
        initialDate={restoredDraft?.date || currentDate}
        initialType={restoredDraft?.type ?? currentType}
        initialExercises={restoredDraft?.exercises ?? currentExercises}
        initialNote={restoredDraft?.note ?? currentNote}
        onDraftChange={editingId === null ? handleDraftChange : undefined}
        restoredDraft={restoredDraft}
        onDiscardDraft={handleDiscardDraft}
        focusOnMount={formRound > 0}
        units={units}
        saveError={saveError}
        history={workouts.filter((w) => w.id !== editingId)}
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
        onSave={async (values) => {
          if (await handleSave(values)) {
            workout.finish()
            setView("dashboard")
          }
        }}
        onCancel={closeForm}
        isEditing={view === "editWorkout" && editingId !== null}
      />
    </div>
  )

  // --- MOBILE LAYOUT: one section per tab, bottom navigation ---
  if (layout === "mobile") {
    const current = MOBILE_NAV.find((n) => n.page === page) ?? MOBILE_NAV[0]
    return (
      <div className="app-shell" data-layout="mobile" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
        <header className="m-appbar">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="brand" size={18} />
          </span>
          <h1 className="m-title">{current.label}</h1>
          {!dialogOpen && current.page !== "overview" && <RestTimer timer={restTimer} compact />}
          {loading && <span className="loading-dot" role="status" aria-label="Načítám tréninky" />}
        </header>

        <main className="m-main">
          {updateNote}
          {/* Gym mode: only what you need between sets. Progress is under Tréninky → Pokrok. */}
          {current.page === "overview" && (
            <>
              <RestTimerPanel
                timer={restTimer}
                restSeconds={restSeconds}
                primary={todaysWorkouts.length > 0}
              />
              <TodayCard
                today={today}
                workouts={todaysWorkouts}
                units={units}
                onEdit={handleEditWorkout}
                onStart={handleNewWorkout}
              />
              {installOffer}
            </>
          )}

          {current.page === "workouts" && (
            <>
              <div className="segmented m-view-switch" role="radiogroup" aria-label="Zobrazit">
                {[
                  { value: "list", label: "Seznam" },
                  { value: "progress", label: "Pokrok" },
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
              <section className="card card-featured">
                <h2 className="card-title">Vývoj odhadu 1RM</h2>
                {chart}
              </section>
              <section className="card">
                <h2 className="card-title">Série na partie</h2>
                {muscles}
              </section>
              <section className="card">
                <h2 className="card-title">Osobní rekordy</h2>
                {records}
              </section>
            </>
          )}

          {current.page === "workouts" && workoutsView === "list" && (
            <>
              <details className="card filters-card" open={filtersActive}>
                <summary className="card-title">
                  <Icon name="filter" size={18} /> Filtry
                  {filtersActive && <span className="badge">aktivní</span>}
                </summary>
                <WorkoutFilters filters={filters} onChange={setFilters} />
              </details>
              <p className="muted small list-count">Tréninků: {listCount}</p>
              {workoutList}
            </>
          )}

          {current.page === "plan" && (
            <section className="card">
              <h2 className="card-title">Týdenní plán</h2>
              <p className="muted small">Klepnutím na den zobrazíš tréninky daného typu.</p>
              {plan}
            </section>
          )}

          {current.page === "settings" && settings}
        </main>

        <nav className="m-tabbar" aria-label="Hlavní navigace">
          {MOBILE_NAV.slice(0, 2).map((n) => (
            <TabButton key={n.page} item={n} active={page === n.page} onSelect={setPage} />
          ))}
          <button type="button" className="m-fab" onClick={handleNewWorkout} aria-label="Nový trénink">
            <Icon name="plus" size={26} />
          </button>
          {MOBILE_NAV.slice(2).map((n) => (
            <TabButton key={n.page} item={n} active={page === n.page} onSelect={setPage} />
          ))}
        </nav>

        {dialog}
      </div>
    )
  }

  // --- DESKTOP LAYOUT: everything important on one dashboard ---
  const desktopPage = page === "settings" ? "settings" : "overview"
  return (
    <div className="app-shell" data-layout="desktop" data-accent={preferences.accent} data-font={preferences.font} data-density={preferences.density}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="brand" size={18} />
          </span>
          <span className="brand-name">Fitness tracker</span>
        </div>

        <nav className="topnav" aria-label="Hlavní navigace">
          {DESKTOP_NAV.map((n) => (
            <button
              key={n.page}
              type="button"
              className={`topnav-item ${desktopPage === n.page ? "is-active" : ""}`}
              aria-current={desktopPage === n.page ? "page" : undefined}
              onClick={() => setPage(n.page)}
            >
              <Icon name={n.icon} size={18} />
              {n.label}
            </button>
          ))}
        </nav>

        <div className="topbar-end">
          {/* Start button while idle, countdown while running. Email and logout are in Settings. */}
          {!dialogOpen && <RestTimer timer={restTimer} defaultSeconds={restSeconds ?? DEFAULT_REST_SECONDS} />}
          <button type="button" className="btn btn-primary" onClick={handleNewWorkout}>
            <Icon name="plus" size={18} />
            Nový trénink
          </button>
        </div>
      </header>

      {desktopPage === "settings" ? (
        <main className="page page-scroll">
          {updateNote}
          {settings}
        </main>
      ) : (
        <main className="page dashboard">
          {updateNote}
          {installOffer}
          {statsSummary}

          <div className="dashboard-grid">
            <section className="card panel" aria-labelledby="workouts-title">
              <div className="card-head">
                <h2 id="workouts-title" className="card-title">
                  Tréninky <span className="count">{listCount}</span>
                </h2>
                {loading && <span className="muted small">Načítám…</span>}
              </div>
              <WorkoutFilters filters={filters} onChange={setFilters} />
              {workoutList}
            </section>

            <div className="dashboard-side">
              <section className="card card-featured" aria-labelledby="chart-title">
                <h2 id="chart-title" className="card-title">
                  Vývoj odhadu 1RM
                </h2>
                {chart}
              </section>

              <section className="card panel">
                <div className="tabs" role="tablist" aria-label="Plán, partie a rekordy">
                  {[
                    { id: "plan", label: "Týdenní plán" },
                    { id: "muscles", label: "Partie" },
                    { id: "records", label: "Osobní rekordy" },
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
                  {sideTab === "records" ? records : sideTab === "muscles" ? muscles : plan}
                </div>
              </section>
            </div>
          </div>
        </main>
      )}

      {dialog}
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
      <span>{item.label}</span>
    </button>
  )
}

export default App
