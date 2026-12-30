import { describe, test, expect, vi, beforeEach } from "vitest"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutForm from "./WorkoutForm"

test("a plank starts in seconds without a weight, and the next exercise in repetitions with one", async () => {
  const { user } = setup({ initialType: "core" })
  await user.selectOptions(screen.getByLabelText("Cvik"), "Plank")
  expect([screen.getByLabelText("Čas (s)").value, screen.getByLabelText("Váha (kg)").value]).toEqual(["30", "0"])
  await user.selectOptions(screen.getByLabelText("Cvik"), "Hanging Leg Raise")
  expect([screen.getByLabelText("Opakování").value, screen.getByLabelText("Váha (kg)").value]).toEqual(["10", "60"])
})

test("a time over an hour isn't one", async () => {
  const { user } = setup({ initialType: "core" })
  await user.selectOptions(screen.getByLabelText("Cvik"), "Plank")
  await user.clear(screen.getByLabelText("Čas (s)"))
  await user.type(screen.getByLabelText("Čas (s)"), "3601")
  await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
  expect(screen.getByText("Čas musí být celé číslo od 1 do 3600 sekund.")).toBeTruthy()
})

function setup(props = {}) {
  const onSave = vi.fn()
  const user = userEvent.setup()
  render(<WorkoutForm onSave={onSave} onCancel={() => {}} {...props} />)
  return { user, onSave }
}

// Fills the "add exercise" fields; values are typed as text, like a user would.
async function addExercise(user, { name = "Bench Press (Barbell)", sets = "3", reps = "8", weight = "80" } = {}) {
  await user.selectOptions(screen.getByLabelText("Cvik"), name)
  for (const [label, value] of [
    ["Série", sets],
    ["Opakování", reps],
    [/^Váha \((kg|lb)\)$/, weight],
  ]) {
    const input = screen.getByLabelText(label)
    await user.clear(input)
    if (value !== "") await user.type(input, value)
  }
  await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
}

describe("WorkoutForm", () => {
  beforeEach(() => {
    // Validation must be shown in the form, never as a blocking browser dialog.
    vi.spyOn(window, "alert").mockImplementation(() => {
      throw new Error("alert() should not be used")
    })
  })

  test("adds an exercise and saves the workout", async () => {
    const { user, onSave } = setup()
    await user.type(screen.getByLabelText("Datum"), "2026-11-02")
    await addExercise(user)

    expect(screen.getByText("Cviky v tréninku (1)")).toBeTruthy()
    await user.type(screen.getByLabelText("Poznámka"), "Good session")
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))

    expect(onSave).toHaveBeenCalledOnce()
    const saved = onSave.mock.calls[0][0]
    expect(saved).toMatchObject({ date: "2026-11-02", type: "push", note: "Good session" })
    expect(saved.exercises).toHaveLength(1)
    expect(saved.exercises[0]).toMatchObject({ name: "Bench Press (Barbell)", sets: 3, reps: 8, weight: 80 })
  })

  test("weights typed in pounds are stored in kg", async () => {
    const { user, onSave } = setup({ units: "imperial", initialDate: "2026-11-02" })
    await addExercise(user, { weight: "225" })
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    expect(onSave.mock.calls[0][0].exercises[0].weight).toBeCloseTo(102.06, 2)
  })

  test("shows an error instead of adding an exercise without a name", async () => {
    const { user } = setup()
    await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
    expect(screen.getByRole("alert").textContent).toMatch(/název cviku/)
    expect(screen.getByText("Cviky v tréninku (0)")).toBeTruthy()
  })

  test.each([
    ["0 sets", { sets: "0" }, /série/i],
    ["empty reps", { reps: "" }, /opakování/i],
    ["fractional reps", { reps: "2.5" }, /opakování/i],
    ["negative weight", { weight: "-5" }, /váh/i],
  ])("rejects %s", async (_name, values, message) => {
    const { user } = setup()
    await addExercise(user, values)
    expect(screen.getByRole("alert").textContent).toMatch(message)
    expect(screen.getByText("Cviky v tréninku (0)")).toBeTruthy()
  })

  test("the error disappears once the exercise is valid", async () => {
    const { user } = setup()
    await addExercise(user, { sets: "0" })
    expect(screen.queryByRole("alert")).toBeTruthy()
    await addExercise(user)
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.getByText("Cviky v tréninku (1)")).toBeTruthy()
  })

  test("does not save without a date or without exercises", async () => {
    const { user, onSave } = setup()
    // The date input is `required`, so the browser blocks the submit with its own message.
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    expect(onSave).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText("Datum"), "2026-11-02")
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    expect(screen.getByRole("alert").textContent).toMatch(/cvik/i)
    expect(onSave).not.toHaveBeenCalled()
  })

  test("shows the save error passed by the parent", () => {
    setup({ saveError: "Nepovedlo se uložit trénink: offline" })
    expect(screen.getByRole("alert").textContent).toContain("offline")
  })

  test("+/− buttons change sets, reps and weight", async () => {
    const { user } = setup()
    await user.click(screen.getByRole("button", { name: "Série: přidat 1" }))
    await user.click(screen.getByRole("button", { name: "Opakování: ubrat 1" }))
    await user.click(screen.getByRole("button", { name: "Váha (kg): přidat 2,5" }))
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Opakování").value).toBe("9")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("62.5")
  })

  test("− stops at the minimum, and lb steps by 5", async () => {
    const { user } = setup({ units: "imperial" })
    const sets = screen.getByLabelText("Série")
    for (let i = 0; i < 5; i++) await user.click(screen.getByRole("button", { name: "Série: ubrat 1" }))
    expect(sets.value).toBe("1")
    await user.click(screen.getByRole("button", { name: "Váha (lb): přidat 5" }))
    expect(screen.getByLabelText("Váha (lb)").value).toBe("140")
  })

  test("the add-exercise part has no visible heading, but is still a named group", () => {
    setup()
    expect(screen.queryByText("Přidat cvik", { selector: "legend" })).toBeNull()
    expect(screen.getByRole("group", { name: "Přidat cvik" })).toBeTruthy()
  })

  test("removing an exercise updates the list", async () => {
    const { user } = setup()
    await addExercise(user)
    await user.click(screen.getByRole("button", { name: "Odebrat Bench Press (Barbell)" }))
    expect(screen.getByText("Cviky v tréninku (0)")).toBeTruthy()
  })
})

describe("WorkoutForm: last time", () => {
  const history = [
    {
      id: 1,
      date: "2026-10-27",
      type: "push",
      exercises: [
        { name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 82.5 },
        { name: "Bench Press (Barbell)", sets: 1, reps: 3, weight: 90 },
      ],
    },
    { id: 2, date: "2026-11-05", type: "push", exercises: [{ name: "Bench Press (Barbell)", sets: 3, reps: 5, weight: 95 }] },
    { id: 3, date: "2026-10-20", type: "push", exercises: [{ name: "Cable Fly", sets: 3, reps: 15, weight: 0 }] },
  ]

  test("choosing an exercise shows last time and fills in its numbers", async () => {
    const { user } = setup({ history, initialDate: "2026-11-02" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")

    // The workout on 5 Nov is after this one's date, so 27 Oct is "last time".
    expect(screen.getByText(/Minule/).parentElement.textContent).toMatch(/4×6\s·\s82,5\skg \+ 1×3\s·\s90\skg/)
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Opakování").value).toBe("6")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("82.5")
  })

  test("in pounds, the filled-in weight is converted", async () => {
    const { user } = setup({ history, units: "imperial", initialDate: "2026-11-02" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(screen.getByLabelText("Váha (lb)").value).toBe("181.9")
  })

  test("a custom name shows last time, and Použít fills it in", async () => {
    const { user } = setup({ history })
    await user.click(screen.getByLabelText("Vlastní název cviku"))
    await user.type(screen.getByLabelText("Cvik"), "cable fly")

    expect(screen.getByText(/Minule/).parentElement.textContent).toMatch(/3×15$/)
    expect(screen.getByLabelText("Série").value).toBe("3") // not filled in while typing
    await user.click(screen.getByRole("button", { name: "Použít" }))
    expect(screen.getByLabelText("Opakování").value).toBe("15")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("0")
  })

  const suggestionText = () => screen.getByText("Návrh:").parentElement.textContent

  test("suggests one more rep below the top of the rep range", async () => {
    const { user } = setup({ history, initialDate: "2026-11-02" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggestionText()).toMatch(/4×7 · 82,5 kg \(\+1 opakování\)/)

    await user.click(screen.getByRole("button", { name: "Použít návrh" }))
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Opakování").value).toBe("7")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("82.5")
  })

  test("at the top of the rep range suggests more weight and the bottom of the range", async () => {
    const { user } = setup({ history, initialDate: "2026-11-02", repRange: "4-6" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggestionText()).toMatch(/4×4 · 85 kg \(horní hranice 4–6 → přidej váhu\)/)

    await user.click(screen.getByRole("button", { name: "Použít návrh" }))
    expect(screen.getByLabelText("Opakování").value).toBe("4")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("85")
  })

  test("in pounds the weight step is 5 lb", async () => {
    const { user } = setup({ history, initialDate: "2026-11-02", repRange: "4-6", units: "imperial" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    await user.click(screen.getByRole("button", { name: "Použít návrh" }))
    expect(screen.getByLabelText("Váha (lb)").value).toBe("185")
  })

  test("a bodyweight exercise only gets one more rep", async () => {
    const { user } = setup({ history })
    await user.click(screen.getByLabelText("Vlastní název cviku"))
    await user.type(screen.getByLabelText("Cvik"), "Cable Fly")
    expect(suggestionText()).toMatch(/3×16 \(\+1 opakování\)$/)
  })

  test("an exercise's own rep range replaces the general one", async () => {
    const { user } = setup({
      history,
      initialDate: "2026-11-02",
      repRange: "8-12",
      exerciseRepRanges: { "bench press (barbell)": "4-6" },
      onRepRangeChange: vi.fn(),
    })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggestionText()).toMatch(/4×4 · 85 kg \(horní hranice 4–6 → přidej váhu\)/)
    expect(screen.getByLabelText("Rozsah pro tento cvik").value).toBe("4-6")
  })

  test("choosing a range for the exercise saves it, and Obecný goes back to the general one", async () => {
    const onRepRangeChange = vi.fn()
    const { user } = setup({ history, initialDate: "2026-11-02", repRange: "6-10", onRepRangeChange })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    const picker = screen.getByLabelText("Rozsah pro tento cvik")
    expect(picker.value).toBe("")
    expect(screen.getByRole("option", { name: "Obecný (6–10)" })).toBeTruthy()

    await user.selectOptions(picker, "4-6")
    expect(onRepRangeChange).toHaveBeenLastCalledWith("Bench Press (Barbell)", "4-6")
    await user.selectOptions(picker, "")
    expect(onRepRangeChange).toHaveBeenLastCalledWith("Bench Press (Barbell)", "")
  })

  test("no range picker without a handler or for a bodyweight exercise", async () => {
    const { user } = setup({ history, initialDate: "2026-11-02" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(screen.queryByLabelText("Rozsah pro tento cvik")).toBeNull()

    const { user: user2 } = setup({ history, onRepRangeChange: vi.fn() })
    await user2.click(screen.getAllByLabelText("Vlastní název cviku").at(-1))
    await user2.type(screen.getAllByLabelText("Cvik").at(-1), "Cable Fly")
    expect(screen.queryByLabelText("Rozsah pro tento cvik")).toBeNull()
  })

  test("no hint for an exercise that was never logged", async () => {
    const { user } = setup({ history })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Overhead Press (Barbell)")
    expect(screen.queryByText(/Minule/)).toBeNull()
    expect(screen.getByLabelText("Série").value).toBe("3")
  })
})

describe("WorkoutForm: today's planned exercises", () => {
  const history = [
    {
      id: 1,
      date: "2026-10-30",
      type: "push",
      exercises: [
        { name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 85 },
        { name: "Dips", sets: 3, reps: 10, weight: 0 },
      ],
    },
  ]
  const planned = ["Bench Press (Barbell)", "Dips"]

  test("shows the planned exercises as buttons", () => {
    setup({ plannedExercises: planned })
    const group = screen.getByRole("group", { name: "Dnešní cviky" })
    expect(group.textContent).toContain("Bench Press (Barbell)")
    expect(group.textContent).toContain("Dips")
  })

  test("no planned section for a normal new workout", () => {
    setup()
    expect(screen.queryByRole("group", { name: "Dnešní cviky" })).toBeNull()
  })

  test("tapping an exercise from the list selects it and fills in last time", async () => {
    const { user } = setup({ plannedExercises: planned, history, initialDate: "2026-11-06" })
    await user.click(screen.getByRole("button", { name: "Bench Press (Barbell)" }))

    expect(screen.getByLabelText("Cvik").value).toBe("Bench Press (Barbell)")
    expect(screen.getByRole("button", { name: "Bench Press (Barbell)" }).getAttribute("aria-pressed")).toBe("true")
    expect(screen.getByLabelText("Opakování").value).toBe("6")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("85")
  })

  test("an exercise that isn't in the list is used as a custom name", async () => {
    const other = history.map((w) => ({ ...w, type: "other" })) // so it isn't one of the own exercises of this type
    const { user } = setup({ plannedExercises: planned, history: other, initialDate: "2026-11-06" })
    await user.click(screen.getByRole("button", { name: "Dips" }))

    expect(screen.getByLabelText("Vlastní název cviku").checked).toBe(true)
    expect(screen.getByLabelText("Cvik").value).toBe("Dips")
    expect(screen.getByLabelText("Opakování").value).toBe("10")
  })

  test("an added exercise is marked as done", async () => {
    const { user } = setup({ plannedExercises: planned, history, initialDate: "2026-11-06" })
    await user.click(screen.getByRole("button", { name: "Bench Press (Barbell)" }))
    await user.click(screen.getByRole("button", { name: "Přidat cvik" }))

    expect(screen.getByRole("button", { name: "Bench Press (Barbell) (přidáno)" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Dips" })).toBeTruthy()
  })
})

describe("WorkoutForm: rest timer", () => {
  const idleTimer = () => ({ running: false, finished: false, remaining: 0, start: vi.fn() })

  test("adding an exercise starts the rest timer with the configured length", async () => {
    const restTimer = idleTimer()
    const { user } = setup({ restTimer, restSeconds: 120 })
    await addExercise(user)
    expect(restTimer.start).toHaveBeenCalledWith(120)
  })

  test("with the automatic timer off, adding doesn't start it, but the button still does", async () => {
    const restTimer = idleTimer()
    const { user } = setup({ restTimer, restSeconds: null })
    await addExercise(user)
    expect(restTimer.start).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Pauza 1:30" }))
    expect(restTimer.start).toHaveBeenCalledWith(90)
  })

  test("barbell exercises show the plates for each side of the bar", async () => {
    const { user } = setup({ initialType: "push" })
    expect(screen.queryByText("Kotouče:")).toBeNull()

    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    const weight = screen.getByLabelText("Váha (kg)")
    await user.clear(weight)
    await user.type(weight, "100")
    expect(screen.getByText(/^Na každou stranu: 25 \+ 15 kg \(osa 20 kg\)\.$/)).toBeTruthy()

    await user.clear(weight)
    await user.type(weight, "83")
    expect(screen.getByText(/přesně to nejde, naloženo 82,5 kg, o 0,5 kg méně/)).toBeTruthy()

    await user.clear(weight)
    await user.type(weight, "15")
    expect(screen.getByText("Lehčí než prázdná osa (20 kg).", { exact: false })).toBeTruthy()
  })

  test("the plate calculator uses the bar and plates from the settings", async () => {
    const { user } = setup({ initialType: "push", units: "imperial", bar: "light", plates: [25, 10] })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Overhead Press (Barbell)")
    const weight = screen.getByLabelText("Váha (lb)")
    await user.clear(weight)
    await user.type(weight, "105")
    expect(screen.getByText(/Na každou stranu: 25 \+ 10 lb \(osa 35 lb\)/)).toBeTruthy()
  })

  test("no plate calculator for dumbbell or cable exercises", async () => {
    const { user } = setup({ initialType: "push", onPlateLoadingChange: vi.fn() })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Dumbbell Shoulder Press")
    expect(screen.queryByText("Kotouče:")).toBeNull()
    expect(screen.queryByLabelText("Naložení kotoučů")).toBeNull()
  })

  test("a plate-loaded machine counts only the plates", async () => {
    const { user } = setup({ initialType: "legs" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Leg Press")
    const weight = screen.getByLabelText("Váha (kg)")
    await user.clear(weight)
    await user.type(weight, "180")
    expect(screen.getByText(/^Na každou stranu: 3 × 25 \+ 15 kg \(váha stroje se nepočítá\)\.$/)).toBeTruthy()
  })

  test("a custom T-bar row puts every plate on one end", async () => {
    const { user } = setup({ initialType: "pull" })
    await user.click(screen.getByLabelText("Vlastní název cviku"))
    await user.type(screen.getByLabelText("Cvik"), "T-Bar Row")
    const weight = screen.getByLabelText("Váha (kg)")
    await user.clear(weight)
    await user.type(weight, "45")
    expect(screen.getByText(/^Na jeden konec: 25 \+ 20 kg \(osa se nepočítá\)\.$/)).toBeTruthy()
  })

  test("the loading can be changed per exercise, and hidden without losing the picker", async () => {
    const onPlateLoadingChange = vi.fn()
    const { user } = setup({ initialType: "legs", onPlateLoadingChange })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Leg Press")
    const picker = screen.getByLabelText("Naložení kotoučů")
    expect(picker.value).toBe("machine")

    await user.selectOptions(picker, "barbell")
    expect(onPlateLoadingChange).toHaveBeenCalledWith("Leg Press", "barbell")
  })

  test("a saved choice is used: a leg press with a bar, a hidden squat calculator", async () => {
    const { user } = setup({
      initialType: "legs",
      plateLoading: { "leg press": "barbell", "squat (barbell back)": "none" },
      onPlateLoadingChange: vi.fn(),
    })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Leg Press")
    const weight = screen.getByLabelText("Váha (kg)")
    await user.clear(weight)
    await user.type(weight, "100")
    expect(screen.getByText(/^Na každou stranu: 25 \+ 15 kg \(osa 20 kg\)\.$/)).toBeTruthy()

    await user.selectOptions(screen.getByLabelText("Cvik"), "Squat (Barbell Back)")
    expect(screen.getByText("nezobrazují se.", { exact: false })).toBeTruthy()
    expect(screen.getByLabelText("Naložení kotoučů").value).toBe("none")
  })

  test("without a change handler there is no picker", async () => {
    const { user } = setup({ initialType: "legs" })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Leg Press")
    expect(screen.queryByLabelText("Naložení kotoučů")).toBeNull()
  })

  test("an invalid exercise doesn't start the timer", async () => {
    const restTimer = idleTimer()
    const { user } = setup({ restTimer, restSeconds: 90 })
    await user.click(screen.getByRole("button", { name: "Přidat cvik" }))
    expect(restTimer.start).not.toHaveBeenCalled()
  })
})

describe("WorkoutForm: templates", () => {
  const TEMPLATES = [
  {
    id: "t1",
    name: "Legs B",
    type: "legs",
    exercises: [
      { name: "Squat (Barbell Back)", sets: 4, reps: 5, weight: 100 },
      { name: "Hip Thrust (Barbell)", sets: 3, reps: 10, weight: 120 },
    ],
  },
  { id: "t2", name: "Push A", type: "push", exercises: [{ name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 85 }] },
]

  test("no template field without templates", () => {
    setup({ initialType: "push" })
    expect(screen.queryByLabelText("Šablona")).toBeNull()
  })

  test("picking a template sets the type and offers its exercises instead of today's", async () => {
    const { user } = setup({ initialType: "push", templates: TEMPLATES, plannedExercises: ["Bench Press (Barbell)"] })
    expect(screen.getByRole("group", { name: "Dnešní cviky" })).toBeTruthy()
    expect([...screen.getByLabelText("Šablona").options].map((o) => o.textContent)).toEqual([
      "Bez šablony",
      "Legs B (2 cviky)",
      "Push A (1 cvik)",
    ])

    await user.selectOptions(screen.getByLabelText("Šablona"), "t1")
    expect(screen.getByLabelText("Typ tréninku").value).toBe("legs")
    const chips = screen.getByRole("group", { name: "Cviky ze šablony Legs B" })
    expect([...chips.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Squat (Barbell Back)", "Hip Thrust (Barbell)"])

    await user.selectOptions(screen.getByLabelText("Šablona"), "")
    expect(screen.getByRole("group", { name: "Dnešní cviky" })).toBeTruthy()
  })

  test("without history an exercise gets the template's numbers; the target stays in view", async () => {
    const { user } = setup({ initialType: "push", templates: TEMPLATES })
    await user.selectOptions(screen.getByLabelText("Šablona"), "t1")
    await user.click(screen.getByRole("button", { name: "Hip Thrust (Barbell)" }))
    expect(screen.getByLabelText("Vlastní název cviku").checked).toBe(true)
    expect(screen.getByLabelText("Série").value).toBe("3")
    expect(screen.getByLabelText("Opakování").value).toBe("10")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("120")
    expect(screen.getByText("Šablona Legs B:").parentElement.textContent).toBe("Šablona Legs B: 3×10 · 120 kg")
  })

  test("choosing a template's exercise from the list also gets its numbers when there's no history", async () => {
    const { user } = setup({ initialType: "push", templates: TEMPLATES })
    await user.selectOptions(screen.getByLabelText("Šablona"), "t2")
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Opakování").value).toBe("6")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("85")
  })

  test("with history last time's numbers come first, and the template's are one tap away", async () => {
    const history = [{ id: 1, date: "2026-11-20", type: "legs", exercises: [{ name: "Squat (Barbell Back)", sets: 5, reps: 5, weight: 95 }] }]
    const { user } = setup({ initialType: "legs", initialDate: "2026-11-27", templates: TEMPLATES, history })
    await user.selectOptions(screen.getByLabelText("Šablona"), "t1")
    await user.click(screen.getByRole("button", { name: "Squat (Barbell Back)" }))
    expect(screen.getByLabelText("Váha (kg)").value).toBe("95")
    await user.click(screen.getByRole("button", { name: "Použít čísla ze šablony" }))
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Váha (kg)").value).toBe("100")
  })
})

describe("ticking off sets", () => {
  const bench = { id: 1, name: "Bench Press (Barbell)", sets: 3, reps: 8, weight: 80 }
  const fakeTimer = () => ({ running: false, finished: false, remaining: 0, start: vi.fn(), addTime: vi.fn(), stop: vi.fn(), dismiss: vi.fn() })
  const next = () => screen.getByRole("button", { name: /hotov.*, Bench Press/ })
  const undo = () => screen.getByRole("button", { name: /^Vrátit sérii/ })

  test("each tap counts a set, starts the rest and is announced once", async () => {
    const restTimer = fakeTimer()
    const { user } = setup({ initialExercises: [bench], restTimer, restSeconds: 90 })
    expect(next().textContent).toBe("Série 1 hotová")
    await user.click(next())
    expect(next().textContent).toBe("Série 2 hotová")
    expect(screen.getByText("1/3")).toBeTruthy()
    expect(restTimer.start.mock.calls).toEqual([[90]])
    const message = screen.getByText("Bench Press (Barbell): hotové série 1 z celkem 3")
    expect(message.getAttribute("aria-live")).toBe("polite")
  })

  test("after the last set the button keeps the focus and does nothing", async () => {
    const restTimer = fakeTimer()
    const { user } = setup({ initialExercises: [bench], initialDone: { 1: 2 }, restTimer, restSeconds: 90 })
    await user.click(next())
    expect(next().textContent).toBe("Všechny série hotové")
    expect(document.activeElement).toBe(next())
    await user.keyboard("{Enter}")
    expect(screen.getByText("3/3")).toBeTruthy()
    expect(restTimer.start).toHaveBeenCalledOnce()
  })

  test("a set can be taken back, not below zero and without a rest", async () => {
    const restTimer = fakeTimer()
    const { user } = setup({ initialExercises: [bench], initialDone: { 1: 1 }, restTimer, restSeconds: 90 })
    await user.click(undo())
    expect(screen.getByText("0/3")).toBeTruthy()
    await user.click(undo())
    expect(screen.getByText("0/3")).toBeTruthy()
    expect(restTimer.start).not.toHaveBeenCalled()
  })

  test("with the rest off in Settings, a tap only counts", async () => {
    const restTimer = fakeTimer()
    const { user } = setup({ initialExercises: [bench], restTimer, restSeconds: null })
    await user.click(next())
    expect(screen.getByText("1/3")).toBeTruthy()
    expect(restTimer.start).not.toHaveBeenCalled()
  })

  test("the same exercise after another one is counted separately, right after itself it goes on", async () => {
    const row = { id: 3, name: "Seated Cable Row", sets: 2, reps: 8, weight: 60 }
    const { user } = setup({ initialExercises: [bench, { ...bench, id: 2 }, row, { ...bench, id: 4 }] })
    await user.click(screen.getAllByRole("button", { name: "Série 1 hotová, Bench Press (Barbell)" })[1])
    expect(screen.getByText("0/6")).toBeTruthy()
    expect(screen.getByText("1/3")).toBeTruthy()
    expect(screen.getByText("Cviky v tréninku (3)")).toBeTruthy()
  })

  test("the count goes to the draft, not to the saved workout", async () => {
    const onDraftChange = vi.fn()
    const { user, onSave } = setup({ initialDate: "2026-12-24", initialExercises: [bench], onDraftChange })
    await user.click(next())
    expect(onDraftChange).toHaveBeenLastCalledWith(expect.objectContaining({ done: { 1: 1 } }))
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    expect(onSave.mock.calls[0][0]).toEqual({ date: "2026-12-24", type: "push", exercises: [bench], note: "" })
    // A set ticked while the save is on its way isn't a change to save again.
    await user.click(next())
    expect(onSave.mock.calls[0][1]()).toBe(false)
  })

  test("isn't offered when editing a saved workout", () => {
    setup({ isEditing: true, initialExercises: [bench] })
    expect(screen.queryByRole("button", { name: /hotová/ })).toBeNull()
  })
})

describe("sets as they were done", () => {
  const bench = { id: 1, name: "Bench Press (Barbell)", sets: 4, reps: 8, weight: 80 }
  const set = (n) => screen.getByRole("button", { name: new RegExp(`^Série ${n}, Bench`) })
  const editor = (n) => within(screen.getByRole("group", { name: new RegExp(`^Série ${n}, Bench`) }))
  const save = async (user, onSave) => {
    await user.click(screen.getByRole("button", { name: /^Uložit/ }))
    return onSave.mock.calls.at(-1)[0].exercises.map(({ sets, reps, weight }) => [sets, reps, weight])
  }
  const open = (props = {}) => setup({ initialDate: "2026-12-28", initialExercises: [bench], ...props })

  test("one set with fewer repetitions, and the last one lighter", async () => {
    const { user, onSave } = open()
    await user.click(set(3))
    expect(set(3).getAttribute("aria-expanded")).toBe("true")
    await user.click(editor(3).getByRole("button", { name: "Opakování: ubrat 1" }))
    await user.click(set(4))
    const weight = editor(4).getByLabelText("Váha (kg)")
    await user.clear(weight)
    await user.type(weight, "75")
    expect(screen.getByText("8, 8, 7 · 80 kg + 1×8 · 75 kg")).toBeTruthy()
    expect(await save(user, onSave)).toEqual([[2, 8, 80], [1, 7, 80], [1, 8, 75]])
  })

  test("the rest of the sets like this one", async () => {
    const { user, onSave } = open()
    await user.click(set(2))
    await user.click(editor(2).getByRole("button", { name: "Váha (kg): ubrat 2,5" }))
    await user.click(editor(2).getByRole("button", { name: "Stejně i další série" }))
    expect(await save(user, onSave)).toEqual([[1, 8, 80], [3, 8, 77.5]])
  })

  test("adding and removing sets; the focus stays in the row", async () => {
    const { user, onSave } = open()
    await user.click(screen.getByRole("button", { name: "Další série, Bench Press (Barbell)" }))
    expect(set(5)).toBeTruthy()
    await user.click(set(5))
    await user.click(editor(5).getByRole("button", { name: "Odebrat sérii" }))
    expect(document.activeElement).toBe(set(4))
    expect(await save(user, onSave)).toEqual([[4, 8, 80]])
  })

  test("an empty field goes back when it is left", async () => {
    const { user, onSave } = open()
    await user.click(set(1))
    const reps = editor(1).getByLabelText("Opakování")
    await user.clear(reps)
    await user.tab()
    expect(reps.value).toBe("8")
    expect(await save(user, onSave)).toEqual([[4, 8, 80]])
  })

  test("changing repetitions leaves a weight alone that the display rounds", async () => {
    const { user, onSave } = open({ initialExercises: [{ ...bench, weight: 61.25 }], units: "imperial" })
    await user.click(set(1))
    await user.click(editor(1).getByRole("button", { name: "Opakování: přidat 1" }))
    expect(await save(user, onSave)).toEqual([[1, 9, 61.25], [3, 8, 61.25]])
  })

  test("a saved workout opens with its sets as one exercise, without ticking off", async () => {
    const saved = [{ ...bench, sets: 2 }, { ...bench, id: 2, sets: 1, reps: 7 }]
    const { user, onSave } = open({ isEditing: true, initialExercises: saved })
    expect(screen.getByText("Cviky v tréninku (1)")).toBeTruthy()
    expect(set(3).getAttribute("aria-label")).toBe("Série 3, Bench Press (Barbell): 7×80 kg")
    await user.click(set(3))
    await user.click(editor(3).getByRole("button", { name: "Opakování: přidat 1" }))
    expect(await save(user, onSave)).toEqual([[3, 8, 80]])
    await user.click(screen.getByRole("button", { name: "Odebrat Bench Press (Barbell)" }))
    expect(screen.getByText("Zatím žádný cvik.")).toBeTruthy()
  })

  test("deleting a number digit by digit doesn't leave a part of it", async () => {
    const { user, onSave } = open({ initialExercises: [{ ...bench, reps: 12, weight: 40 }] })
    await user.click(set(1))
    await user.type(editor(1).getByLabelText("Opakování"), "{Backspace}{Backspace}")
    await user.type(editor(1).getByLabelText("Váha (kg)"), "{Backspace}{Backspace}")
    await user.click(screen.getByLabelText("Poznámka"))
    expect(editor(1).getByLabelText("Opakování").value).toBe("12")
    expect(await save(user, onSave)).toEqual([[4, 12, 40]])
  })

  test("a value over the limit is said and not saved, not even a part of it", async () => {
    const { user, onSave } = open()
    await user.click(set(1))
    const reps = editor(1).getByLabelText("Opakování")
    await user.clear(reps)
    await user.type(reps, "101")
    expect(screen.getByRole("alert").textContent).toBe("Opakování musí být celé číslo od 1 do 100.")
    expect(set(1).getAttribute("aria-label")).toMatch(/: 8×80/)
    await user.click(screen.getByRole("button", { name: "Uložit trénink" }))
    expect(onSave).not.toHaveBeenCalled()
    await user.clear(reps)
    await user.type(reps, "9")
    expect(screen.queryByRole("alert")).toBeNull()
    expect(await save(user, onSave)).toEqual([[1, 9, 80], [3, 8, 80]])
  })

  test("closing the set forgets a value that can't be saved", async () => {
    const { user, onSave } = open()
    await user.click(set(1))
    await user.type(editor(1).getByLabelText("Váha (kg)"), "0000")
    await user.click(set(1))
    expect(await save(user, onSave)).toEqual([[4, 8, 80]])
  })

  test("Enter in a set's field doesn't save the workout", async () => {
    const { user, onSave } = open()
    await user.click(set(1))
    await user.type(editor(1).getByLabelText("Opakování"), "{Enter}")
    expect(onSave).not.toHaveBeenCalled()
  })

  test("a weight between two steps doesn't stop the save", async () => {
    // The browser would refuse a number that isn't a multiple of the step, with a bubble of its own.
    const { user, onSave } = open({ initialExercises: [{ ...bench, weight: 48.8 }] })
    await user.click(set(1))
    expect(await save(user, onSave)).toEqual([[4, 8, 48.8]])
  })

  test("the button for one more set stays at the limit, so the focus does too", async () => {
    const { user } = open({ initialExercises: [{ ...bench, sets: 49 }] })
    const add = screen.getByRole("button", { name: /^Další série/ })
    await user.click(add)
    await user.click(add)
    expect(screen.getAllByRole("button", { name: /^Série \d+, Bench/ })).toHaveLength(50)
    expect(document.activeElement).toBe(add)
    expect(add.getAttribute("aria-disabled")).toBe("true")
  })

  test("ticked-off sets are kept while sets change", async () => {
    const { user } = open({ initialDone: { 1: 3 } })
    await user.click(set(1))
    await user.click(editor(1).getByRole("button", { name: "Opakování: přidat 1" }))
    expect(screen.getByText("3/4")).toBeTruthy()
    expect(set(3).getAttribute("aria-label")).toMatch(/, hotová$/)
    await user.click(editor(1).getByRole("button", { name: "Odebrat sérii" }))
    expect(screen.getByText("2/3")).toBeTruthy()
    await user.click(set(3))
    await user.click(editor(3).getByRole("button", { name: "Odebrat sérii" }))
    expect(screen.getByText("2/2")).toBeTruthy()
  })

  test("a stuck lift gets a lighter workout, and after it the old numbers back", async () => {
    const day = (date, sets, weight) => ({ id: date, date, exercises: [{ ...bench, sets, reps: 8, weight }] })
    const stuck = ["2026-12-21", "2026-12-14", "2026-12-07", "2026-11-30", "2026-11-23"].map((date) => day(date, 4, 80))
    const suggested = () => screen.getByText("Návrh:").parentElement.textContent.replaceAll("\u00a0", " ")
    const first = setup({ initialDate: "2026-12-28", history: stuck })
    await first.user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggested()).toBe("Návrh: 3×8 · 70 kg (4 tréninky bez zlepšení, jednou zlehka)")
    await first.user.click(screen.getByRole("button", { name: "Použít návrh" }))
    expect(["Série", "Opakování", "Váha (kg)"].map((label) => screen.getByLabelText(label).value)).toEqual(["3", "8", "70"])
    cleanup()

    const second = setup({ initialDate: "2027-01-04", history: [day("2026-12-28", 3, 70), ...stuck] })
    await second.user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggested()).toBe("Návrh: 4×8 · 80 kg (zpátky po lehčím tréninku)")
    cleanup()

    // An earlier workout, opened to be edited, doesn't know what came after it.
    const third = setup({ initialDate: "2026-12-07", history: stuck })
    await third.user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(suggested()).toBe("Návrh: 4×9 · 80 kg (+1 opakování)")
  })

  test("last time's sets that differ give the working sets, not a reason to add weight", async () => {
    const history = [
      { id: 9, date: "2026-12-20", exercises: [{ ...bench, sets: 2, reps: 10 }, { ...bench, sets: 1, reps: 9 }, { ...bench, sets: 1, reps: 8, weight: 75 }] },
    ]
    const { user } = setup({ initialDate: "2026-12-28", history })
    await user.selectOptions(screen.getByLabelText("Cvik"), "Bench Press (Barbell)")
    expect(screen.getByText(/^Minule/).parentElement.textContent).toMatch(/: 10, 10, 9\s·\s80\skg \+ 1×8\s·\s75\skg$/)
    expect(screen.getByLabelText("Série").value).toBe("4")
    expect(screen.getByLabelText("Opakování").value).toBe("9")
    expect(screen.getByText("Návrh:").parentElement.textContent).toMatch(/4×10 · 80 kg/)
  })
})
