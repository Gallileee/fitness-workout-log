// src/components/DemoNote.jsx
// On every page of the demo (lib/demoMode.js): what it is, and the way out.
import { inThisLanguage, t } from "../lib/i18n.js"
function DemoNote() {
  return (
    <p className="alert load-error app-update demo-note" role="note">
      <span>{t("Ukázka s vymyšlenými daty. Změny zmizí, jakmile stránku zavřeš.")}</span>
      <a className="btn btn-secondary btn-small" href={inThisLanguage(import.meta.env.BASE_URL)}>
        {t("Přihlásit se")}
      </a>
    </p>
  )
}

export default DemoNote
