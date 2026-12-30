// src/components/ErrorPage.jsx
// Instead of an empty page when something in the app fails. What was typed is in the browser (lib/workoutDraft.js), so
// loading the page again loses nothing.
import { Component } from "react"
import { t } from "../lib/i18n.js"

class ErrorPage extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="error-page" role="alert">
        <h1>{t("Aplikace se zasekla")}</h1>
        <p>{t("Tréninky v účtu i ten rozepsaný jsou v pořádku. Načti stránku znovu.")}</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
          {t("Načíst znovu")}
        </button>
      </main>
    )
  }
}

export default ErrorPage
