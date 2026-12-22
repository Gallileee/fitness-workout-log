// src/components/InstallOffer.jsx
// The offer to install the app, on the overview. App decides when it is a good moment.
import IosInstallSteps from "./IosInstallSteps"

function InstallOffer({ way, onInstall, onDismiss }) {
  return (
    <section className="alert install-offer" aria-labelledby="install-title">
      <div className="install-offer-text">
        <h2 id="install-title" className="install-offer-title">
          Měj aplikaci na ploše
        </h2>
        {way === "ios" ? <IosInstallSteps /> : <p>Otevře se jedním klepnutím, na celou obrazovku a i bez signálu.</p>}
      </div>
      <div className="install-offer-actions">
        <button type="button" className="btn btn-ghost btn-small" onClick={onDismiss}>
          Ne, díky
        </button>
        {way === "prompt" && (
          <button type="button" className="btn btn-primary btn-small" onClick={onInstall}>
            Nainstalovat
          </button>
        )}
      </div>
    </section>
  )
}

export default InstallOffer
