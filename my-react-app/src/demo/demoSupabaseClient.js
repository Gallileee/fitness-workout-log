// src/demo/demoSupabaseClient.js
// In-memory stand-in for the Supabase client, used by `npm run demo`
// (vite.config.js swaps it in for ../supabaseClient). It implements only the
// calls the app makes, with sample data, so the UI can be tried and tested
// without a Supabase project. Data resets on reload. Never used in a normal build.

const DEMO_USER = { id: "demo-user", email: "demo@example.com" }

function isoDaysAgo(days) {
  const d = new Date()
  d.setDate(d.getDate() - days)
  const pad = (n) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

let nextId = 1
const ex = (name, sets, reps, weight) => ({ id: nextId++, name, sets, reps, weight })

const warmup = (name, reps, weight) => ({ ...ex(name, 0, reps, weight), warmupSets: 1 })

// Eight weeks of a push/pull/legs routine with slowly increasing weights.
function sampleWorkouts() {
  const rows = []
  for (let week = 7; week >= 0; week--) {
    const add = (7 - week) * 2.5
    const base = week * 7
    rows.push({
      id: nextId++,
      user_id: DEMO_USER.id,
      date: isoDaysAgo(base + 6),
      type: "push",
      note: week === 0 ? "Bench felt strong, last set at RPE 9." : "",
      exercises: [
        ...(week < 2 ? [warmup("Bench Press (Barbell)", 10, 20), warmup("Bench Press (Barbell)", 5, 42.5), warmup("Bench Press (Barbell)", 3, 60)] : []),
        ex("Bench Press (Barbell)", 4, 6, 70 + add),
        // The last weeks' sets didn't all go the same way.
        ...(week < 2
          ? [ex("Overhead Press (Barbell)", 2, 8, 40 + add / 2), ex("Overhead Press (Barbell)", 1, 7, 40 + add / 2), ex("Overhead Press (Barbell)", 1, 8, 37.5 + add / 2)]
          : [ex("Overhead Press (Barbell)", 3, 8, 40 + add / 2)]),
        ex("Triceps Pushdown (Cable)", 3, 12, 25),
      ],
    })
    rows.push({
      id: nextId++,
      user_id: DEMO_USER.id,
      date: isoDaysAgo(base + 5),
      type: "pull",
      note: "",
      exercises: [
        ex("Deadlift (Conventional)", 3, 5, 110 + add * 1.5),
        ex("Pull-up", 3, 8, 0),
        ex("Seated Cable Row", 3, 10, 55 + add / 2),
      ],
    })
    rows.push({
      id: nextId++,
      user_id: DEMO_USER.id,
      date: isoDaysAgo(base + 4),
      type: "legs",
      note: week === 2 ? "Knee a bit sore, kept the weight." : "",
      exercises: [
        ...(week < 2 ? [warmup("Squat (Barbell Back)", 10, 20), warmup("Squat (Barbell Back)", 5, 50), warmup("Squat (Barbell Back)", 3, 75)] : []),
        ex("Squat (Barbell Back)", 4, 5, 90 + add),
        ex("Romanian Deadlift", 3, 8, 80 + add / 2),
      ],
    })
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : -1))
}

// Monday (YYYY-MM-DD) of the week `weeks` weeks before this one.
function mondayWeeksAgo(weeks) {
  const d = new Date()
  return isoDaysAgo((d.getDay() + 6) % 7 + 7 * weeks)
}

// The plan history: three days a week (which the sample workouts follow) until
// two weeks ago, then the default five-day plan. The adherence chart shows the
// switch: full bars before it, 3 of 5 after.
function samplePlanHistory() {
  return [
    { week: 7, days: ["push", "pull", "legs", "off", "off", "off", "off"] },
    { week: 2, days: ["push", "pull", "legs", "off", "push", "pull", "off"] },
  ].map(({ week, days }) => ({ user_id: DEMO_USER.id, week_start: mondayWeeksAgo(week), days }))
}

// Two templates, so the new-workout form can start from one right away.
function sampleTemplates() {
  const t = (name, type, exercises) => ({ id: `template-${name}`, user_id: DEMO_USER.id, name, type, exercises })
  const e = (name, sets, reps, weight) => ({ name, sets, reps, weight })
  return [
    t("Push A", "push", [e("Bench Press (Barbell)", 4, 6, 85), e("Overhead Press (Barbell)", 3, 8, 47.5), e("Lateral Raise (Dumbbell)", 3, 15, 10)]),
    t("Legs A", "legs", [e("Squat (Barbell Back)", 4, 5, 105), e("Romanian Deadlift", 3, 8, 87.5), e("Standing Calf Raise", 4, 12, 60)]),
  ]
}

// Rows per table. weekly_plans starts empty, like for a new account that kept the default plan.
const tables = {
  workouts: sampleWorkouts(),
  weekly_plans: [],
  weekly_plan_history: samplePlanHistory(),
  workout_templates: sampleTemplates(),
  // Muscles assigned by hand; empty, so the browser's choices are uploaded on the first load.
  exercise_muscles: [],
}
// For data other than the samples above (publicDemo.js).
export function replaceTable(table, rows) {
  tables[table] = rows
}

let session = { user: DEMO_USER }
const listeners = new Set()

function notify(event) {
  for (const cb of listeners) cb(event, session)
}

function sameJson(a, b) {
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return a === b
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every((key) => sameJson(a[key], b[key]))
}

const ok = (data) => Promise.resolve({ data, error: null })

// A tiny query builder covering select/insert/update/upsert/delete
// + eq/is/in/order/single/maybeSingle, for one table.
function query(table) {
  tables[table] ??= []
  const rows = () => tables[table]
  const setRows = (next) => {
    tables[table] = next
  }
  const state = { action: "select", filters: [], payload: null, onConflict: null, ignoreDuplicates: false, order: null, single: false, maybe: false }

  // A filter is [column, value] (eq) or [column, value(s), "is" | "in"].
  const matches = (row) =>
    state.filters.every(([col, val, op]) => {
      if (op === "in") return val.some((v) => String(row[col]) === String(v))
      if (op === "is") return (row[col] ?? null) === val
      // A JSON column is compared by value, whatever the order of the keys, like jsonb.
      if (row[col] && typeof row[col] === "object") return sameJson(row[col], JSON.parse(val))
      return row[col] != null && String(row[col]) === String(val)
    })

  function run() {
    if (state.action === "insert") {
      // Like PostgREST, insert takes one row or an array of rows.
      const inserted = [state.payload].flat().map((payload) => ({ id: nextId++, ...payload }))
      setRows([...inserted, ...rows()])
      return ok(state.single ? inserted[0] : inserted)
    }
    if (state.action === "upsert") {
      // onConflict may name several columns ("user_id,week_start"), like a composite key.
      // Like PostgREST, it takes one row or an array; ignoreDuplicates keeps existing rows as they are.
      const keys = (state.onConflict ?? "id").split(",").map((k) => k.trim())
      const saved = [state.payload].flat().map((payload) => {
        const existing = rows().find((r) => keys.every((key) => String(r[key]) === String(payload[key])))
        if (existing && state.ignoreDuplicates) return existing
        const row = existing ? { ...existing, ...payload } : { id: nextId++, ...payload }
        setRows(existing ? rows().map((r) => (r === existing ? row : r)) : [row, ...rows()])
        return row
      })
      return ok(state.single ? saved[0] : saved)
    }
    if (state.action === "update") {
      let updated = null
      setRows(rows().map((r) => (matches(r) ? (updated = { ...r, ...state.payload }) : r)))
      return ok(state.single ? updated : updated ? [updated] : [])
    }
    if (state.action === "delete") {
      const deleted = rows().filter(matches)
      setRows(rows().filter((r) => !deleted.includes(r)))
      return ok(deleted)
    }
    let result = rows().filter(matches)
    if (state.order) {
      const { col, ascending } = state.order
      result = [...result].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (ascending ? 1 : -1))
    }
    if (state.single && result.length !== 1) {
      // Like PostgREST: .single() needs exactly one row, .maybeSingle() zero or one.
      if (!(state.maybe && result.length === 0)) {
        return Promise.resolve({ data: null, error: { message: `Expected one row, got ${result.length}` } })
      }
    }
    return ok(state.single ? result[0] ?? null : result)
  }

  const builder = {
    select() {
      return builder
    },
    insert(payload) {
      state.action = "insert"
      state.payload = payload
      return builder
    },
    update(payload) {
      state.action = "update"
      state.payload = payload
      return builder
    },
    upsert(payload, { onConflict, ignoreDuplicates = false } = {}) {
      state.action = "upsert"
      state.payload = payload
      state.onConflict = onConflict ?? null
      state.ignoreDuplicates = ignoreDuplicates
      return builder
    },
    delete() {
      state.action = "delete"
      return builder
    },
    eq(col, val) {
      state.filters.push([col, val])
      return builder
    },
    is(col, val) {
      state.filters.push([col, val, "is"])
      return builder
    },
    in(col, values) {
      state.filters.push([col, values, "in"])
      return builder
    },
    order(col, { ascending = true } = {}) {
      state.order = { col, ascending }
      return builder
    },
    single() {
      state.single = true
      return builder
    },
    maybeSingle() {
      state.single = true
      state.maybe = true
      return builder
    },
    then(resolve, reject) {
      return run().then(resolve, reject)
    },
  }
  return builder
}

export const supabase = {
  from: (table) => query(table),
  auth: {
    getSession: () => ok({ session }),
    onAuthStateChange(cb) {
      listeners.add(cb)
      return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
    },
    signInWithPassword: ({ email }) => {
      session = { user: { ...DEMO_USER, email: email || DEMO_USER.email } }
      notify("SIGNED_IN")
      return ok({ user: session.user, session })
    },
    signUp: (credentials) => supabase.auth.signInWithPassword(credentials),
    signOut: () => {
      session = null
      notify("SIGNED_OUT")
      return ok(null)
    },
  },
}
