// src/lib/pendingPlan.js
// A change of the weekly plan that isn't in the account yet, kept in the browser until it is. Unlike a workout, the plan is
// one short list, so the last change simply wins. Pure functions that take the storage.
import { normalizeWeeklyPlan, planToDays } from "./weeklyPlan.js"

const keyFor = (userId) => `fitness.pendingPlan.${userId}`

export function loadPendingPlan(storage, userId) {
  try {
    const days = JSON.parse(storage?.getItem(keyFor(userId)) ?? "null")
    return Array.isArray(days) ? normalizeWeeklyPlan(days) : null
  } catch {
    return null
  }
}

export function savePendingPlan(storage, userId, plan) {
  try {
    storage?.setItem(keyFor(userId), JSON.stringify(planToDays(plan)))
  } catch {
    // Then it lasts until the page is closed.
  }
}

// It is in the account, unless it was changed again since.
export function settlePendingPlan(storage, userId, saved) {
  try {
    if (storage?.getItem(keyFor(userId)) === JSON.stringify(planToDays(saved))) storage.removeItem(keyFor(userId))
  } catch {
    // It is saved once more next time.
  }
}
