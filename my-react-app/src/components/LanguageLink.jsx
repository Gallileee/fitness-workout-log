// src/components/LanguageLink.jsx
// On the sign-in page: the other language, in its own words.
import { LANGUAGES } from "../lib/i18n"
import { useLanguageChoice } from "./useLanguageChoice"

function LanguageLink() {
  const { language, choose, error, focusRef } = useLanguageChoice()
  const other = LANGUAGES.find((l) => l.value !== language)
  return (
    <div className="auth-language">
      <button ref={focusRef} type="button" className="btn btn-ghost btn-small" lang={other.value} onClick={() => choose(other.value)}>
        {other.label}
      </button>
      {error && (
        <p className="alert alert-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export default LanguageLink
