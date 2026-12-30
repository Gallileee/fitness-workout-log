import { createClient } from "@supabase/supabase-js"
import { isDemo } from "./lib/demoMode"

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY

// The demo's client is a chunk of its own, so only its visitors download it.
export const supabase = isDemo() ? (await import("./demo/publicDemo.js")).supabase : createClient(supabaseUrl, supabaseKey)
