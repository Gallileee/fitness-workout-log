import { createClient } from "@supabase/supabase-js"
import { isDemo } from "./lib/demoMode"
import { startLanguage } from "./lib/i18n"
import { browserStorage } from "./lib/preferences"

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// The demo's client is a chunk of its own, so only its visitors download it. Its notes are written in the
// language on the screen, so that one has to be known.
async function openDemo() {
  await startLanguage(browserStorage())
  return (await import("./demo/publicDemo.js")).supabase
}

export const supabase = isDemo() ? await openDemo() : createClient(supabaseUrl, supabaseKey)
