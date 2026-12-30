import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { appShell } from './appShellPlugin.js'
import { preloadFirstScreen } from './preloadPlugin.js'
import { contentSecurity } from './securityPlugin.js'

// Parts of supabase-js the app doesn't use: src/lib/unusedSupabase.js takes their place.
const UNUSED_SUPABASE = ['realtime-js', 'storage-js', 'functions-js']

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // `npm run demo` has no choice to make: its client is in the main script.
  plugins: [react(), appShell(), mode !== 'demo' && preloadFirstScreen(), contentSecurity()],
  resolve: {
    alias: [
      {
        find: new RegExp(`^@supabase/(${UNUSED_SUPABASE.join('|')})$`),
        replacement: fileURLToPath(new URL('./src/lib/unusedSupabase.js', import.meta.url)),
      },
      // `npm run demo` (mode "demo") replaces the real Supabase client with an
      // in-memory one with sample data, so the UI works without a Supabase project.
      ...(mode === 'demo'
        ? [
            {
              find: /^(\.\.?\/)+supabaseClient(\.js)?$/,
              replacement: fileURLToPath(new URL('./src/demo/demoSupabaseClient.js', import.meta.url)),
            },
          ]
        : []),
    ],
  },
  // Fonts stay files: securityPlugin.js allows none inside the CSS, and most of the small ones are never used.
  build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  // `npm test`: unit tests for src/lib and component tests, in a simulated browser (jsdom).
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{js,jsx}'], // e2e/ is for Playwright
    setupFiles: ['./src/test/setup.js'],
    restoreMocks: true,
    // Through Vite, so the tests get the same supabase-js as the build.
    server: { deps: { inline: ['@supabase/supabase-js'] } },
  },
}))
