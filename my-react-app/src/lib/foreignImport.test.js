import { test, describe } from "vitest"
import assert from "node:assert/strict"
import { detectForeignFormat, parseWorkoutDate, workoutTypeFromName } from "./foreignImport.js"
import { csvToWorkouts } from "./csvImport.js"

const STRONG_HEADER =
  '"Date","Workout Name","Duration","Exercise Name","Set Order","Weight","Reps","Distance","Seconds","Notes","Workout Notes","RPE"'
const HEVY_HEADER =
  "title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe"
const csv = (...lines) => lines.join("\n") + "\n"

describe("detectForeignFormat", () => {
  test("knows Strong and Hevy by their columns, in any case", () => {
    const fields = (h) => h.replaceAll('"', "").split(",")
    assert.equal(detectForeignFormat(fields(STRONG_HEADER)), "strong")
    assert.equal(detectForeignFormat(fields(STRONG_HEADER.toLowerCase())), "strong")
    assert.equal(detectForeignFormat(fields(HEVY_HEADER)), "hevy")
    assert.equal(detectForeignFormat(fields(HEVY_HEADER.replace("weight_kg", "weight_lbs"))), "hevy")
  })

  test("not the app's own export, and not Hevy without a weight column", () => {
    assert.equal(detectForeignFormat("date,workout_type,exercise,sets,reps,weight_kg,note".split(",")), null)
    assert.equal(detectForeignFormat(HEVY_HEADER.replace("weight_kg,", "").split(",")), null)
  })
})

describe("parseWorkoutDate", () => {
  test("reads the date styles of Strong and Hevy", () => {
    assert.equal(parseWorkoutDate("2024-01-15 10:30:00"), "2024-01-15")
    assert.equal(parseWorkoutDate("2024-01-15T23:30:00Z"), "2024-01-15")
    assert.equal(parseWorkoutDate("2024-01-15"), "2024-01-15")
    assert.equal(parseWorkoutDate("30 Jun 2025, 19:56"), "2025-06-30")
    assert.equal(parseWorkoutDate("5 September 2025, 07:05"), "2025-09-05")
    assert.equal(parseWorkoutDate("Jan 15, 2024 10:30 AM"), "2024-01-15")
  })

  test("refuses impossible and ambiguous dates", () => {
    assert.equal(parseWorkoutDate("2024-02-30 10:00:00"), null)
    assert.equal(parseWorkoutDate("31 Feb 2025, 10:00"), null)
    assert.equal(parseWorkoutDate("15 Foo 2025, 10:00"), null)
    assert.equal(parseWorkoutDate("01/02/2024 10:30"), null)
    assert.equal(parseWorkoutDate(""), null)
  })
})

describe("workoutTypeFromName", () => {
  test("guesses the type from English and Czech names", () => {
    assert.equal(workoutTypeFromName("Push Day"), "push")
    assert.equal(workoutTypeFromName("Pull A"), "pull")
    assert.equal(workoutTypeFromName("Leg day"), "legs")
    assert.equal(workoutTypeFromName("Nohy"), "legs")
    assert.equal(workoutTypeFromName("Full Body"), "fullbody")
    assert.equal(workoutTypeFromName("fullbody 2"), "fullbody")
    assert.equal(workoutTypeFromName("Abs + core"), "core")
    assert.equal(workoutTypeFromName("Záda a biceps"), "pull")
  })

  test("other when nothing matches, also for words that only contain a type", () => {
    assert.equal(workoutTypeFromName("Upper A"), "other")
    assert.equal(workoutTypeFromName("Evening Workout"), "other")
    assert.equal(workoutTypeFromName("Backpacking"), "other")
    assert.equal(workoutTypeFromName(""), "other")
  })
})

describe("Strong files", () => {
  const file = csv(
    STRONG_HEADER,
    '"2025-11-24 18:02:11","Push Day","1h 5m","Bench Press (Barbell)","W","40","10","","0","","Felt strong",""',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Bench Press (Barbell)","1","80","6","","0","","Felt strong","8"',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Bench Press (Barbell)","2","80","6","","0","","Felt strong","8"',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Bench Press (Barbell)","3","80","5","","0","last set, slow","Felt strong","9"',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Rest Timer","Rest Timer","","","","90","","",""',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Dips","1","0","12","","0","","Felt strong",""',
    '"2025-11-24 18:02:11","Push Day","1h 5m","Plank","1","0","0","","60","","Felt strong",""',
    '"2025-11-22 09:00:00","Upper A","50m","Pull Up (Assisted)","1","-20","8","","0","","",""',
    '"2025-11-22 09:00:00","Upper A","50m","Barbell Row","1","135","8","","0","","",""',
    '"2025-11-21 07:00:00","Morning Run","30m","Running","1","0","0","5000","1800","","",""',
  )

  test("collapses sets into sets × reps × weight and skips what the app doesn't store", () => {
    const result = csvToWorkouts(file, { weightUnit: "kg" })
    assert.deepEqual(result.errors, [])
    assert.equal(result.format, "strong")
    assert.deepEqual(result.skipped, { noReps: 1, restTimer: 1, workouts: 1 })
    assert.deepEqual(result.workouts, [
      {
        date: "2025-11-22",
        type: "other",
        note: "Upper A",
        exercises: [{ name: "Pull Up (Assisted)", sets: 1, reps: 8, weight: -20 }, { name: "Barbell Row", sets: 1, reps: 8, weight: 135 }],
      },
      {
        date: "2025-11-24",
        type: "push",
        note: "Felt strong",
        exercises: [
          { name: "Bench Press (Barbell)", sets: 0, warmupSets: 1, reps: 10, weight: 40 },
          { name: "Bench Press (Barbell)", sets: 2, reps: 6, weight: 80, rpe: 8 },
          { name: "Bench Press (Barbell)", sets: 1, reps: 5, weight: 80, rpe: 9 },
          { name: "Dips", sets: 1, reps: 12, weight: 0 },
          { name: "Plank", sets: 1, reps: 60, weight: 0, timed: true },
        ],
      },
    ])
  })

  test("converts pounds to kg when the owner says the file is in lb", () => {
    const { workouts } = csvToWorkouts(file, { weightUnit: "lb" })
    assert.deepEqual(workouts[0].exercises, [{ name: "Pull Up (Assisted)", sets: 1, reps: 8, weight: -9.07 }, { name: "Barbell Row", sets: 1, reps: 8, weight: 61.23 }])
  })

  test("a Strong 'Set Type' column marks warm-ups too", () => {
    const header = `${STRONG_HEADER},"Set Type"`
    const { workouts } = csvToWorkouts(
      csv(
        header,
        '"2025-11-24 18:00:00","Legs","1h","Squat","1","60","8","","0","","","","Warm Up"',
        '"2025-11-24 18:00:00","Legs","1h","Squat","2","100","5","","0","","","","Normal"',
        '"2025-11-24 18:00:00","Legs","1h","Squat","3","90","5","","0","","","","Drop Set"',
      ),
    )
    assert.deepEqual(
      workouts[0].exercises.map((e) => [e.sets, e.reps, e.weight, e.warmupSets ?? 0]),
      [
        [0, 8, 60, 1],
        [1, 5, 100, 0],
        [1, 5, 90, 0],
      ],
    )
  })

  test("a broken row stops the import and names its line", () => {
    const result = csvToWorkouts(
      csv(
        STRONG_HEADER,
        '"2025-11-24 18:02:11","Push","1h","Bench","1","80","6","","0","","",""',
        '"11/24/2025","Push","1h","Bench","2","80","6","","0","","",""',
        '"2025-11-24 18:02:11","Push","1h","Bench","3","heavy","6","","0","","",""',
        '"2025-11-24 18:02:11","Push","1h","Bench","4","80","5.5","","0","","",""',
        '"2025-11-24 18:02:11","Push","1h","","5","80","6","","0","","",""',
      ),
    )
    assert.deepEqual(result.workouts, [])
    assert.deepEqual(
      result.errors.map((e) => [e.line, e.message]),
      [
        [3, "datum tréninku „11/24/2025“ neumím přečíst."],
        [4, "váha musí být číslo."],
        [5, "opakování musí být celé číslo (je „5.5“)."],
        [6, "chybí název cviku."],
      ],
    )
  })
})

describe("Hevy files", () => {
  test("reads Hevy's dates, set types and kg column; supersets keep each exercise's sets together", () => {
    const result = csvToWorkouts(
      csv(
        HEVY_HEADER,
        '"Pull Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","Good pump","Lat Pulldown (Cable)",,"","0","warmup","30","12","","",""',
        '"Pull Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","Good pump","Lat Pulldown (Cable)",0,"","1","normal","60","10","","","8"',
        '"Pull Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","Good pump","Bicep Curl (Dumbbell)",0,"","0","normal","12.5","12","","",""',
        '"Pull Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","Good pump","Lat Pulldown (Cable)",0,"","2","failure","60","10","","","10"',
        '"Pull Day","30 Jun 2025, 19:56","30 Jun 2025, 20:58","Good pump","Bicep Curl (Dumbbell)",0,"","1","dropset","10","12","","",""',
      ),
    )
    assert.deepEqual(result.errors, [])
    assert.equal(result.format, "hevy")
    assert.deepEqual(result.skipped, { noReps: 0, restTimer: 0, workouts: 0 })
    assert.deepEqual(result.workouts, [
      {
        date: "2025-06-30",
        type: "pull",
        note: "Good pump",
        exercises: [
          { name: "Lat Pulldown (Cable)", sets: 0, warmupSets: 1, reps: 12, weight: 30, superset: "0" },
          { name: "Lat Pulldown (Cable)", sets: 1, reps: 10, weight: 60, rpe: 8, superset: "0" },
          { name: "Lat Pulldown (Cable)", sets: 1, reps: 10, weight: 60, rpe: 10, superset: "0" },
          { name: "Bicep Curl (Dumbbell)", sets: 1, reps: 12, weight: 12.5, superset: "0" },
          { name: "Bicep Curl (Dumbbell)", sets: 1, reps: 12, weight: 10, superset: "0" },
        ],
      },
    ])
  })

  test("a pounds export (weight_lbs) is converted to kg", () => {
    const { workouts } = csvToWorkouts(
      csv(
        HEVY_HEADER.replace("weight_kg", "weight_lbs"),
        '"Legs","1 Jul 2025, 18:00","1 Jul 2025, 19:00","","Squat (Barbell)",,"","0","normal","225","5","","",""',
      ),
    )
    assert.deepEqual(workouts[0].exercises, [{ name: "Squat (Barbell)", sets: 1, reps: 5, weight: 102.06 }])
  })

  test("with both weight columns, kg wins and lb fills in a zero", () => {
    const header = "title,start_time,exercise_title,set_index,set_type,reps,weight_kg,weight_lbs"
    const { workouts } = csvToWorkouts(
      csv(header, "Push,2024-01-15T10:00:00Z,Bench,1,1,5,80,176.37", "Push,2024-01-15T10:00:00Z,Press,1,1,5,0,100"),
    )
    assert.deepEqual(
      workouts[0].exercises.map((e) => [e.name, e.weight]),
      [
        ["Bench", 80],
        ["Press", 45.36],
      ],
    )
  })

  test("two workouts on one day stay apart, and re-importing the file finds them all", () => {
    const file = csv(
      HEVY_HEADER,
      '"Push","2 Jul 2025, 07:00","2 Jul 2025, 08:00","","Bench Press (Barbell)",,"","0","normal","80","5","","",""',
      '"Core","2 Jul 2025, 18:00","2 Jul 2025, 18:30","","Crunch",,"","0","normal","0","20","","",""',
    )
    const { workouts } = csvToWorkouts(file)
    assert.deepEqual(
      workouts.map((w) => [w.date, w.type]),
      [
        ["2025-07-02", "push"],
        ["2025-07-02", "core"],
      ],
    )
  })
})
