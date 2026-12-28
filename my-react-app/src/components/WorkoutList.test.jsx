import { describe, test, expect, vi, beforeEach } from "vitest"
import { useState } from "react"
import { render, screen, within, act, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import WorkoutList from "./WorkoutList"
import { formatWorkoutDate } from "../lib/format"

const WORKOUTS = [
  { id: 1, date: "2026-11-02", type: "push", exercises: [{ id: "a", name: "Bench Press (Barbell)", sets: 3, reps: 8, weight: 80 }] },
  { id: 2, date: "2026-11-04", type: "legs", exercises: [{ id: "b", name: "Leg Press", sets: 4, reps: 10, weight: 180 }] },
]

function setup(props = {}) {
  const user = userEvent.setup()
  const onDelete = props.onDelete ?? vi.fn().mockResolvedValue(undefined)
  const onEdit = vi.fn()
  const view = render(<WorkoutList workouts={WORKOUTS} units="metric" onEdit={onEdit} onDelete={onDelete} {...props} />)
  return { user, onDelete, onEdit, ...view }
}

function card(date) {
  return screen.getByRole("button", { name: `Smazat trénink ${formatWorkoutDate(date, { withYear: true })}` }).closest("li")
}

// The list as the app uses it: a delete removes the workout once onDelete resolves.
function LiveList({ initial }) {
  const [workouts, setWorkouts] = useState(initial)
  const onDelete = async (id) => setWorkouts((prev) => prev.filter((w) => w.id !== id))
  return <WorkoutList workouts={workouts} units="metric" onEdit={() => {}} onDelete={onDelete} />
}

describe("sets that differ", () => {
  test("are one exercise in the card", () => {
    const row = { name: "Seated Cable Row", weight: 60 }
    const exercises = [{ ...row, id: 1, sets: 1, reps: 10 }, { ...row, id: 2, sets: 2, reps: 8 }, { ...row, id: 3, sets: 1, reps: 8, weight: 55 }]
    setup({ workouts: [{ id: 5, date: "2026-11-02", type: "pull", exercises }] })
    const items = within(card("2026-11-02")).getAllByText(/Seated Cable Row/)
    expect(items).toHaveLength(1)
    expect(screen.getByText("10, 8, 8 · 60 kg + 1×8 · 55 kg")).toBeTruthy()
  })
})

describe("WorkoutList labels and focus after deleting", () => {
  test("the edit and delete buttons name the workout by its Czech date", () => {
    setup()
    expect(screen.getByRole("button", { name: "Upravit trénink po 2. 11. 2026" })).toBeTruthy()
    expect(screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" })).toBeTruthy()
  })

  test("after a delete the focus moves to the next workout, then the previous, then the empty list", async () => {
    const user = userEvent.setup()
    const three = [...WORKOUTS, { id: 3, date: "2026-11-06", type: "pull", exercises: [] }]
    render(<LiveList initial={three} />)
    const remove = async (label) => {
      await user.click(screen.getByRole("button", { name: `Smazat trénink ${label}` }))
      await user.click(screen.getByRole("button", { name: "Smazat" }))
    }

    await remove("po 2. 11. 2026")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" })))

    await remove("pá 6. 11. 2026")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" })))

    await remove("st 4. 11. 2026")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText("Zatím žádné tréninky.")))
  })
})

describe("WorkoutList deleting", () => {
  beforeEach(() => {
    vi.spyOn(window, "confirm").mockImplementation(() => {
      throw new Error("confirm() should not be used")
    })
    vi.spyOn(window, "alert").mockImplementation(() => {
      throw new Error("alert() should not be used")
    })
  })

  test("the trash button asks in the card, focuses Zrušit, and deletes only on Smazat", async () => {
    const { user, onDelete } = setup()
    await user.click(screen.getByRole("button", { name: "Smazat trénink po 2. 11. 2026" }))

    const confirmRow = within(card("2026-11-02")).getByRole("group", { name: "Potvrzení smazání" })
    expect(confirmRow.textContent).toContain("Smazat celý trénink?")
    expect(document.activeElement).toBe(within(confirmRow).getByRole("button", { name: "Zrušit" }))
    // Only that card asks.
    expect(within(card("2026-11-04")).queryByRole("group")).toBeNull()
    expect(onDelete).not.toHaveBeenCalled()

    await user.click(within(confirmRow).getByRole("button", { name: "Smazat" }))
    expect(onDelete).toHaveBeenCalledTimes(1)
    expect(onDelete).toHaveBeenCalledWith(1)
    expect(screen.queryByRole("group", { name: "Potvrzení smazání" })).toBeNull()
  })

  test("Zrušit and Escape cancel and give focus back to the trash button", async () => {
    const { user, onDelete } = setup()
    const trash = screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" })

    await user.click(trash)
    await user.click(screen.getByRole("button", { name: "Zrušit" }))
    expect(screen.queryByRole("group", { name: "Potvrzení smazání" })).toBeNull()
    expect(document.activeElement).toBe(trash)

    await user.click(trash)
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("group", { name: "Potvrzení smazání" })).toBeNull()
    expect(document.activeElement).toBe(trash)
    expect(onDelete).not.toHaveBeenCalled()
  })

  test("asking on another card moves the question there", async () => {
    const { user } = setup()
    await user.click(screen.getByRole("button", { name: "Smazat trénink po 2. 11. 2026" }))
    await user.click(screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" }))
    expect(screen.getAllByRole("group", { name: "Potvrzení smazání" })).toHaveLength(1)
    expect(within(card("2026-11-04")).getByRole("group")).toBeTruthy()
  })

  test("while deleting the card says Mažu… and its buttons are disabled", async () => {
    let finish
    const onDelete = vi.fn(() => new Promise((resolve) => (finish = resolve)))
    const { user } = setup({ onDelete })
    await user.click(screen.getByRole("button", { name: "Smazat trénink po 2. 11. 2026" }))
    await user.click(screen.getByRole("button", { name: "Smazat" }))

    const first = within(card("2026-11-02"))
    expect(first.getByRole("status").textContent).toBe("Mažu…")
    expect(first.getByRole("button", { name: /^Smazat trénink/ }).disabled).toBe(true)
    expect(first.getByRole("button", { name: /^Upravit trénink/ }).disabled).toBe(true)

    await act(async () => finish())
    expect(screen.queryByRole("status")).toBeNull()
  })

  test("a failed delete keeps the workout and shows the error in its card", async () => {
    const onDelete = vi.fn().mockRejectedValue(new Error("Failed to fetch"))
    const { user } = setup({ onDelete })
    const trash = screen.getByRole("button", { name: "Smazat trénink po 2. 11. 2026" })
    await user.click(trash)
    await user.click(screen.getByRole("button", { name: "Smazat" }))

    const error = await within(card("2026-11-02")).findByRole("alert")
    expect(error.textContent).toBe("Nepovedlo se smazat trénink: Failed to fetch")
    expect(within(card("2026-11-04")).queryByRole("alert")).toBeNull()
    expect(document.activeElement).toBe(trash)
    expect(trash.disabled).toBe(false)

    // Asking again clears the old error.
    await user.click(trash)
    expect(within(card("2026-11-02")).queryByRole("alert")).toBeNull()
  })

  test("a rejection without a message still says what failed", async () => {
    const onDelete = vi.fn().mockRejectedValue(undefined)
    const { user } = setup({ onDelete })
    await user.click(screen.getByRole("button", { name: "Smazat trénink st 4. 11. 2026" }))
    await user.click(screen.getByRole("button", { name: "Smazat" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Nepovedlo se smazat trénink: neznámá chyba")
  })

  test("the empty text is shown when there are no workouts", () => {
    setup({ workouts: [], emptyText: "Nic tu není." })
    expect(screen.getByText("Nic tu není.")).toBeTruthy()
  })
})

describe("WorkoutList paging", () => {
  const many = Array.from({ length: 23 }, (_, i) => ({
    id: i + 1,
    date: `2026-10-${String(i + 1).padStart(2, "0")}`,
    type: "push",
    exercises: [],
  }))
  const cards = () => screen.getAllByRole("button", { name: /^Smazat trénink/ })

  test("shows a page, and Zobrazit další adds the next one until all are shown", async () => {
    const { user } = setup({ workouts: many, pageSize: 10 })
    expect(cards()).toHaveLength(10)

    await user.click(screen.getByRole("button", { name: "Zobrazit další (10 z 13)" }))
    expect(cards()).toHaveLength(20)

    await user.click(screen.getByRole("button", { name: "Zobrazit další (3 z 3)" }))
    expect(cards()).toHaveLength(23)
    expect(screen.queryByRole("button", { name: /Zobrazit další/ })).toBeNull()
  })

  test("without a page size everything is shown", () => {
    setup({ workouts: many })
    expect(cards()).toHaveLength(23)
    expect(screen.queryByRole("button", { name: /Zobrazit další/ })).toBeNull()
  })
})

describe("WorkoutList: saving as a template", () => {
  test("the bookmark opens a name field with the type, and saving says where to find it", async () => {
    const onSaveTemplate = vi.fn(async (_w, name) => ({ name }))
    const { user } = setup({ onSaveTemplate })
    const bookmark = screen.getByRole("button", { name: "Uložit trénink po 2. 11. 2026 jako šablonu" })
    await user.click(bookmark)

    const name = screen.getByLabelText("Název šablony")
    expect(name.value).toBe("Push")
    expect(document.activeElement).toBe(name)
    await user.clear(name)
    await user.type(name, "Push A{Enter}")

    expect(onSaveTemplate).toHaveBeenCalledWith(WORKOUTS[0], "Push A")
    expect(screen.getByRole("status").textContent).toBe("Uloženo jako šablona „Push A“. Najdeš ji v novém tréninku.")
    expect(screen.queryByLabelText("Název šablony")).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(bookmark))
  })

  test("an empty name is refused in the card, and a taken one says it will be replaced", async () => {
    const onSaveTemplate = vi.fn()
    const { user } = setup({ onSaveTemplate, templates: [{ id: "t", name: "Legs A", type: "legs", exercises: [] }] })
    await user.click(screen.getByRole("button", { name: "Uložit trénink st 4. 11. 2026 jako šablonu" }))
    const name = screen.getByLabelText("Název šablony")
    await user.clear(name)
    await user.type(name, "legs a")
    expect(screen.getByText("Přepíše šablonu „Legs A“.")).toBeTruthy()

    await user.clear(name)
    await user.click(screen.getByRole("button", { name: "Uložit" }))
    expect(screen.getByRole("alert").textContent).toBe("Zadej název šablony.")
    expect(onSaveTemplate).not.toHaveBeenCalled()
  })

  test("a failed save keeps the form with the error; Escape closes it", async () => {
    const onSaveTemplate = vi.fn(async () => {
      throw new Error("Failed to fetch")
    })
    const { user } = setup({ onSaveTemplate })
    const bookmark = screen.getByRole("button", { name: "Uložit trénink po 2. 11. 2026 jako šablonu" })
    await user.click(bookmark)
    await user.click(screen.getByRole("button", { name: "Uložit" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Šablonu se nepodařilo uložit: Failed to fetch")
    expect(screen.getByLabelText("Název šablony").value).toBe("Push")
    // The disabled submit button lost the focus while saving; the name field gets it back,
    // so Escape (handled by the form) and typing a new name work.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("Název šablony")))

    await user.keyboard("{Escape}")
    expect(screen.queryByLabelText("Název šablony")).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(bookmark))
  })

  test("no bookmark without onSaveTemplate or without exercises", () => {
    render(<WorkoutList workouts={[{ id: 9, date: "2026-11-02", type: "push", exercises: [] }]} units="metric" onEdit={() => {}} onDelete={() => {}} onSaveTemplate={() => {}} />)
    expect(screen.queryByRole("button", { name: /jako šablonu/ })).toBeNull()
  })
})
