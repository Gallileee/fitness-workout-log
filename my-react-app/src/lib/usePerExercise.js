// src/lib/usePerExercise.js
// Goals or notes of the signed-in user (a store from lib/perExercise.js) as state: read again whenever the user
// changes, and when another tab changes them.
import { useEffect, useMemo, useState } from "react"
import { browserStorage } from "./preferences"

// { all, save(exercise, value or null), replace(all), rename(from, to) }. Each returns false when the browser can't keep it.
export function usePerExercise(store, userId) {
  const [state, setState] = useState({ userId: null, all: {} })
  if (state.userId !== userId) setState({ userId, all: userId ? store.load(browserStorage(), userId) : {} })

  useEffect(() => {
    if (!userId) return
    const onStorage = (e) => {
      if (e.key === store.keyFor(userId)) setState({ userId, all: store.load(browserStorage(), userId) })
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [store, userId])

  return useMemo(() => {
    const keep = (all) => {
      if (all) setState({ userId, all })
      return all !== null
    }
    return {
      all: state.all,
      save: (exercise, value) => keep(store.save(browserStorage(), userId, exercise, value)),
      replace: (all) => keep(store.write(browserStorage(), userId, all)),
      rename: (from, to) => keep(store.rename(browserStorage(), userId, from, to)),
    }
  }, [store, userId, state.all])
}
