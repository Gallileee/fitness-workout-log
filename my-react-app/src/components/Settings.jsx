// src/components/Settings.jsx
// Settings grouped into sections (Vzhled, Trénink with keep-screen-on and the plate calculator, Účet with the CSV export and import). Every choice is one
// row with the same structure: title and hint on the left, the control on the
// right. Wide controls (colours, font styles) go full width under the title.
import { useEffect, useRef, useState } from "react"
import Icon from "./Icon"
import IosInstallSteps from "./IosInstallSteps"
import SettingsTransfer from "./SettingsTransfer"
import { downloadFile } from "../lib/downloadFile"
import { useLanguageChoice } from "./useLanguageChoice"
import { FONT_THEMES, loadFontTheme } from "../lib/fonts"
import { workoutsToCsv, csvBlob, exportFileName } from "../lib/csvExport"
import { csvToWorkouts, planImport, formatImportErrors, MAX_IMPORT_BYTES } from "../lib/csvImport"
import { knownExerciseNames, namesToReview, renameExercises } from "../lib/exerciseNames"
import { BARS, PLATES } from "../lib/plates"
import { platesKey, rememberedImportName, withImportNames } from "../lib/preferences"
import { setCount } from "../lib/setLog"
import { isWarmup } from "../lib/warmups"
import { workoutTypeLabel } from "../lib/workoutTypes"
import { formatDayTime, formatNumber, workoutCount } from "../lib/format"
import { getLanguage, inThisLanguage, LANGUAGES, msg, plural, t } from "../lib/i18n.js"

const BAR_LABELS = { standard: msg("Olympijská"), light: msg("Lehká"), technique: msg("Technická") }
const kilos = (value) => formatNumber(value, 2)

const ACCENTS = [
  { value: "purple", label: msg("Fialová") },
  { value: "blue", label: msg("Modrá") },
  { value: "cyan", label: msg("Tyrkysová") },
  { value: "emerald", label: msg("Smaragdová") },
  { value: "lime", label: msg("Limetková") },
  { value: "amber", label: msg("Jantarová") },
  { value: "orange", label: msg("Oranžová") },
  { value: "rose", label: msg("Růžová") },
  { value: "fuchsia", label: msg("Purpurová") },
  { value: "mono", label: msg("Monochromatická") },
]

const APPEARANCE_ROWS = [
  {
    key: "density",
    title: msg("Rozestupy"),
    hint: msg("Kompaktní zobrazí víc najednou. Na mobilu zůstanou ovládací prvky dost velké na dotyk."),
    options: [
      { value: "comfortable", label: msg("Pohodlné") },
      { value: "compact", label: msg("Kompaktní") },
    ],
  },
  {
    key: "layout",
    title: msg("Rozložení"),
    hint: msg("Automaticky podle šířky okna, nebo vždy počítačové / mobilní."),
    options: [
      { value: "auto", label: msg("Automaticky") },
      { value: "desktop", label: msg("Počítač") },
      { value: "mobile", label: msg("Mobil") },
    ],
  },
]

const TRAINING_ROWS = [
  {
    key: "units",
    title: msg("Jednotky váhy"),
    hint: msg("Data se ukládají v kg; mění se jen zobrazení a zadávání."),
    options: [
      { value: "metric", label: "kg" },
      { value: "imperial", label: "lb" },
    ],
  },
  {
    key: "repRange",
    title: msg("Rozsah opakování"),
    hint: msg("Pro návrh dalšího tréninku: přidávej opakování až k horní hranici, pak přidej váhu a začni zase dole."),
    options: [
      { value: "4-6", label: "4–6" },
      { value: "6-10", label: "6–10" },
      { value: "8-12", label: "8–12" },
      { value: "12-15", label: "12–15" },
    ],
  },
  {
    key: "restTimer",
    title: msg("Pauza po přidání cviku"),
    hint: msg("Odpočet se spustí sám po „Přidat cvik“. Ručně ho spustíš tlačítkem Pauza."),
    options: [
      { value: "off", label: msg("Vyp.") },
      { value: "60", label: "1:00" },
      { value: "90", label: "1:30" },
      { value: "120", label: "2:00" },
      { value: "180", label: "3:00" },
    ],
  },
]

const KEEP_AWAKE_ROW = {
  key: "keepAwake",
  title: msg("Nechat obrazovku zapnutou"),
  options: [
    { value: "off", label: msg("Vyp.") },
    { value: "workout", label: msg("Při tréninku") },
    { value: "on", label: msg("Vždy") },
  ],
}

const REST_NOTIFY_ROW = {
  key: "restNotify",
  title: msg("Upozornit na konec pauzy"),
  options: [
    { value: "off", label: msg("Vyp.") },
    { value: "on", label: msg("Zap.") },
  ],
}

// Hint for the rest-notification row, by the status from useRestNotifications.
const REST_NOTIFY_HINTS = {
  unsupported: msg("Tento prohlížeč oznámení neumí. Funguje v Chrome, Edge, Firefoxu a Safari (na iPhonu jen z plochy)."),
  off: msg("Oznámení systému, když pauza skončí a aplikace je na pozadí. Prohlížeč se zeptá na povolení."),
  ask: msg("Zapnuto, ale oznámení zatím nejsou povolená. Povol je, až se prohlížeč zeptá."),
  on: msg("Zapnuto. Když budeš v jiné aplikaci, ozve se oznámení. Se zamčeným telefonem může přijít později."),
  blocked: msg("Prohlížeč oznámení blokuje. Povol je v nastavení webu (ikona vedle adresy) a vrať se sem."),
}

// Hint for the install row, by the answer from useInstall ("ios" has steps).
const INSTALL_HINTS = {
  prompt: msg("Otevře se jedním klepnutím, na celou obrazovku a i bez signálu."),
  "ios-other": msg("Na iPhonu a iPadu ji nainstaluješ ze Safari: otevři tam tuhle stránku."),
  installed: msg("Aplikace je nainstalovaná."),
  none: msg("Tlačítko tu je, když ho prohlížeč nabízí. Jinak zkus v jeho nabídce Instalovat nebo Přidat na plochu; možná už ji nainstalovanou máš."),
}

// Hint for the keep-awake row, by the choice and the status from useWakeLock.
const KEEP_AWAKE_HINTS = {
  unsupported: msg("Tento prohlížeč to neumí. Funguje v Chrome, Safari 16.4+ a Firefoxu 126+ přes https."),
  off: msg("Při tréninku: od otevření tréninku nebo spuštění pauzy do uložení. Vždy: kdykoli je aplikace otevřená (víc baterie)."),
  pending: msg("Zapnuto. Obrazovka zůstane svítit, až se k aplikaci vrátíš."),
  active: msg("Zapnuto. Obrazovka teď zůstane svítit."),
  error: msg("Prohlížeč to teď nepovolil (třeba kvůli úspoře baterie). Zkusí se to znovu po návratu do aplikace."),
  // "Při tréninku" and no workout going on.
  waiting: msg("Obrazovka zůstane svítit, až otevřeš trénink nebo spustíš pauzu, a do 5 minut po poslední pauze."),
}

function keepAwakeHint(choice, wakeLockStatus, workoutActive) {
  if (wakeLockStatus === "unsupported") return t(KEEP_AWAKE_HINTS.unsupported)
  if (choice === "off") return t(KEEP_AWAKE_HINTS.off)
  if (choice === "workout" && !workoutActive) return t(KEEP_AWAKE_HINTS.waiting)
  return t(KEEP_AWAKE_HINTS[wakeLockStatus])
}

function Settings({
  preferences,
  onChange,
  user,
  onLogout,
  loggingOut = false,
  workouts = [],
  workoutsFrom = null,
  onImport,
  lastImport = null,
  onUndoImport,
  templates = [],
  templatesError = "",
  onDeleteTemplate,
  wakeLockStatus = "off",
  workoutActive = false,
  notifyStatus = "off",
  onEnableNotify,
  demo = false,
  installWay = null,
  onInstall,
  kept,
  onLoadSettings,
}) {
  const set = (key, value) => onChange({ ...preferences, [key]: value })
  // Turning the notification on asks for permission from this click; the
  // setting stays on even if the answer is no, and the hint says what to do.
  const setNotify = (key, value) => {
    set(key, value)
    if (value === "on") onEnableNotify?.()
  }

  // The font cards preview every style, so load them all while Settings is open.
  useEffect(() => {
    for (const theme of FONT_THEMES) loadFontTheme(theme.value)
  }, [])

  return (
    <section className="settings" aria-labelledby="settings-title">
      <header className="page-header">
        <h2 id="settings-title" className="page-title">
          {t("Nastavení")}
        </h2>
        <p className="page-subtitle">{t("Ukládá se v tomto prohlížeči a projeví se hned.")}</p>
      </header>

      <div className="settings-layout">
        <SettingsSection title={t("Vzhled")} icon="brand">
          <LanguageRow />
          <SettingRow title={t("Barva zvýraznění")} hint={t("Tlačítka, grafy a aktivní položky.")} wide>
            <div className="swatch-picker" role="radiogroup" aria-label={t("Barva zvýraznění")}>
              {ACCENTS.map((a) => (
                <label key={a.value} className="swatch-option" title={t(a.label)}>
                  <input
                    type="radio"
                    name="accent"
                    value={a.value}
                    checked={preferences.accent === a.value}
                    onChange={() => set("accent", a.value)}
                    aria-label={t(a.label)}
                  />
                  <span className={`swatch swatch-${a.value}`} aria-hidden="true" />
                </label>
              ))}
            </div>
          </SettingRow>

          <SettingRow title={t("Styl písma")} hint={t("Nadpisy a čísla dostanou náladu herního žánru. Běžný text zůstává čitelný.")} wide>
            <div className="font-picker" role="radiogroup" aria-label={t("Styl písma")}>
              {FONT_THEMES.map((f) => (
                <label key={f.value} className="font-option" data-font={f.value}>
                  <input
                    type="radio"
                    name="font"
                    value={f.value}
                    checked={preferences.font === f.value}
                    onChange={() => set("font", f.value)}
                    aria-label={`${t(f.label)}: ${t(f.mood)}`}
                  />
                  <span className="font-option-body" aria-hidden="true">
                    <span className="font-sample">4×8 · 90</span>
                    <span className="font-option-label">{t(f.label)}</span>
                    <span className="font-option-mood">{t(f.mood)}</span>
                  </span>
                </label>
              ))}
            </div>
          </SettingRow>

          {APPEARANCE_ROWS.map((row) => (
            <ChoiceRow key={row.key} row={row} value={preferences[row.key]} onSelect={set} />
          ))}
        </SettingsSection>

        <div className="settings-column">
          <SettingsSection title={t("Trénink")} icon="timer">
            {TRAINING_ROWS.map((row) => (
              <ChoiceRow key={row.key} row={row} value={preferences[row.key]} onSelect={set} />
            ))}
            <ChoiceRow
              row={{ ...REST_NOTIFY_ROW, hint: t(REST_NOTIFY_HINTS[notifyStatus]) }}
              value={preferences.restNotify}
              onSelect={setNotify}
              disabled={notifyStatus === "unsupported"}
              action={
                notifyStatus === "ask" && (
                  <button type="button" className="btn btn-secondary btn-small" onClick={() => onEnableNotify?.()}>
                    {t("Povolit oznámení")}
                  </button>
                )
              }
            />
            <ChoiceRow
              row={{ ...KEEP_AWAKE_ROW, hint: keepAwakeHint(preferences.keepAwake, wakeLockStatus, workoutActive) }}
              value={preferences.keepAwake}
              onSelect={set}
              disabled={wakeLockStatus === "unsupported"}
            />
            <BarRow preferences={preferences} onSelect={set} />
            <PlatesRow preferences={preferences} onSelect={set} />
            {onDeleteTemplate && (
              <TemplatesRow templates={templates} error={templatesError} onDelete={onDeleteTemplate} />
            )}
          </SettingsSection>

          <SettingsSection title={t("Účet")} icon="settings">
            {!demo && <SettingRow title={t("Aplikace na ploše")} hint={installWay === "ios" ? <IosInstallSteps /> : t(INSTALL_HINTS[installWay] ?? INSTALL_HINTS.none)}>
              {installWay === "prompt" && (
                <button type="button" className="btn btn-secondary" onClick={onInstall}>
                  {t("Nainstalovat")}
                </button>
              )}
            </SettingRow>}
            <SettingRow title={demo ? t("Ukázkový účet") : t("Přihlášen jako")} hint={<strong className="text">{user.email}</strong>}>
              {demo ? (
                <a className="btn btn-secondary" href={inThisLanguage(import.meta.env.BASE_URL)}>
                  {t("Ukončit ukázku")}
                </a>
              ) : (
                <button type="button" className="btn btn-secondary" onClick={onLogout} disabled={loggingOut}>
                  <Icon name="logout" size={18} />
                  {loggingOut ? t("Odhlašuji…") : t("Odhlásit se")}
                </button>
              )}
            </SettingRow>
            <SettingRow title={t("Export tréninků")} hint={exportHint(workouts.length, workoutsFrom)}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadCsv(workouts)}
                disabled={workouts.length === 0}
              >
                <Icon name="download" size={18} />
                {t("Stáhnout CSV")}
              </button>
            </SettingRow>
            {onImport && (
              <ImportRow
                workouts={workouts}
                onImport={onImport}
                lastImport={lastImport}
                onUndoImport={onUndoImport}
                units={preferences.units}
                remembered={preferences.importNames}
                onRemember={(choices) => set("importNames", withImportNames(preferences.importNames, choices))}
                onForget={() => set("importNames", {})}
              />
            )}
            {onLoadSettings && (
              <SettingRow title={t("Přenos na jiné zařízení")} hint={t("Nastavení, cíle a poznámky ke cvikům jsou jen v tomhle prohlížeči. Stáhni je jako soubor a jinde ho nahraj. Tréninky a plán jsou v účtu.")}>
                <SettingsTransfer kept={kept} onLoad={onLoadSettings} />
              </SettingRow>
            )}
          </SettingsSection>
        </div>
      </div>
    </section>
  )
}

// Named in both languages, for whoever can't read the one on the screen.
function LanguageRow() {
  const { language, choose, error, focusRef } = useLanguageChoice()
  return (
    <SettingRow title="Jazyk / Language" hint={error}>
      <div className="segmented" role="radiogroup" aria-label="Jazyk / Language">
        {LANGUAGES.map((l) => (
          <label key={l.value} className="segmented-option" lang={l.value}>
            <input
              ref={l.value === language ? focusRef : undefined}
              type="radio"
              name="language"
              value={l.value}
              checked={l.value === language}
              onChange={() => choose(l.value)}
            />
            <span>{l.label}</span>
          </label>
        ))}
      </div>
    </SettingRow>
  )
}

// The bar for the plate calculator; the labels show its weight in the chosen unit.
function BarRow({ preferences, onSelect }) {
  const unit = preferences.units === "imperial" ? "lb" : "kg"
  const units = preferences.units === "imperial" ? "imperial" : "metric"
  const row = {
    key: "bar",
    title: t("Osa"),
    hint: t("Pro kalkulačku kotoučů u cviků s velkou činkou."),
    options: Object.entries(BARS).map(([value, weights]) => ({
      value,
      label: `${kilos(weights[units])} ${unit}`,
      title: t(BAR_LABELS[value]),
    })),
  }
  return <ChoiceRow row={row} value={preferences.bar} onSelect={onSelect} />
}

// The saved workout templates, each deletable after a confirmation in its row.
function TemplatesRow({ templates, error, onDelete }) {
  const [confirmId, setConfirmId] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [deleteError, setDeleteError] = useState("")
  const trashRefs = useRef(new Map())
  const rowRef = useRef(null)
  // After cancelling, the focus goes back to that trash button; after deleting, to the next
  // template's (or the previous one's, or the row).
  const focusTrash = (id) => requestAnimationFrame(() => (trashRefs.current.get(id) ?? rowRef.current)?.focus())

  const cancel = () => {
    const id = confirmId
    setConfirmId(null)
    focusTrash(id)
  }

  const remove = async (id) => {
    const index = templates.findIndex((t) => t.id === id)
    const neighbour = templates[index + 1] ?? templates[index - 1]
    setBusyId(id)
    setDeleteError("")
    try {
      await onDelete(id)
      setConfirmId(null)
      focusTrash(neighbour?.id)
    } catch (err) {
      setDeleteError(t("Šablonu se nepodařilo smazat: ") + (err?.message || t("neznámá chyba")))
    } finally {
      setBusyId(null)
    }
  }

  const hint = error
    ? t("Šablony teď nejdou načíst ani uložit ({error}). Je v databázi tabulka workout_templates?", { error })
    : templates.length
      ? t("Nový trénink z nich začneš v poli Šablona. Novou uložíš ikonou záložky u tréninku v historii.")
      : t("Zatím žádné. Trénink v historii uložíš jako šablonu ikonou záložky v jeho kartě.")

  return (
    <SettingRow title={t("Šablony tréninků")} hint={hint} wide={templates.length > 0}>
      {templates.length > 0 && (
        <ul className="template-list" ref={rowRef} tabIndex={-1} aria-label={t("Šablony tréninků")}>
          {templates.map((item) => (
            <li key={item.id}>
              <div className="template-meta">
                <strong>{item.name}</strong>
                <span>
                  {workoutTypeLabel(item.type)} · {item.exercises.map((ex) => ex.name).join(", ")}
                </span>
              </div>
              {confirmId === item.id ? (
                <div className="delete-confirm-actions" role="group" aria-label={t("Smazat šablonu {name}?", { name: item.name })}>
                  <button type="button" className="btn btn-ghost btn-small" onClick={cancel} autoFocus>
                    {t("Zrušit")}
                  </button>
                  <button type="button" className="btn btn-danger btn-small" onClick={() => remove(item.id)} disabled={busyId === item.id}>
                    {busyId === item.id ? t("Mažu…") : t("Smazat")}
                  </button>
                </div>
              ) : (
                <button
                  ref={(el) => {
                    if (el) trashRefs.current.set(item.id, el)
                    else trashRefs.current.delete(item.id)
                  }}
                  type="button"
                  className="icon-btn icon-btn-danger"
                  aria-label={t("Smazat šablonu {name}", { name: item.name })}
                  title={t("Smazat")}
                  onClick={() => {
                    setDeleteError("")
                    setConfirmId(item.id)
                  }}
                >
                  <Icon name="trash" size={18} />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleteError && (
        <p className="alert alert-error" role="alert">
          {deleteError}
        </p>
      )}
    </SettingRow>
  )
}

// Plates the gym has, as toggles. Each unit keeps its own list, so switching units
// doesn't lose the other one.
function PlatesRow({ preferences, onSelect }) {
  const units = preferences.units === "imperial" ? "imperial" : "metric"
  const unit = units === "imperial" ? "lb" : "kg"
  const key = platesKey(units)
  const selected = preferences[key] ?? []
  const toggle = (plate) =>
    onSelect(key, selected.includes(plate) ? selected.filter((p) => p !== plate) : [...selected, plate])

  return (
    <SettingRow
      title={t("Dostupné kotouče ({unit})", { unit })}
      hint={t("Kalkulačka počítá s páry těchto kotoučů. Bez žádného ukáže jen osu.")}
      wide
    >
      <div className="segmented plate-picker" role="group" aria-label={t("Dostupné kotouče")}>
        {PLATES[units].map((plate) => (
          <label key={plate} className="segmented-option">
            <input
              type="checkbox"
              checked={selected.includes(plate)}
              onChange={() => toggle(plate)}
              aria-label={`${kilos(plate)} ${unit}`}
            />
            <span>{kilos(plate)}</span>
          </label>
        ))}
      </div>
    </SettingRow>
  )
}

// Import from a CSV file: pick a file, see what it adds, then confirm. Nothing
// is saved before the confirmation, and a wrong file only shows its errors.
// Strong and Hevy files are read too; Strong doesn't say its weight unit, so
// its preview asks, starting from the unit chosen in Settings.
// Exercise names the app doesn't know are listed with a choice of the owner's
// or built-in names, filled in where one clearly fits (see exerciseNames.js),
// so imported history continues the same exercises. The choices are
// remembered after a successful import and fill in the next preview.
// state.status: idle | reading | preview | saving | done | error
function ImportRow({ workouts, onImport, lastImport, onUndoImport, units, remembered = {}, onRemember, onForget }) {
  const [state, setState] = useState({ status: "idle" })
  const inputRef = useRef(null)
  const pickRef = useRef(null)
  const busy = state.status === "reading" || state.status === "saving"
  const known = knownExerciseNames(workouts)

  // The new workouts and the duplicates, with the names as chosen.
  const withPlan = (next) => ({ ...next, ...planImport(renameExercises(next.parsed, next.map), workouts) })

  const preview = (text, fileName, weightUnit, previousMap = {}) => {
    const { workouts: parsed, errors, format, skipped } = csvToWorkouts(text, { weightUnit })
    if (errors.length) {
      setState({ status: "error", fileName, lines: formatImportErrors(errors) })
      return
    }
    // A remembered choice counts only while its target is still a known name (or "keep as new").
    const recall = (name) => {
      const target = rememberedImportName(remembered, name)
      return target === "" || known.includes(target) ? target : undefined
    }
    const names = namesToReview(parsed, known).map((n) => ({ ...n, remembered: recall(n.name) !== undefined }))
    const map = Object.fromEntries(
      names.map((n) => [n.name, previousMap[n.name] ?? recall(n.name) ?? n.suggestion ?? ""]),
    )
    setState(withPlan({ status: "preview", text, fileName, format, skipped, weightUnit, total: parsed.length, parsed, names, map }))
  }

  const rename = (name, target) => setState(withPlan({ ...state, map: { ...state.map, [name]: target } }))

  const pick = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) {
      const mb = MAX_IMPORT_BYTES / 1024 / 1024
      setState({ status: "error", lines: [t("Soubor je větší než {mb} MB. Rozděl ho na menší části.", { mb })] })
      return
    }
    setState({ status: "reading" })
    let text
    try {
      text = await file.text()
    } catch {
      setState({ status: "error", lines: [t("Soubor se nepodařilo přečíst.")] })
      return
    }
    preview(text, file.name, units === "imperial" ? "lb" : "kg")
  }

  const confirm = async () => {
    const { fresh, duplicates, map } = state
    setState({ ...state, status: "saving" })
    try {
      const count = await onImport(fresh, { fileName: state.fileName })
      if (Object.keys(map).length) onRemember?.(map)
      setState({ status: "done", count, duplicates })
    } catch (err) {
      setState({ status: "error", lines: [t("Tréninky se nepodařilo uložit: {message}", { message: err.message })] })
    }
  }

  const previewing = state.status === "preview" || state.status === "saving"
  const skippedText = previewing ? skippedSummary(state.skipped) : ""
  const warmups = previewing ? state.fresh.reduce((sum, w) => sum + setCount(w.exercises.filter(isWarmup)), 0) : 0

  return (
    <SettingRow title={t("Import tréninků")} hint={importHint(state)} wide={state.status !== "idle"}>
      <input
        ref={inputRef}
        type="file"
        accept=".csv,text/csv"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={pick}
      />
      {previewing && state.format === "strong" && (
        <div className="import-unit">
          <span id="import-unit-label">{t("Váhy v souboru ze Strongu jsou v")}</span>
          <div className="segmented" role="radiogroup" aria-labelledby="import-unit-label">
            {["kg", "lb"].map((unit) => (
              <label key={unit} className="segmented-option">
                <input
                  type="radio"
                  name="import-unit"
                  value={unit}
                  checked={state.weightUnit === unit}
                  disabled={busy}
                  onChange={() => preview(state.text, state.fileName, unit, state.map)}
                />
                <span>{unit}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {skippedText && <p className="import-skipped">{skippedText}</p>}
      {warmups > 0 && (
        <p className="import-skipped">
          {plural(
            warmups,
            "{n} rozcvičovací série: v historii bude vidět, do statistik se nepočítá.",
            "{n} rozcvičovací série: v historii budou vidět, do statistik se nepočítají.",
            "{n} rozcvičovacích sérií: v historii budou vidět, do statistik se nepočítají.",
          )}
        </p>
      )}
      {previewing && state.names.length > 0 && (
        <NameMapping names={state.names} map={state.map} known={known} onChange={rename} disabled={busy} />
      )}
      {previewing && state.fresh.length > 0 ? (
        <div className="import-actions">
          <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
            {state.status === "saving" ? t("Ukládám…") : plural(state.fresh.length, "Importovat {n} trénink", "Importovat {n} tréninky", "Importovat {n} tréninků")}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setState({ status: "idle" })} disabled={busy}>
            {t("Zrušit")}
          </button>
        </div>
      ) : (
        <div className="import-actions">
          <button ref={pickRef} type="button" className="btn btn-secondary" onClick={() => inputRef.current?.click()} disabled={busy}>
            <Icon name="upload" size={18} />
            {state.status === "reading" ? t("Čtu soubor…") : state.status === "idle" ? t("Nahrát CSV") : t("Vybrat jiný soubor")}
          </button>
        </div>
      )}
      {state.status === "error" && (
        <div className="alert alert-error import-result" role="alert">
          {state.fileName && <strong className="import-file">{state.fileName}</strong>}
          <ul>
            {state.lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {state.status === "done" && (
        <div className="alert alert-success import-result" role="status">
          {t("Importováno: {workouts}.", { workouts: workoutCount(state.count) })}
          {state.duplicates > 0 && ` ${t("Přeskočeno (už v účtu): {n}.", { n: state.duplicates })}`}
        </div>
      )}
      {!previewing && (lastImport || state.undone != null) && (
        <UndoImport
          lastImport={lastImport}
          onUndo={async () => {
            const count = await onUndoImport()
            setState({ status: "idle", undone: count })
            // The undo button is gone; the focus goes to the import button above the note.
            requestAnimationFrame(() => pickRef.current?.focus())
          }}
          undone={state.undone}
        />
      )}
      {!previewing && Object.keys(remembered).length > 0 && (
        <p className="import-remembered">
          {plural(
            Object.keys(remembered).length,
            "{n} zapamatovaný název cviku z importů.",
            "{n} zapamatované názvy cviků z importů.",
            "{n} zapamatovaných názvů cviků z importů.",
          )}{" "}
          <button type="button" className="btn btn-ghost btn-small" onClick={onForget} disabled={busy}>
            {t("Zapomenout")}
          </button>
        </p>
      )}
    </SettingRow>
  )
}

// "Poslední import: strong.csv, 1. 12. 14:05 – 12 tréninků" with an undo that asks first.
// undone: how many workouts the last undo deleted, for the note after it.
function UndoImport({ lastImport, onUndo, undone }) {
  const [step, setStep] = useState("idle") // idle | confirm | busy
  const [error, setError] = useState("")
  const undoRef = useRef(null)

  const run = async () => {
    setStep("busy")
    setError("")
    try {
      await onUndo()
      setStep("idle")
    } catch (err) {
      setError(t("Import se nepodařilo vrátit: ") + (err?.message || t("neznámá chyba")))
      setStep("confirm")
    }
  }

  const cancel = () => {
    setStep("idle")
    setError("")
    requestAnimationFrame(() => undoRef.current?.focus())
  }

  if (!lastImport) {
    return (
      <p className="import-undo muted small" role="status">
        {t("Import vrácen: smazáno {workouts}.", { workouts: workoutCount(undone) })}
      </p>
    )
  }

  const when = formatDayTime(new Date(lastImport.at))
  return (
    <div className="import-undo">
      <p className="muted small">
        {t("Poslední import: {file}, {when} – {workouts}.", { file: lastImport.fileName || "CSV", when, workouts: workoutCount(lastImport.count) })}
      </p>
      {step === "idle" ? (
        <button ref={undoRef} type="button" className="btn btn-ghost btn-small" onClick={() => setStep("confirm")}>
          {t("Vrátit import")}
        </button>
      ) : (
        <div
          className="delete-confirm"
          role="group"
          aria-label={t("Potvrzení vrácení importu")}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation()
              cancel()
            }
          }}
        >
          <span className="delete-confirm-text">
            {plural(
              lastImport.count,
              "Smazat {n} trénink z tohoto importu? Nejde to vrátit.",
              "Smazat {n} tréninky z tohoto importu? Nejde to vrátit.",
              "Smazat {n} tréninků z tohoto importu? Nejde to vrátit.",
            )}
          </span>
          <div className="delete-confirm-actions">
            <button type="button" className="btn btn-ghost btn-small" onClick={cancel} disabled={step === "busy"} autoFocus>
              {t("Zrušit")}
            </button>
            <button type="button" className="btn btn-danger btn-small" onClick={run} disabled={step === "busy"}>
              {step === "busy" ? t("Mažu…") : t("Smazat")}
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

// One row per imported exercise name the app doesn't know: keep it as a new
// exercise, or save it under a known name.
function NameMapping({ names, map, known, onChange, disabled }) {
  const matched = names.filter((n) => map[n.name]).length
  const recalled = names.filter((n) => n.remembered).length
  const options = [...known].sort((a, b) => a.localeCompare(b, getLanguage()))
  return (
    <fieldset className="import-names">
      <legend>
        {t("Názvy cviků: {matched} spárováno, {fresh}", { matched, fresh: plural(names.length - matched, "{n} nový", "{n} nové", "{n} nových") })}
      </legend>
      <p className="import-names-hint">
        {t("Spárovaný cvik naváže na tvou historii, návrhy a rekordy.")}{" "}
        {recalled === 0
          ? t("Předvyplněné páry aplikace odhadla podle názvu.")
          : recalled === names.length
            ? t("Všechny volby jsou z minulého importu.")
            : t("{recalled} z {all} voleb jsou z minulého importu, ostatní aplikace odhadla podle názvu.", { recalled, all: names.length })}{" "}
        {t("Volby si zapamatuje pro příští import.")}
      </p>
      <ul>
        {names.map(({ name }) => (
          <li key={name} className="import-name-row">
            <span className="import-name-from">{name}</span>
            <select
              className="input input-select input-compact"
              aria-label={t("Uložit „{name}“ jako", { name })}
              value={map[name] ?? ""}
              onChange={(e) => onChange(name, e.target.value)}
              disabled={disabled}
            >
              <option value="">{t("Nový cvik (ponechat název)")}</option>
              {options.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </fieldset>
  )
}

// What a Strong or Hevy file had that the app doesn't store, or "".
function skippedSummary(skipped) {
  if (!skipped) return ""
  const parts = []
  if (skipped.noReps) {
    parts.push(
      plural(
        skipped.noReps,
        "{n} série bez opakování (kardio, výdrž)",
        "{n} série bez opakování (kardio, výdrž)",
        "{n} sérií bez opakování (kardio, výdrž)",
      ),
    )
  }
  if (skipped.assisted) parts.push(plural(skipped.assisted, "{n} série s asistencí", "{n} série s asistencí", "{n} sérií s asistencí"))
  if (skipped.restTimer) parts.push(plural(skipped.restTimer, "{n} záznam pauzy", "{n} záznamy pauzy", "{n} záznamů pauzy"))
  if (skipped.workouts) {
    parts.push(plural(skipped.workouts, "{n} trénink bez silových cviků", "{n} tréninky bez silových cviků", "{n} tréninků bez silových cviků"))
  }
  return parts.length ? t("Vynechá se: {parts}.", { parts: parts.join(", ") }) : ""
}

const FORMAT_NAMES = { strong: "Strong", hevy: "Hevy" }

function importHint(state) {
  if (state.status === "preview" || state.status === "saving") {
    const source = FORMAT_NAMES[state.format] ? ` (${FORMAT_NAMES[state.format]})` : ""
    const parts = [`${state.fileName}${source}: ${workoutCount(state.total)}`]
    if (state.duplicates) parts.push(t("{n} už máš, ty se přeskočí", { n: state.duplicates }))
    return `${parts.join(", ")}. ${state.fresh.length ? t("Nové tréninky se přidají k historii.") : t("Nic nového k importu.")}`
  }
  return t("CSV z „Stáhnout CSV“ (i po úpravě v Excelu), ze Strongu nebo z Hevy. Tréninky, které už máš, se přeskočí.")
}

// from: { time, partial } when the account couldn't be loaded and these are the browser's copy.
function exportHint(count, from) {
  if (count === 0) return t("Zatím není co exportovat.")
  const all = t("{workouts} jako tabulka pro Excel nebo Google Sheets. Váhy jsou v kg.", { workouts: workoutCount(count) })
  if (!from) return all
  const { time } = from
  return `${all} ${from.partial
    ? t("Jen to, co je uložené v zařízení z {time}, bez nejstarších tréninků.", { time })
    : t("Jen to, co je uložené v zařízení z {time}.", { time })}`
}

const downloadCsv = (workouts) => downloadFile(csvBlob(workoutsToCsv(workouts)), exportFileName())

function SettingsSection({ title, icon, children }) {
  return (
    <section className="card settings-section">
      <h3 className="settings-section-title">
        <span className="settings-section-icon" aria-hidden="true">
          <Icon name={icon} size={16} />
        </span>
        {title}
      </h3>
      <div className="settings-rows">{children}</div>
    </section>
  )
}

function SettingRow({ title, hint, wide = false, children }) {
  return (
    <div className={`setting-row ${wide ? "setting-row-wide" : ""}`}>
      <div className="setting-text">
        <div className="setting-title">{title}</div>
        {hint && <div className="setting-hint">{hint}</div>}
      </div>
      <div className="setting-control">{children}</div>
    </div>
  )
}

// A setting with a few exclusive choices, shown as a segmented control.
// action: an optional button shown under the choices (e.g. to ask for a permission again).
function ChoiceRow({ row, value, onSelect, disabled = false, action }) {
  const choices = (
    <div className="segmented" role="radiogroup" aria-label={t(row.title)}>
      {row.options.map((opt) => (
        <label key={opt.value} className="segmented-option" title={opt.title}>
          <input
            type="radio"
            name={row.key}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onSelect(row.key, opt.value)}
            disabled={disabled}
          />
          <span>{t(opt.label)}</span>
        </label>
      ))}
    </div>
  )
  return (
    <SettingRow title={t(row.title)} hint={typeof row.hint === "string" ? t(row.hint) : row.hint}>
      {action ? (
        <div className="setting-control-stack">
          {choices}
          {action}
        </div>
      ) : (
        choices
      )}
    </SettingRow>
  )
}

export default Settings
