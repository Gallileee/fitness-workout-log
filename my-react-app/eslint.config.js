import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'playwright-report', 'test-results']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      // ESLint 10 counts <Component /> as a use, so unused components and
      // constants are reported too; only names starting with _ are exempt.
      'no-unused-vars': ['error', { varsIgnorePattern: '^_' }],
    },
  },
  // Playwright hands its fixtures over with a function called `use`, which isn't React's hook.
  { files: ['e2e/**', 'playwright.config.js'], languageOptions: { globals: globals.node }, rules: { 'react-hooks/rules-of-hooks': 'off' } },
])
