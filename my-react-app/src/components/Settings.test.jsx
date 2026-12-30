import { describe, test, expect, vi, afterEach } from "vitest"
import { useState } from "react"
import { cleanup, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import Settings from "./Settings"
import { DEFAULT_PREFERENCES, OPTIONS } from "../lib/preferences"
import { FONT_THEMES, loadFontTheme } from "../lib/fonts"

function setup(preferences = DEFAULT_PREFERENCES, workouts, wakeLockStatus, notifyStatus, workoutActive) {
  const onChange = vi.fn()
  const onEnableNotify = vi.fn()
  const onLogout = vi.fn()
  const user = userEvent.setup()
  render(
    <Settings
      preferences={preferences}
      onChange={onChange}
      user={{ email: "lifter@example.com" }}
      onLogout={onLogout}
      workouts={workouts}
      wakeLockStatus={wakeLockStatus}
      workoutActive={workoutActive}
      notifyStatus={notifyStatus}
      onEnableNotify={onEnableNotify}
    />,
  )
  return { user, onChange, onLogout, onEnableNotify }
}

describe("Settings", () => {
  test("is split into Vzhled, Trénink and Účet", () => {
    setup()
    expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Vzhled", "Trénink", "Účet"])
  })

  test("offers every accent colour as a labelled radio button", async () => {
    const { user, onChange } = setup()
    const group = screen.getByRole("radiogroup", { name: "Barva zvýraznění" })
    expect(within(group).getAllByRole("radio")).toHaveLength(OPTIONS.accent.length)
    expect(within(group).getByRole("radio", { name: "Fialová" }).checked).toBe(true)

    await user.click(within(group).getByRole("radio", { name: "Tyrkysová" }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, accent: "cyan" })
  })

  test("offers every font style with a preview, and selecting one saves it", async () => {
    const { user, onChange } = setup()
    const group = screen.getByRole("radiogroup", { name: "Styl písma" })
    expect(within(group).getAllByRole("radio")).toHaveLength(OPTIONS.font.length)
    expect(group.querySelectorAll(".font-sample")).toHaveLength(OPTIONS.font.length)

    await user.click(within(group).getByRole("radio", { name: /^Arkáda/ }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, font: "arcade" })
  })

  test("training settings and the account are there", async () => {
    const { user, onChange, onLogout } = setup()
    await user.click(screen.getByRole("radio", { name: "2:00" }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, restTimer: "120" })

    expect(screen.getByText("lifter@example.com")).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Odhlásit se" }))
    expect(onLogout).toHaveBeenCalledOnce()
  })
})

describe("Keep screen on", () => {
  test("is off by default; during a workout or always can be chosen", async () => {
    const { user, onChange } = setup()
    const group = screen.getByRole("radiogroup", { name: "Nechat obrazovku zapnutou" })
    expect(within(group).getAllByRole("radio").map((r) => r.labels[0].textContent)).toEqual(["Vyp.", "Při tréninku", "Vždy"])
    expect(within(group).getByRole("radio", { name: "Vyp." }).checked).toBe(true)
    expect(screen.getByText(/^Při tréninku: od otevření tréninku/)).toBeTruthy()

    await user.click(within(group).getByRole("radio", { name: "Při tréninku" }))
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_PREFERENCES, keepAwake: "workout" })
    await user.click(within(group).getByRole("radio", { name: "Vždy" }))
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_PREFERENCES, keepAwake: "on" })
  })

  test("during a workout: says it waits for a workout, then that it's on", () => {
    setup({ ...DEFAULT_PREFERENCES, keepAwake: "workout" }, [], "off", "off", false)
    expect(screen.getByText(/^Obrazovka zůstane svítit, až otevřeš trénink/)).toBeTruthy()
    cleanup()
    setup({ ...DEFAULT_PREFERENCES, keepAwake: "workout" }, [], "active", "off", true)
    expect(screen.getByText("Zapnuto. Obrazovka teď zůstane svítit.")).toBeTruthy()
  })

  test("says when the screen is being kept on", () => {
    setup({ ...DEFAULT_PREFERENCES, keepAwake: "on" }, [], "active")
    expect(screen.getByText("Zapnuto. Obrazovka teď zůstane svítit.")).toBeTruthy()
  })

  test("is disabled with an explanation where the browser lacks the API", () => {
    setup(DEFAULT_PREFERENCES, [], "unsupported")
    const group = screen.getByRole("radiogroup", { name: "Nechat obrazovku zapnutou" })
    for (const radio of within(group).getAllByRole("radio")) expect(radio.disabled).toBe(true)
    expect(screen.getByText(/^Tento prohlížeč to neumí/)).toBeTruthy()
  })
})

describe("CSV export", () => {
  afterEach(() => vi.restoreAllMocks())

  test("is disabled while there are no workouts", () => {
    setup()
    expect(screen.getByRole("button", { name: "Stáhnout CSV" }).disabled).toBe(true)
    expect(screen.getByText("Zatím není co exportovat.")).toBeTruthy()
  })

  test("downloads every workout as a dated CSV file", async () => {
    const workouts = [
      { id: 1, date: "2026-10-27", type: "pull", note: "", exercises: [{ name: "Pull-up", sets: 3, reps: 8, weight: 0 }] },
      { id: 2, date: "2026-10-31", type: "push", note: "", exercises: [{ name: "Bench Press", sets: 4, reps: 6, weight: 87.5 }] },
    ]
    let blob
    URL.createObjectURL = vi.fn((b) => {
      blob = b
      return "blob:export"
    })
    URL.revokeObjectURL = vi.fn()
    const clicked = []
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      clicked.push({ href: this.getAttribute("href"), download: this.download })
    })

    const { user } = setup(DEFAULT_PREFERENCES, workouts)
    expect(screen.getByText(/^2 tréninky jako tabulka/)).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Stáhnout CSV" }))

    expect(clicked).toEqual([{ href: "blob:export", download: expect.stringMatching(/^workouts-\d{4}-\d{2}-\d{2}\.csv$/) }])
    const text = (await blob.text()).replace(/^\ufeff/, "")
    expect(text.split("\r\n")).toEqual([
      "date;workout_type;exercise;sets;reps;weight_kg;note;warmup_sets;rpe;superset;seconds",
      "2026-10-27;pull;Pull-up;3;8;0;;;;;",
      "2026-10-31;push;Bench Press;4;6;87,5;;;;;",
      "",
    ])
    await vi.waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:export"))
  })
})

describe("plate calculator settings", () => {
  test("the bar options show their weight in the chosen unit", async () => {
    const { user, onChange } = setup()
    const group = screen.getByRole("radiogroup", { name: "Osa" })
    expect(within(group).getAllByRole("radio").map((r) => r.parentElement.textContent)).toEqual(["20 kg", "15 kg", "10 kg"])
    await user.click(within(group).getByRole("radio", { name: "15 kg" }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, bar: "light" })

    setup({ ...DEFAULT_PREFERENCES, units: "imperial" })
    expect(screen.getAllByRole("radiogroup", { name: "Osa" })[1].textContent).toBe("45 lb35 lb15 lb")
  })

  test("plates are toggled in the list of the current unit", async () => {
    const { user, onChange } = setup()
    const group = screen.getByRole("group", { name: "Dostupné kotouče" })
    expect(within(group).getByRole("checkbox", { name: "0,5 kg" }).checked).toBe(false)
    expect(within(group).getByRole("checkbox", { name: "25 kg" }).checked).toBe(true)

    await user.click(within(group).getByRole("checkbox", { name: "25 kg" }))
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_PREFERENCES, platesMetric: [20, 15, 10, 5, 2.5, 1.25] })
    await user.click(within(group).getByRole("checkbox", { name: "0,5 kg" }))
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_PREFERENCES, platesMetric: [...DEFAULT_PREFERENCES.platesMetric, 0.5] })
  })

  test("imperial units edit the pound plates and leave the kilo plates alone", async () => {
    const preferences = { ...DEFAULT_PREFERENCES, units: "imperial" }
    const { user, onChange } = setup(preferences)
    await user.click(screen.getByRole("checkbox", { name: "45 lb" }))
    expect(onChange).toHaveBeenCalledWith({ ...preferences, platesImperial: [35, 25, 10, 5, 2.5] })
  })
})

describe("font styles", () => {
  test("every font preference has a theme, and every theme is a valid preference", () => {
    expect(FONT_THEMES.map((t) => t.value)).toEqual(OPTIONS.font)
  })

  test("only the default style has nothing to load", () => {
    expect(FONT_THEMES.filter((t) => !t.load).map((t) => t.value)).toEqual(["default"])
  })

  test("loading never throws, also for unknown values", async () => {
    await expect(loadFontTheme("default")).resolves.toBeUndefined()
    await expect(loadFontTheme("nope")).resolves.toBeUndefined()
    await expect(loadFontTheme("arcade")).resolves.toBeUndefined()
  })
})

describe("Rest notification", () => {
  const group = () => screen.getByRole("radiogroup", { name: "Upozornit na konec pauzy" })

  test("is off by default; switching it on saves it and asks for permission", async () => {
    const { user, onChange, onEnableNotify } = setup()
    expect(within(group()).getByRole("radio", { name: "Vyp." }).checked).toBe(true)
    expect(screen.getByText(/Prohlížeč se zeptá na povolení/)).toBeTruthy()

    await user.click(within(group()).getByRole("radio", { name: "Zap." }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, restNotify: "on" })
    expect(onEnableNotify).toHaveBeenCalledOnce()
  })

  test("switching it off doesn't ask", async () => {
    const { user, onChange, onEnableNotify } = setup({ ...DEFAULT_PREFERENCES, restNotify: "on" }, [], "off", "on")
    await user.click(within(group()).getByRole("radio", { name: "Vyp." }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, restNotify: "off" })
    expect(onEnableNotify).not.toHaveBeenCalled()
  })

  test("offers to ask again while the browser has no answer", async () => {
    const { user, onEnableNotify } = setup({ ...DEFAULT_PREFERENCES, restNotify: "on" }, [], "off", "ask")
    await user.click(screen.getByRole("button", { name: "Povolit oznámení" }))
    expect(onEnableNotify).toHaveBeenCalledOnce()
  })

  test("explains a block and when it works", () => {
    setup({ ...DEFAULT_PREFERENCES, restNotify: "on" }, [], "off", "blocked")
    expect(screen.getByText(/Prohlížeč oznámení blokuje/)).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Povolit oznámení" })).toBeNull()
  })

  test("is disabled with an explanation where the browser lacks the API", () => {
    setup(DEFAULT_PREFERENCES, [], "off", "unsupported")
    for (const radio of within(group()).getAllByRole("radio")) expect(radio.disabled).toBe(true)
    expect(screen.getByText(/Tento prohlížeč oznámení neumí/)).toBeTruthy()
  })
})

describe("CSV import", () => {
  const HEADER = "date,workout_type,exercise,sets,reps,weight_kg,note"
  const existing = [
    { id: 1, date: "2026-10-27", type: "pull", note: "", exercises: [{ id: 5, name: "Pull-up", sets: 3, reps: 8, weight: 0 }] },
  ]
  const csvFile = (lines, name = "workouts.csv") => new File([lines.join("\r\n") + "\r\n"], name, { type: "text/csv" })

  function setupImport(onImport = vi.fn(async (list) => list.length), preferences = DEFAULT_PREFERENCES) {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(
      <Settings
        preferences={preferences}
        onChange={onChange}
        user={{ email: "lifter@example.com" }}
        onLogout={vi.fn()}
        workouts={existing}
        onImport={onImport}
      />,
    )
    const upload = (file) => user.upload(container.querySelector('input[type="file"]'), file)
    return { user, onImport, upload, onChange }
  }

  test("is hidden when the app gives no way to save", () => {
    setup()
    expect(screen.queryByRole("button", { name: "Nahrát CSV" })).toBeNull()
  })

  test("previews the file, skips what the account has, and saves only after confirming", async () => {
    const { user, onImport, upload } = setupImport()
    await upload(
      csvFile([HEADER, "2026-10-27,pull,Pull-up,3,8,0,", "2026-10-31,push,Bench Press,4,6,87.5,", "2026-11-01,legs,Squat,5,5,100,"]),
    )

    expect(screen.getByText("workouts.csv: 3 tréninky, 1 už máš, ty se přeskočí. Nové tréninky se přidají k historii.")).toBeTruthy()
    expect(onImport).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Importovat 2 tréninky" }))
    // "Bench Press" is saved under the built-in name it clearly means.
    expect(onImport).toHaveBeenCalledWith([
      { date: "2026-10-31", type: "push", note: "", exercises: [{ name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 87.5 }] },
      { date: "2026-11-01", type: "legs", note: "", exercises: [{ name: "Squat", sets: 5, reps: 5, weight: 100 }] },
    ], { fileName: "workouts.csv" })
    expect((await screen.findByRole("status")).textContent).toBe("Importováno: 2 tréninky. Přeskočeno (už v účtu): 1.")
    expect(screen.getByRole("button", { name: "Vybrat jiný soubor" })).toBeTruthy()
  })

  test("cancelling the preview saves nothing", async () => {
    const { user, onImport, upload } = setupImport()
    await upload(csvFile([HEADER, "2026-10-31,push,Bench Press,4,6,87.5,"]))
    await user.click(screen.getByRole("button", { name: "Zrušit" }))
    expect(onImport).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Nahrát CSV" })).toBeTruthy()
  })

  test("a file with nothing new offers no import", async () => {
    const { upload } = setupImport()
    await upload(csvFile([HEADER, "2026-10-27,pull,Pull-up,3,8,0,"]))
    expect(screen.getByText(/1 už máš, ty se přeskočí\. Nic nového k importu\./)).toBeTruthy()
    expect(screen.queryByRole("button", { name: /^Importovat/ })).toBeNull()
  })

  test("a wrong file shows its errors by line and imports nothing", async () => {
    const { onImport, upload } = setupImport()
    await upload(csvFile([HEADER, "2026-10-31,cardio,Run,1,1,0,"], "run.csv"))
    const alert = screen.getByRole("alert")
    expect(alert.textContent).toContain("run.csv")
    expect(alert.textContent).toContain("Řádek 2: neznámý typ tréninku „cardio“.")
    expect(onImport).not.toHaveBeenCalled()
  })

  test("refuses a file over 5 MB without reading it", async () => {
    const { upload } = setupImport()
    await upload(new File(["x".repeat(5 * 1024 * 1024 + 1)], "big.csv", { type: "text/csv" }))
    expect(screen.getByRole("alert").textContent).toContain("větší než 5 MB")
  })

  const STRONG = [
    '"Date","Workout Name","Duration","Exercise Name","Set Order","Weight","Reps","Distance","Seconds","Notes","Workout Notes","RPE"',
    '"2025-11-24 18:02:11","Push Day","1h","Bench Press (Barbell)","W","45","10","","0","","",""',
    '"2025-11-24 18:02:11","Push Day","1h","Bench Press (Barbell)","1","185","6","","0","","",""',
    '"2025-11-24 18:02:11","Push Day","1h","Bench Press (Barbell)","2","185","6","","0","","",""',
    '"2025-11-24 18:02:11","Push Day","1h","Running","1","0","0","5000","1800","","",""',
  ]

  test("a Strong file asks for its weight unit, starting from the app's unit, and converts on import", async () => {
    const { user, onImport, upload } = setupImport(undefined, { ...DEFAULT_PREFERENCES, units: "imperial" })
    await upload(csvFile(STRONG, "strong.csv"))

    expect(screen.getByText("strong.csv (Strong): 1 trénink. Nové tréninky se přidají k historii.")).toBeTruthy()
    expect(screen.getByText("Vynechá se: 1 série bez opakování (kardio).")).toBeTruthy()
    expect(screen.getByText("1 rozcvičovací série: v historii bude vidět, do statistik se nepočítá.")).toBeTruthy()
    const unit = screen.getByRole("radiogroup", { name: "Váhy v souboru ze Strongu jsou v" })
    expect(within(unit).getByRole("radio", { name: "lb" }).checked).toBe(true)

    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(onImport.mock.calls[0][0][0].exercises).toEqual([
      { name: "Bench Press (Barbell)", sets: 0, warmupSets: 1, reps: 10, weight: 20.41 },
      { name: "Bench Press (Barbell)", sets: 2, reps: 6, weight: 83.91 },
    ])
  })

  test("switching a Strong file to kg reads the same numbers as kg", async () => {
    const { user, onImport, upload } = setupImport(undefined, { ...DEFAULT_PREFERENCES, units: "imperial" })
    await upload(csvFile(STRONG, "strong.csv"))
    const unit = screen.getByRole("radiogroup", { name: "Váhy v souboru ze Strongu jsou v" })
    await user.click(within(unit).getByRole("radio", { name: "kg" }))
    expect(within(unit).getByRole("radio", { name: "kg" }).checked).toBe(true)

    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(onImport.mock.calls[0][0][0].exercises.map((ex) => ex.weight)).toEqual([45, 185])
  })

  test("unknown exercise names are listed with a suggested match, and the choice is what gets saved", async () => {
    const { user, onImport, upload } = setupImport()
    await upload(
      csvFile([
        HEADER,
        "2026-11-03,push,Barbell Bench Press,4,6,90,",
        "2026-11-03,push,Hip Thrust (Barbell),3,10,100,",
        "2026-11-03,push,Pull-up,3,8,0,",
      ]),
    )
    const names = screen.getByRole("group", { name: /^Názvy cviků/ })
    expect(names.querySelector("legend").textContent).toBe("Názvy cviků: 1 spárováno, 1 nový")
    // Pull-up is in the account's history already, so it isn't listed.
    expect(within(names).getAllByRole("combobox")).toHaveLength(2)
    const bench = within(names).getByRole("combobox", { name: "Uložit „Barbell Bench Press“ jako" })
    const thrust = within(names).getByRole("combobox", { name: "Uložit „Hip Thrust (Barbell)“ jako" })
    expect(bench.value).toBe("Bench Press (Barbell)")
    expect(thrust.value).toBe("")

    await user.selectOptions(bench, "")
    await user.selectOptions(thrust, "Romanian Deadlift")
    expect(names.querySelector("legend").textContent).toBe("Názvy cviků: 1 spárováno, 1 nový")

    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(onImport.mock.calls[0][0][0].exercises.map((e) => e.name)).toEqual([
      "Barbell Bench Press",
      "Romanian Deadlift",
      "Pull-up",
    ])
  })

  test("a renamed workout that matches one in the account becomes a duplicate", async () => {
    const { upload } = setupImport()
    await upload(csvFile([HEADER, "2026-10-27,pull,Pull Up,3,8,0,"]))
    // "Pull Up" is matched to the account's "Pull-up", so it's the same workout as the one already there.
    expect(screen.getByText(/1 už máš, ty se přeskočí\. Nic nového k importu\./)).toBeTruthy()
    await userEvent.setup().selectOptions(screen.getByRole("combobox", { name: "Uložit „Pull Up“ jako" }), "")
    expect(screen.getByRole("button", { name: "Importovat 1 trénink" })).toBeTruthy()
  })

  test("changing Strong's unit keeps the chosen names", async () => {
    const { user, onImport, upload } = setupImport()
    await upload(
      csvFile(
        [
          STRONG[0],
          '"2025-11-24 18:02:11","Push Day","1h","Barbell Bench Press","1","185","6","","0","","",""',
        ],
        "strong.csv",
      ),
    )
    await user.selectOptions(screen.getByRole("combobox", { name: "Uložit „Barbell Bench Press“ jako" }), "")
    const unit = screen.getByRole("radiogroup", { name: "Váhy v souboru ze Strongu jsou v" })
    await user.click(within(unit).getByRole("radio", { name: "lb" }))
    expect(screen.getByRole("combobox", { name: "Uložit „Barbell Bench Press“ jako" }).value).toBe("")
    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(onImport.mock.calls[0][0][0].exercises).toEqual([{ name: "Barbell Bench Press", sets: 1, reps: 6, weight: 83.91 }])
  })

  test("the name choices are remembered after a successful import", async () => {
    const { user, upload, onChange } = setupImport()
    await upload(csvFile([HEADER, "2026-11-03,push,Barbell Bench Press,4,6,90,", "2026-11-03,push,Hip Thrust (Barbell),3,10,100,"]))
    await user.selectOptions(screen.getByRole("combobox", { name: "Uložit „Hip Thrust (Barbell)“ jako" }), "Romanian Deadlift")
    expect(onChange).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_PREFERENCES,
      importNames: { "barbell bench press": "Bench Press (Barbell)", "hip thrust (barbell)": "Romanian Deadlift" },
    })
  })

  test("a failed import remembers nothing", async () => {
    const { user, upload, onChange } = setupImport(vi.fn(async () => {
      throw new Error("Failed to fetch")
    }))
    await upload(csvFile([HEADER, "2026-11-03,push,Barbell Bench Press,4,6,90,"]))
    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    await screen.findByRole("alert")
    expect(onChange).not.toHaveBeenCalled()
  })

  test("remembered choices fill in the next preview, also over the app's own guess", async () => {
    const preferences = {
      ...DEFAULT_PREFERENCES,
      importNames: { "barbell bench press": "", "hip thrust (barbell)": "Romanian Deadlift", "old name": "Gone Exercise" },
    }
    const { upload } = setupImport(undefined, preferences)
    await upload(
      csvFile([
        HEADER,
        "2026-11-03,push,Barbell Bench Press,4,6,90,",
        "2026-11-03,push,Hip Thrust (Barbell),3,10,100,",
        "2026-11-03,push,Chest Dip,3,10,0,",
      ]),
    )
    expect(screen.getByRole("combobox", { name: "Uložit „Barbell Bench Press“ jako" }).value).toBe("")
    expect(screen.getByRole("combobox", { name: "Uložit „Hip Thrust (Barbell)“ jako" }).value).toBe("Romanian Deadlift")
    expect(screen.getByRole("combobox", { name: "Uložit „Chest Dip“ jako" }).value).toBe("Dips (Chest)")
    expect(screen.getByText(/2 z 3 voleb jsou z minulého importu, ostatní aplikace odhadla podle názvu\./)).toBeTruthy()
  })

  test("a remembered target that is no longer known falls back to the guess", async () => {
    const { upload } = setupImport(undefined, { ...DEFAULT_PREFERENCES, importNames: { "chest dip": "Deleted Exercise" } })
    await upload(csvFile([HEADER, "2026-11-03,push,Chest Dip,3,10,0,"]))
    expect(screen.getByRole("combobox", { name: "Uložit „Chest Dip“ jako" }).value).toBe("Dips (Chest)")
    expect(screen.getByText(/Předvyplněné páry aplikace odhadla podle názvu\./)).toBeTruthy()
  })

  test("says how many names are remembered and can forget them", async () => {
    const { user, onChange } = setupImport(undefined, {
      ...DEFAULT_PREFERENCES,
      importNames: { "chest dip": "Dips (Chest)", "pull up": "Pull-up" },
    })
    expect(screen.getByText(/2 zapamatované názvy cviků z importů\./)).toBeTruthy()
    await user.click(screen.getByRole("button", { name: "Zapomenout" }))
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_PREFERENCES, importNames: {} })
  })

  test("a Hevy file needs no unit question", async () => {
    const { upload } = setupImport()
    await upload(
      csvFile(
        [
          "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe",
          '"Leg Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","","Squat (Barbell)",,"","0","normal","100","5","","",""',
        ],
        "hevy.csv",
      ),
    )
    expect(screen.getByText("hevy.csv (Hevy): 1 trénink. Nové tréninky se přidají k historii.")).toBeTruthy()
    expect(screen.queryByRole("radiogroup", { name: /Strongu/ })).toBeNull()
    expect(screen.queryByText(/^Vynechá se/)).toBeNull()
  })

  test("shows the error when saving fails", async () => {
    const { user, upload } = setupImport(vi.fn(async () => {
      throw new Error("Failed to fetch")
    }))
    await upload(csvFile([HEADER, "2026-10-31,push,Bench Press,4,6,87.5,"]))
    await user.click(screen.getByRole("button", { name: "Importovat 1 trénink" }))
    expect((await screen.findByRole("alert")).textContent).toContain("Tréninky se nepodařilo uložit: Failed to fetch")
  })
})

describe("Workout templates", () => {
  const TEMPLATES = [
    { id: "t1", name: "Legs A", type: "legs", exercises: [{ name: "Squat (Barbell Back)", sets: 4, reps: 5, weight: 100 }] },
    { id: "t2", name: "Push A", type: "push", exercises: [{ name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 85 }, { name: "Dips", sets: 3, reps: 10, weight: 0 }] },
  ]
  const renderWith = (props) => {
    const user = userEvent.setup()
    render(<Settings preferences={DEFAULT_PREFERENCES} onChange={vi.fn()} user={{ email: "lifter@example.com" }} onLogout={vi.fn()} {...props} />)
    return user
  }

  test("lists the templates with their type and exercises", () => {
    renderWith({ templates: TEMPLATES, onDeleteTemplate: vi.fn() })
    const list = screen.getByRole("list", { name: "Šablony tréninků" })
    expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "Legs ALegs · Squat (Barbell Back)",
      "Push APush · Bench Press (Barbell), Dips",
    ])
  })

  // Settings as the app uses it: a delete removes the template from the list.
  function LiveSettings({ onDeleteTemplate }) {
    const [templates, setTemplates] = useState(TEMPLATES)
    const remove = async (id) => {
      await onDeleteTemplate(id)
      setTemplates((prev) => prev.filter((t) => t.id !== id))
    }
    return (
      <Settings
        preferences={DEFAULT_PREFERENCES}
        onChange={() => {}}
        user={{ email: "lifter@example.com" }}
        onLogout={() => {}}
        templates={templates}
        onDeleteTemplate={remove}
      />
    )
  }

  test("deleting asks first; Zrušit gives the focus back, Smazat deletes and focuses the next one", async () => {
    const onDeleteTemplate = vi.fn(async () => {})
    const user = userEvent.setup()
    render(<LiveSettings onDeleteTemplate={onDeleteTemplate} />)
    // The trash button is replaced by the confirmation and comes back as a new element.
    const trash = () => screen.getByRole("button", { name: "Smazat šablonu Legs A" })
    await user.click(trash())
    expect(document.activeElement.textContent).toBe("Zrušit")
    await user.click(screen.getByRole("button", { name: "Zrušit" }))
    await waitFor(() => expect(document.activeElement).toBe(trash()))
    expect(onDeleteTemplate).not.toHaveBeenCalled()

    await user.click(trash())
    await user.click(within(screen.getByRole("group", { name: "Smazat šablonu Legs A?" })).getByRole("button", { name: "Smazat" }))
    expect(onDeleteTemplate).toHaveBeenCalledWith("t1")
    await waitFor(() => expect(screen.queryByText("Legs A")).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Smazat šablonu Push A" })))
  })

  test("a failed delete says so", async () => {
    const user = renderWith({ templates: TEMPLATES, onDeleteTemplate: vi.fn(async () => { throw new Error("denied") }) })
    await user.click(screen.getByRole("button", { name: "Smazat šablonu Push A" }))
    await user.click(screen.getByRole("button", { name: "Smazat" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Šablonu se nepodařilo smazat: denied")
  })

  test("explains how to make one, and when they can't be loaded", () => {
    renderWith({ templates: [], onDeleteTemplate: vi.fn() })
    expect(screen.getByText(/Zatím žádné\. Trénink v historii uložíš jako šablonu ikonou záložky/)).toBeTruthy()
    cleanup()
    renderWith({ templates: [], templatesError: "relation does not exist", onDeleteTemplate: vi.fn() })
    expect(screen.getByText(/Šablony teď nejdou načíst ani uložit \(relation does not exist\)\. Je v databázi tabulka workout_templates\?/)).toBeTruthy()
  })
})

describe("Undoing the last import", () => {
  const LAST = { fileName: "strong.csv", at: "2026-12-01T13:05:00.000Z", count: 12 }
  const renderWith = (props) => {
    const user = userEvent.setup()
    render(
      <Settings
        preferences={DEFAULT_PREFERENCES}
        onChange={vi.fn()}
        user={{ email: "lifter@example.com" }}
        onLogout={vi.fn()}
        workouts={[]}
        onImport={vi.fn()}
        {...props}
      />,
    )
    return user
  }
  const when = new Date(LAST.at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })

  test("says what the last import was, and nothing without one", () => {
    renderWith({ lastImport: LAST, onUndoImport: vi.fn() })
    expect(screen.getByText(`Poslední import: strong.csv, ${when} – 12 tréninků.`)).toBeTruthy()
    cleanup()
    renderWith({ lastImport: null, onUndoImport: vi.fn() })
    expect(screen.queryByText(/Poslední import/)).toBeNull()
    expect(screen.queryByRole("button", { name: "Vrátit import" })).toBeNull()
  })

  test("asks first; Zrušit and Escape keep everything and give the focus back", async () => {
    const onUndoImport = vi.fn()
    const user = renderWith({ lastImport: LAST, onUndoImport })
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    const confirm = screen.getByRole("group", { name: "Potvrzení vrácení importu" })
    expect(confirm.textContent).toContain("Smazat 12 tréninků z tohoto importu? Nejde to vrátit.")
    expect(document.activeElement.textContent).toBe("Zrušit")

    await user.keyboard("{Escape}")
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Vrátit import" })))
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    await user.click(screen.getByRole("button", { name: "Zrušit" }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Vrátit import" })))
    expect(onUndoImport).not.toHaveBeenCalled()
  })

  test("Smazat undoes it and says how many went; the focus goes to the import button", async () => {
    function Live() {
      const [last, setLast] = useState(LAST)
      const onUndoImport = async () => {
        setLast(null)
        return 12
      }
      return (
        <Settings preferences={DEFAULT_PREFERENCES} onChange={() => {}} user={{ email: "x@y.cz" }} onLogout={() => {}} workouts={[]} onImport={() => {}} lastImport={last} onUndoImport={onUndoImport} />
      )
    }
    const user = userEvent.setup()
    render(<Live />)
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    await user.click(screen.getByRole("button", { name: "Smazat" }))
    expect((await screen.findByRole("status")).textContent).toBe("Import vrácen: smazáno 12 tréninků.")
    expect(screen.queryByText(/Poslední import/)).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Nahrát CSV" })))
  })

  test("a failed undo keeps the question with the error", async () => {
    const user = renderWith({ lastImport: LAST, onUndoImport: vi.fn(async () => { throw new Error("Failed to fetch") }) })
    await user.click(screen.getByRole("button", { name: "Vrátit import" }))
    await user.click(screen.getByRole("button", { name: "Smazat" }))
    expect((await screen.findByRole("alert")).textContent).toBe("Import se nepodařilo vrátit: Failed to fetch")
    expect(screen.getByRole("group", { name: "Potvrzení vrácení importu" })).toBeTruthy()
  })
})
