// src/components/IosInstallSteps.jsx
// How to put the app on the home screen from Safari, which has no install button for pages.
// The installed app has its own storage there, hence the last sentence.
import { t } from "../lib/i18n.js"
function IosInstallSteps() {
  return (
    <p>
      V Safari klepni na <strong>{t("Sdílet")}</strong> (čtverec se šipkou nahoru, někdy schovaný pod ···) a vyber{" "}
      <strong>{t("Přidat na plochu")}</strong>. V aplikaci z plochy se pak přihlas znovu.
    </p>
  )
}

export default IosInstallSteps
