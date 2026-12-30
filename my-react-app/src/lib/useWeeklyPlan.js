// src/lib/useWeeklyPlan.js
// The signed-in user's weekly plan and the plans of past weeks: the browser's copy at once, then the account's, and
// saving the changes. Loaded again when the connection comes back.
import { useEffect, useRef, useState } from "react"
import { supabase } from "../supabaseClient"
import { loadHistoryCopy, loadPlanCopy, saveHistoryCopy, savePlanCopy } from "./deviceCopy"
import { browserStorage } from "./preferences"
import { requireSession } from "./session"
import { createDefaultWeeklyPlan } from "./weeklyPlan"
import { createLatestSaver, loadPlanHistory, loadWeeklyPlan, saveWeeklyPlan } from "./weeklyPlanStore"

// history: plans of past weeks, for the adherence chart (lib/planHistory.js). Loaded once: a change made now only applies to
// this week, which uses `plan` anyway. fromCopy: the plan is the lifter's own, from the browser's copy, not the default one.
// status: { state: "idle" | "loading" | "load-error" | "saving" | "saved" | "error", message? }.
function open(userId) {
  const copy = userId ? loadPlanCopy(browserStorage(), userId) : null
  return {
    userId,
    plan: copy ?? createDefaultWeeklyPlan(),
    fromCopy: copy !== null,
    history: userId ? loadHistoryCopy(browserStorage(), userId) : [],
    status: { state: "idle" },
  }
}

export function useWeeklyPlan(user) {
  const currentId = user?.userId ?? null
  const [state, setState] = useState(() => open(currentId))
  const [planAttempt, setPlanAttempt] = useState(0)
  const planSaverRef = useRef(null)
  if (state.userId !== currentId) setState(open(currentId))
  const change = (values) => setState((prev) => ({ ...prev, ...values }))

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
        if (!cancelled) change({ status: { state, message: error?.message } })
      }
    )

    const fetchPlan = async () => {
      change({ status: { state: "loading" } })
      try {
        await requireSession(supabase, userId)
        const plan = await loadWeeklyPlan(supabase, userId)
        if (cancelled) return
        savePlanCopy(browserStorage(), userId, plan)
        change({ plan, fromCopy: false, status: { state: "idle" } })
      } catch (err) {
        console.error("Chyba při načítání plánu:", err)
        if (!cancelled) change({ status: { state: "load-error", message: err.message } })
      }
    }

    // Without the history (e.g. its migration wasn't run) the chart measures
    // every week by the current plan, so a failure here is only logged.
    const fetchHistory = async () => {
      try {
        await requireSession(supabase, userId)
        const history = await loadPlanHistory(supabase, userId)
        if (cancelled) return
        change({ history })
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

  const failed = state.status.state === "load-error"
  useEffect(() => {
    if (!failed) return
    const onOnline = () => setPlanAttempt((n) => n + 1)
    window.addEventListener("online", onOnline)
    return () => window.removeEventListener("online", onOnline)
  }, [failed])

  const changePlan = (plan) => {
    change({ plan })
    planSaverRef.current?.(plan)
  }
  return { ...state, changePlan }
}
