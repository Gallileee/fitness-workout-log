import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ErrorPage from './components/ErrorPage.jsx'
import { startLanguage } from './lib/i18n.js'
import { browserStorage } from './lib/preferences.js'

await startLanguage(browserStorage())

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorPage>
      <App />
    </ErrorPage>
  </StrictMode>,
)
