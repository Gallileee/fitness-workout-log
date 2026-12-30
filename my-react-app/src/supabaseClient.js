import { isDemo } from "./lib/demoMode"
import { startLanguage } from "./lib/i18n"
import { browserStorage } from "./lib/preferences"

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// Each client is a chunk of its own: the demo's visitors don't need Supabase, nor the others the demo.
// preloadPlugin.js has the right one downloaded along with the main script. The demo's notes are written in the
// language on the screen, so that one has to be known.
async function openDemo() {
  await startLanguage(browserStorage())
  return (await import("./demo/publicDemo.js")).supabase
}

export const supabase = isDemo() ? await openDemo() : (await import("@supabase/supabase-js")).createClient(supabaseUrl, supabaseKey)
