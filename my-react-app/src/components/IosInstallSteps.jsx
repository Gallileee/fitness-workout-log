// src/components/IosInstallSteps.jsx
// How to put the app on the home screen from Safari, which has no install button for pages.
// The installed app has its own storage there, hence the last sentence.
import { rich, t } from "../lib/i18n.js"
function IosInstallSteps() {
  return (
    <p>
      {rich("V Safari klepni na {share} (čtverec se šipkou nahoru, někdy schovaný pod ···) a vyber {add}. V aplikaci z plochy se pak přihlas znovu.", {
        share: <strong>{t("Sdílet")}</strong>,
        add: <strong>{t("Přidat na plochu")}</strong>,
      })}
    </p>
  )
}

export default IosInstallSteps
