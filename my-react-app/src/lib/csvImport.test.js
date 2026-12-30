import { test, describe } from "vitest"
import assert from "node:assert/strict"
import { workoutsToCsv } from "./csvExport.js"
import {
  parseCsv,
  detectDelimiter,
  csvToWorkouts,
  workoutSignature,
  planImport,
  formatImportErrors,
  MAX_IMPORT_WORKOUTS,
} from "./csvImport.js"

const HEADER = "date,workout_type,exercise,sets,reps,weight_kg,note"
const fields = (rows) => rows.map((r) => r.fields)

describe("parseCsv", () => {
  test("splits plain rows and skips blank lines", () => {
    assert.deepEqual(fields(parseCsv("a,b,c\r\n\r\n1,2,3\r\n")), [
      ["a", "b", "c"],
      ["1", "2", "3"],
    ])
  })

  test("handles LF, a missing final newline and empty fields", () => {
    assert.deepEqual(fields(parseCsv("a,,c\n,b,")), [
      ["a", "", "c"],
      ["", "b", ""],
    ])
  })

  test("quoted fields keep commas, line breaks and doubled quotes (RFC 4180)", () => {
    const rows = parseCsv('x,"a, b","the ""good""\r\nset"\r\ny,z,w\r\n')
    assert.deepEqual(fields(rows), [
      ["x", "a, b", 'the "good"\r\nset'],
      ["y", "z", "w"],
    ])
    // The second row starts on line 3, after the line break inside the quotes.
    assert.deepEqual(rows.map((r) => r.line), [1, 3])
  })

  test("drops the byte order mark", () => {
    assert.deepEqual(fields(parseCsv("﻿date\r\n")), [["date"]])
  })

  test("uses the given delimiter", () => {
    assert.deepEqual(fields(parseCsv('a;"b;c"\n', ";")), [["a", "b;c"]])
  })

  test("throws on a quote that is never closed, naming its line", () => {
    assert.throws(() => parseCsv('a\nb,"open\n'), /Řádek 2: uvozovky nejsou uzavřené/)
  })
})

describe("detectDelimiter", () => {
  test("comma by default, semicolon when the header has more of them", () => {
    assert.equal(detectDelimiter(HEADER), ",")
    assert.equal(detectDelimiter("date;workout_type;exercise;sets;reps;weight_kg;note\r\n"), ";")
    assert.equal(detectDelimiter(""), ",")
  })
})

describe("csvToWorkouts", () => {
  const workouts = [
    {
      date: "2026-11-02",
      type: "push",
      note: 'Bench felt "strong", RPE 9',
      exercises: [
        { id: 1, name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 87.5 },
        { id: 2, name: "=Dips", sets: 3, reps: 10, weight: 0 },
      ],
    },
    { date: "2026-11-01", type: "core", note: "-just plank\nline 2", exercises: [] },
  ]

  test("reads the app's own export back, oldest first, without ids", () => {
    const result = csvToWorkouts(workoutsToCsv(workouts))
    assert.deepEqual(result.errors, [])
    assert.deepEqual(result.workouts, [
      { date: "2026-11-01", type: "core", note: "-just plank\nline 2", exercises: [] },
      {
        date: "2026-11-02",
        type: "push",
        note: 'Bench felt "strong", RPE 9',
        exercises: [
          { name: "Bench Press (Barbell)", sets: 4, reps: 6, weight: 87.5 },
          { name: "=Dips", sets: 3, reps: 10, weight: 0 },
        ],
      },
    ])
  })

  test("reads a file saved by a Czech Excel: semicolons and decimal commas", () => {
    const csv = "date;workout_type;exercise;sets;reps;weight_kg;note\r\n2026-11-02;Push;Bench;4;6;87,5;\r\n"
    assert.deepEqual(csvToWorkouts(csv).workouts, [
      { date: "2026-11-02", type: "push", note: "", exercises: [{ name: "Bench", sets: 4, reps: 6, weight: 87.5 }] },
    ])
  })

  test("finds the columns by name in any order", () => {
    const csv = "note,weight_kg,reps,sets,exercise,workout_type,date\n,100,5,3,Squat,legs,2026-11-03\n"
    assert.deepEqual(csvToWorkouts(csv).workouts[0].exercises, [{ name: "Squat", sets: 3, reps: 5, weight: 100 }])
  })

  test("splits workouts when the date, type or note changes", () => {
    const csv = [
      HEADER,
      "2026-11-02,push,Bench,4,6,80,",
      "2026-11-02,push,Dips,3,10,0,",
      "2026-11-02,pull,Row,4,8,60,",
      "2026-11-02,pull,Curl,3,12,15,second session",
    ].join("\n")
    const { workouts } = csvToWorkouts(csv)
    assert.deepEqual(
      workouts.map((w) => [w.type, w.exercises.map((e) => e.name)]),
      [
        ["push", ["Bench", "Dips"]],
        ["pull", ["Row"]],
        ["pull", ["Curl"]],
      ],
    )
  })

  test("rejects the whole file and names each wrong line", () => {
    const csv = [
      HEADER,
      "2026-11-02,push,Bench,4,6,80,",
      "2026-02-31,push,Bench,4,6,80,",
      "2026-11-03,cardio,Run,1,1,0,",
      "2026-11-04,legs,Squat,0,5,100,",
      "2026-11-04,legs,Squat,3,5.5,100,",
      "2026-11-04,legs,Squat,3,5,těžká,",
      "2026-11-04,legs,,3,5,100,",
    ].join("\n")
    const result = csvToWorkouts(csv)
    assert.deepEqual(result.workouts, [])
    assert.deepEqual(
      result.errors.map((e) => e.line),
      [3, 4, 5, 6, 7, 8],
    )
    assert.match(result.errors[0].message, /RRRR-MM-DD/)
    assert.match(result.errors[1].message, /neznámý typ tréninku „cardio“/)
    assert.match(result.errors[2].message, /série/)
    assert.match(result.errors[3].message, /opakování/)
    assert.match(result.errors[4].message, /váha/)
    assert.match(result.errors[5].message, /název cviku/)
  })

  test("explains a file that isn't an export", () => {
    const result = csvToWorkouts("Date,Workout Name,Exercise Name\n2026-11-02,Push,Bench\n")
    assert.equal(result.errors.length, 1)
    assert.equal(result.errors[0].line, 1)
    assert.match(result.errors[0].message, /chybí sloupce workout_type, exercise, sets, reps, weight_kg, note/)
  })

  test("empty file, header only, and an unclosed quote", () => {
    assert.match(csvToWorkouts("").errors[0].message, /prázdný/)
    assert.match(csvToWorkouts(HEADER + "\r\n").errors[0].message, /žádné tréninky/)
    assert.match(csvToWorkouts(HEADER + '\n2026-11-02,push,"Bench').errors[0].message, /uvozovky/)
  })

  test("refuses more workouts than one import may add", () => {
    const lines = [HEADER]
    for (let i = 0; i <= MAX_IMPORT_WORKOUTS; i++) lines.push(`2026-11-02,push,Bench,1,1,${i},n${i}`)
    const result = csvToWorkouts(lines.join("\n"))
    assert.deepEqual(result.workouts, [])
    assert.match(result.errors[0].message, new RegExp(`nejvýš ${MAX_IMPORT_WORKOUTS}`))
  })
})

describe("planImport", () => {
  const bench = { name: "Bench", sets: 4, reps: 6, weight: 80 }

  test("skips workouts already in the account, ignoring ids, notes and number types", () => {
    const existing = [{ id: 7, date: "2026-11-02", type: "push", note: "edited later", exercises: [{ id: 3, ...bench, sets: "4" }] }]
    const parsed = [
      { date: "2026-11-02", type: "push", note: "", exercises: [bench] },
      { date: "2026-11-02", type: "push", note: "", exercises: [{ ...bench, weight: 82.5 }] },
    ]
    const { fresh, duplicates } = planImport(parsed, existing)
    assert.equal(duplicates, 1)
    assert.deepEqual(fresh, [parsed[1]])
  })

  test("skips a workout repeated in the file itself", () => {
    const w = { date: "2026-11-02", type: "push", note: "", exercises: [bench] }
    assert.deepEqual(planImport([w, { ...w }], []), { fresh: [w], duplicates: 1 })
  })

  test("exercise order counts", () => {
    const dips = { name: "Dips", sets: 3, reps: 10, weight: 0 }
    const a = { date: "2026-11-02", type: "push", exercises: [bench, dips] }
    const b = { date: "2026-11-02", type: "push", exercises: [dips, bench] }
    assert.notEqual(workoutSignature(a), workoutSignature(b))
  })
})

describe("formatImportErrors", () => {
  test("names the line and counts what isn't shown", () => {
    const errors = Array.from({ length: 8 }, (_, i) => ({ line: i + 2, message: "x." }))
    const lines = formatImportErrors([{ line: null, message: "Soubor je prázdný." }, ...errors])
    assert.equal(lines[0], "Soubor je prázdný.")
    assert.equal(lines[1], "Řádek 2: x.")
    assert.equal(lines.length, 6)
    assert.equal(lines[5], "… a 4 další chyby.")
    assert.equal(formatImportErrors(errors.slice(0, 6)).at(-1), "… a 1 další chyba.")
  })
})
