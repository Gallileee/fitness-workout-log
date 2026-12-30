// src/lib/useWorkoutEditor.js
// The workout in the open form: a new one or a saved one, its draft in the browser, and saving it.
import { useState, useRef, useCallback } from "react"
import { OFFLINE_FULL } from "./useWorkoutLog.js"
import { browserStorage } from "./preferences.js"
import { loadDraft, saveDraft, clearDraft, sanitizeDraft } from "./workoutDraft.js"
import { isNetworkError } from "./pendingWorkouts.js"
import { readableWorkout } from "./readable.js"
import { queueChange, sameVersion, versionOf } from "./pendingChanges.js"
import { msg, t } from "./i18n.js"

const SAVE_AGAIN = msg("První verze je uložená. Od té doby přibyly změny, ulož je taky.")

// log: useWorkoutLog(). today: todaysWorkout() in lib/todaysWorkout.js, what a new workout starts as.
// view: "dashboard" (no form is open), "newWorkout" or "editWorkout".
export function useWorkoutEditor(user, log, today) {
  const { workouts, changeWorkout, insertWorkout, refreshQueue, syncPending, versionOnItsWay } = log
  const [editingId, setEditingId] = useState(null)
  // The version the open form started from.
  const [editedVersion, setEditedVersion] = useState(null)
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

  // The draft of a workout that is saved now, unless something was typed into it since.
  const clearSavedDraft = (id, version, isLast) => {
    const draft = loadDraft(browserStorage(), user.userId)
    if (!draft || (editingId !== null && draft.id !== id)) return
    if (isLast || sameVersion(draft, sanitizeDraft(version))) clearDraft(browserStorage(), user.userId)
  }

  // On failure the form stays open with the error, so what was typed isn't lost. It also stays when
  // something was typed while the save was on its way (hasNewer), and goes on from what was saved.
  // Returns { workout, isNew } once everything is saved and the form closed.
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
      closeForm()
      return { workout: { id, ...version }, isNew: editingId === null }
    } else if (isOpen()) {
      setSaving(false)
      setSaveNote(t(SAVE_AGAIN))
      setEditingId(id)
      setEditedVersion(version)
      setView("editWorkout")
    }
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
    const onItsWay = versionOnItsWay(id)
    const version = onItsWay === undefined ? versionOf(workout) : onItsWay // null: it is being deleted
    if (!version) return
    resetEditing()
    setFormRound((n) => n + 1)
    setEditingId(id)
    setEditedVersion(version)
    const { date, type, exercises, note } = readableWorkout(version)
    setCurrentDate(date || "")
    setCurrentType(type || "push")
    setCurrentExercises(exercises || [])
    setCurrentNote(note || "")
    setView("editWorkout")
  }

  return {
    view,
    editingId,
    initial: { date: currentDate, type: currentType, exercises: currentExercises, note: currentNote },
    plannedExercises,
    restoredDraft,
    formRound,
    focusForm,
    saving,
    saveError,
    saveNote,
    close: closeForm,
    // The workout in the form was deleted.
    reset: resetEditing,
    save: handleSave,
    startNew: handleNewWorkout,
    edit: handleEditWorkout,
    changeDraft: handleDraftChange,
    discardDraft: handleDiscardDraft,
  }
}
