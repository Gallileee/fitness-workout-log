// Someone who adds, moves, joins, splits, changes, ticks off and reloads in any order. After each action the form must
// say the same as a much simpler model of a workout. RANDOM_SEED and RANDOM_RUNS repeat or prolong it.
/* global process */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { afterEach, expect, test, vi } from "vitest"
import WorkoutForm from "./WorkoutForm"
import { formatSets, groupExercises } from "../lib/setLog"
import { loadDraft, saveDraft } from "../lib/workoutDraft"

const FIRST = Number(process.env.RANDOM_SEED ?? 1)
const RUNS = Number(process.env.RANDOM_RUNS ?? 40)
const ACTIONS = 40
const NAMES = ["Fly", "Row", "Curl", "Dip", "Plank", "Shrug"]

const numbers = (seed) => (n) => {
  seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff
  return (seed >> 8) % n
}

function memory() {
  const kept = new Map()
  return { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) }
}

afterEach(cleanup)

test.each(Array.from({ length: RUNS }, (_, i) => FIRST + i))("random form %i", (seed) => {
  const random = numbers(seed)
  const storage = memory()
  const start = vi.fn()
  const history = []
  // The model: [{ name, sets: [reps or seconds], done, team }]. Neighbours with the same team are a superset.
  let model = []
  let teams = 0
  let rests = 0
  const actions = []

  const open = () => {
    const draft = loadDraft(storage, "me")
    render(
      <WorkoutForm
        initialDate="2026-12-30"
        initialType="core"
        initialExercises={draft?.exercises}
        initialDone={draft?.done}
        history={history}
        restTimer={{ start, stop: () => {}, running: false, remaining: 0 }}
        restSeconds={90}
        onSave={() => {}}
        onCancel={() => {}}
        onDraftChange={(values) => saveDraft(storage, "me", values)}
      />,
    )
  }
  const press = (name, where = screen) => fireEvent.click(where.getByRole("button", { name }))
  const joined = (i) => Boolean(model[i].team && model[i + 1] && model[i].team === model[i + 1].team)
  const runOf = (i) => {
    let [from, to] = [i, i]
    while (from > 0 && joined(from - 1)) from--
    while (to + 1 < model.length && joined(to)) to++
    return model.slice(from, to + 1)
  }

  const add = () => {
    const name = NAMES.find((n) => !model.some((ex) => ex.name === n))
    if (!name) return
    fireEvent.click(screen.getByLabelText("Vlastní název cviku"))
    fireEvent.change(screen.getByLabelText("Cvik"), { target: { value: name } })
    press("Přidat cvik")
    model.push({ name, sets: Array(3).fill(name === "Plank" ? 30 : 10), done: 0, team: 0 })
    rests++
  }
  const DO = {
    add,
    remove: (i) => {
      press(`Odebrat ${model[i].name}`)
      model.splice(i, 1)
    },
    move: (i) => {
      if (i + 1 >= model.length) return
      press(`Posunout níž: ${model[i].name}`)
      ;[model[i], model[i + 1]] = [model[i + 1], model[i]]
    },
    link: (i) => {
      if (i + 1 >= model.length) return
      const names = `${model[i].name} a ${model[i + 1].name}`
      if (joined(i)) {
        press(`Rozpojit superset: ${names}`)
        const run = runOf(i)
        const at = run.indexOf(model[i])
        const [left, right] = [run.slice(0, at + 1), run.slice(at + 1)]
        for (const side of [left, right]) {
          const team = ++teams
          // Those who are elsewhere at the moment stay with the first ones.
          if (side === left && side.length > 1) model.filter((ex) => !run.includes(ex) && ex.team === left[0].team).forEach((ex) => (ex.team = team))
          side.forEach((ex) => (ex.team = side.length > 1 ? team : 0))
        }
      } else {
        press(`Spojit do supersetu: ${names}`)
        const both = [...runOf(i), ...runOf(i + 1)]
        const team = ++teams
        both.forEach((ex) => (ex.team = team))
      }
    },
    tick: (i) => {
      const ex = model[i]
      if (ex.done === ex.sets.length) return
      press(new RegExp(`^Série ${ex.done + 1} hotová, ${ex.name}$`))
      ex.done++
      if (runOf(i).every((other) => other.done >= Math.min(ex.done, other.sets.length))) rests++
    },
    untick: (i) => {
      press(`Vrátit sérii, ${model[i].name}`)
      model[i].done = Math.max(0, model[i].done - 1)
    },
    change: (i) => {
      const ex = model[i]
      const at = random(ex.sets.length)
      const list = within(screen.getByRole("group", { name: `Série, ${ex.name}` }))
      fireEvent.click(list.getAllByRole("button")[at])
      const editor = within(screen.getByRole("group", { name: `Série ${at + 1}, ${ex.name}` }))
      const value = 1 + random(30)
      if (random(4) === 0 && ex.sets.length > 1) {
        press("Odebrat sérii", editor)
        ex.sets.splice(at, 1)
        if (at < ex.done) ex.done--
        return
      }
      fireEvent.change(editor.getByLabelText(ex.name === "Plank" ? "Čas (s)" : "Opakování"), { target: { value } })
      ex.sets[at] = value
      fireEvent.click(list.getAllByRole("button")[at]) // closes it
    },
    addSet: (i) => {
      press(`Další série, ${model[i].name}`)
      model[i].sets.push(model[i].sets.at(-1))
    },
    reload: () => {
      cleanup()
      open()
    },
  }

  const compare = () => {
    const said = `seed ${seed}: ${actions.join(", ")}`
    const cards = [...document.querySelectorAll(".form-exercises > li:not(.superset-link)")]
    let letter = -1
    const expected = model.map((ex, i) => {
      const run = runOf(i)
      if (run.length > 1 && run[0] === ex) letter++
      const label = run.length > 1 ? `Superset ${"ABC"[letter]}${run.indexOf(ex) + 1} ` : ""
      return { name: label + ex.name, sets: ex.sets.map((n) => (ex.name === "Plank" && n < 60 ? `${n} s` : `${n}`)), done: `${ex.done}/${ex.sets.length}` }
    })
    const shown = cards.map((card) => ({
      name: card.querySelector(".exercise-name").textContent.replace(" na řadě", "").trim(),
      sets: [...card.querySelectorAll("[data-set]")].map((chip) => chip.textContent.replace(/×.*/, "")),
      done: card.querySelector(".set-tracker-count").textContent,
    }))
    expect(shown, said).toEqual(expected)
    expect(start, said).toHaveBeenCalledTimes(rests)
    // What would be saved.
    const kept = groupExercises(loadDraft(storage, "me")?.exercises)
    expect(kept.map((g) => [g.name, formatSets(g.entries).split(" · ")[0].includes("s")]), said).toEqual(model.map((ex) => [ex.name, ex.name === "Plank"]))
  }

  open()
  add()
  for (let n = 0; n < ACTIONS; n++) {
    const kinds = model.length ? ["add", "add", "remove", "move", "move", "link", "link", "link", "tick", "tick", "tick", "tick", "untick", "change", "change", "addSet", "reload"] : ["add"]
    const kind = kinds[random(kinds.length)]
    const i = random(Math.max(1, model.length))
    actions.push(`${kind} ${i}`)
    DO[kind](i)
    compare()
  }
})
