// src/components/DemoNote.jsx
// On every page of the demo (lib/demoMode.js): what it is, and the way out.
function DemoNote() {
  return (
    <p className="alert load-error app-update demo-note" role="note">
      <span>Ukázka s vymyšlenými daty. Změny zmizí, jakmile stránku zavřeš.</span>
      <a className="btn btn-secondary btn-small" href={import.meta.env.BASE_URL}>
        Přihlásit se
      </a>
    </p>
  )
}

export default DemoNote
