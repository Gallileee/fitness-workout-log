// src/components/SettingsTransfer.jsx
// What is kept only in this browser, out as a file and in from one (lib/settingsFile.js).
import { useRef, useState } from "react"
import { toIsoDate } from "../lib/adherence"
import { downloadFile } from "../lib/downloadFile"
import { MAX_SETTINGS_BYTES, settingsFileName, settingsToText, textToSettings } from "../lib/settingsFile"
import { t } from "../lib/i18n.js"

// kept: { preferences, goals, notes }. onLoad(settings from a file): returns false when the browser can't keep them.
function SettingsTransfer({ kept, onLoad }) {
  const inputRef = useRef(null)
  const [error, setError] = useState("")
  const [loaded, setLoaded] = useState("")

  const pick = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    setError("")
    setLoaded("")
    try {
      if (file.size > MAX_SETTINGS_BYTES) throw new Error(t("Tohle není soubor s nastavením z téhle aplikace."))
      const settings = textToSettings(await file.text())
      if (!onLoad(settings)) throw new Error(t("Nepovedlo se to uložit, úložiště prohlížeče je plné nebo vypnuté."))
      setLoaded(t("Načteno. Cílů: {goals}, poznámek ke cvikům: {notes}.", { goals: Object.keys(settings.goals).length, notes: Object.keys(settings.notes).length }))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <div className="goal-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => downloadFile(new Blob([settingsToText(kept)], { type: "application/json" }), settingsFileName(toIsoDate(new Date())))}
        >
          {t("Stáhnout")}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => inputRef.current.click()}>
          {t("Nahrát")}
        </button>
        <input ref={inputRef} type="file" accept=".json,application/json" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={pick} />
      </div>
      {loaded && (
        <p className="alert alert-success" role="status">
          {loaded}
        </p>
      )}
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export default SettingsTransfer
