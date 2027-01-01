// src/lib/useWorkoutLog.js
// The signed-in user's workouts and templates: the browser's copy at once, then the account's, with what waits in the
// browser laid over them, and every way to change them. A change goes straight to the account, or waits for a
// connection (lib/pendingChanges.js, lib/workoutSync.js).
import { useState, useEffect, useMemo, useRef, useCallback } from "react"
import { readableWorkout } from "./readable"
import { supabase } from "../supabaseClient"
import { browserStorage } from "./preferences"
import { loadTemplates, saveTemplate, deleteTemplate, templateFromWorkout, templateSaveName, withTemplate } from "./templates"
import {
  changeTemplatesCopy,
  changeWorkoutsCopy,
  loadTemplatesCopy,
  loadWorkoutsCopy,
  saveTemplatesCopy,
  saveWorkoutsCopy,
} from "./deviceCopy"
import { addPending, isNetworkError, pendingKey } from "./pendingWorkouts"
import { changesKey, isQueued, queueChange, readQueue, versionOf, withQueue } from "./pendingChanges"
import { sendQueue, writeChange } from "./workoutSync"
import { askAboutReturned, takeBack } from "./lateSends"
import { inOneTab } from "./otherTabs"
import { requireSession } from "./session"
import { formatSets, formatWarmups, groupExercises } from "./setLog"
import { formatWorkoutDate } from "./format"
import { workoutTypeLabel } from "./workoutTypes"
import { hasWarmups } from "./warmups"
import { msg, t } from "./i18n.js"

export const OFFLINE_LIST = msg("Nejde se připojit. Uložené tréninky se načtou, až bude signál. Nový trénink si můžeš zapsat i teď.")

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

export const OFFLINE_FULL = msg("nejde se připojit a nevešel se ani do fronty v prohlížeči. Nech formulář otevřený a zkus to znovu, až se připojíš.")
// Why a change couldn't be queued (queueChange in lib/pendingChanges.js).
const QUEUE_ERRORS = {
  full: msg("ve frontě už čeká příliš mnoho změn, nejdřív se musí odeslat"),
  storage: msg("změna musí počkat v prohlížeči, ale jeho úložiště je plné nebo vypnuté. Uvolni ho, nebo to zkus znovu s připojením"),
  conflict: msg("nejdřív v seznamu vyber, která verze tréninku platí"),
}

// The account has another version, but the browser can't keep both for the lifter to choose.
function unkeptConflictText(stored, units) {
  const theirs = stored && readableWorkout(stored)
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

// units: for the text of a conflict that can't be kept.
export function useWorkoutLog(user, units) {
  // The workouts and templates as they are in the account (or were, in the browser's copy), read
  // again whenever the user changes. What waits in the browser is laid over the workouts below.
  const [account, setAccount] = useState(() => ({ ...openAccount(null), userId: undefined }))
  // Counts the rows written since: a load that started before one of them has old data.
  const writesRef = useRef(0)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState("")
  // Bumped to load again what failed to load: the workouts by "Zkusit znovu", all of them
  // when the connection comes back.
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [templatesAttempt, setTemplatesAttempt] = useState(0)
  // Saves of a workout that haven't been answered: id -> { done, versions }, the versions being the
  // one it started from and the ones sent since. A later change of the workout builds on them.
  const savesRef = useRef(new Map())
  // New workouts, edits and deletions waiting in the browser (lib/pendingChanges.js), read again
  // whenever the user changes, and sending them: { busy, error }.
  const [queue, setQueue] = useState(() => readQueue(browserStorage(), user?.userId ?? null))
  const [pendingSync, setPendingSync] = useState({ busy: false, error: "" })
  // The user whose queue is being sent.
  const syncingRef = useRef(null)
  // Workout templates (lib/templates.js) are in `account`; templatesError when they couldn't be
  // loaded, e.g. before the migration is run: the app works on without them.
  const [templatesError, setTemplatesError] = useState("")

  const queueUserId = user?.userId ?? null
  if (queue.userId !== queueUserId) setQueue(readQueue(browserStorage(), queueUserId))
  if (account.userId !== queueUserId) {
    setAccount(openAccount(queueUserId))
    setPendingSync({ busy: false, error: "" })
    setLoadError("")
    setTemplatesError("")
  }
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
  const listed = useMemo(() => withQueue(rows, queue, queueUserId).map(readableWorkout), [rows, queue, queueUserId])
  // One waiting to be deleted is only in the list, so it can be taken back.
  const workouts = useMemo(() => listed.filter((w) => w.change !== "delete"), [listed])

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
      // Two tabs could send the same workout, and the slower one bring it back after it was deleted. Where they
      // can't wait for each other, lib/lateSends.js takes it out again.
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
          const askedAt = Date.now()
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
            if (askAboutReturned(browserStorage(), user.userId, loaded.rows, askedAt)) refreshQueue()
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
  }, [user, loadAttempt, syncPending, refreshQueue])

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

  // Saves a workout as a template under `name` (replacing one with that name).
  // Throws on failure; the list card shows the error.
  const addTemplate = async (workout, name) => {
    const template = templateFromWorkout(workout, templateSaveName(templates, name))
    if (!template) {
      throw new Error(hasWarmups(workout) ? t("trénink má jen rozcvičovací série a ty do šablony nepatří.") : t("Trénink nemá žádné cviky."))
    }
    const saved = await saveTemplate(supabase, user.userId, template)
    setTemplates((prev) => withTemplate(prev, saved))
    setTemplatesError("")
    return saved
  }

  const removeTemplate = async (id) => {
    await deleteTemplate(supabase, user.userId, id)
    setTemplates((prev) => prev.filter((t) => t.id !== id))
  }

  // The connection is back: load what couldn't be loaded without it.
  useEffect(() => {
    const onOnline = () => {
      if (loadError) setLoadAttempt((n) => n + 1)
      if (templatesError) setTemplatesAttempt((n) => n + 1)
    }
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [loadError, templatesError])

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
      result = await writeChange(supabase, storage, user.userId, { id, base: from, known, next })
    } catch (err) {
      // The request may have arrived even though its answer didn't.
      if (isNetworkError(err)) return keep({ tried: sent })
      throw err
    }
    if (result.conflict) return keep({ conflict: result.conflict })
    const again = result.broughtBack && takeBack(storage, user.userId, result.row)
    applyRow(id, result.row)
    if (!again) return true
    refreshQueue()
    syncPending()
    return false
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

  return {
    account,
    listed,
    workouts,
    templates,
    loading,
    loadError,
    templatesError,
    queueState: pendingSync,
    reload: () => setLoadAttempt((n) => n + 1),
    setRows,
    applyRow,
    refreshQueue,
    syncPending,
    changeWorkout,
    insertWorkout,
    addTemplate,
    removeTemplate,
    setTemplates,
    // The version of a workout that is just being saved: null when it is being deleted, undefined when nothing is on its way.
    versionOnItsWay: (id) => savesRef.current.get(String(id))?.versions.at(-1),
    // Rows were written past this hook (an import): a load that is on its way has old data.
    touch: () => {
      writesRef.current += 1
    },
  }
}
