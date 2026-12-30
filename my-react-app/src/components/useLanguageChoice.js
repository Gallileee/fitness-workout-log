// src/components/useLanguageChoice.js
// What the two places with a choice of language share. Another language draws the whole screen again (App.jsx),
// so the control that was used is a new one and has to get the focus back.
import { useCallback, useState } from "react"
import { changeLanguage, t, useLanguage } from "../lib/i18n"
import { browserStorage } from "../lib/preferences"

let justChosen = false

export function useLanguageChoice() {
  const language = useLanguage()
  const [error, setError] = useState("")
  const focusRef = useCallback((element) => {
    if (!element || !justChosen) return
    justChosen = false
    element.focus()
  }, [])
  const choose = async (next) => {
    setError("")
    justChosen = true
    try {
      await changeLanguage(next, browserStorage())
    } catch {
      justChosen = false
      setError(t("Druhý jazyk se nepovedlo stáhnout. Zkus to znovu s připojením."))
    }
  }
  return { language, choose, error, focusRef }
}
