// securityPlugin.js
// Vite plugin: a Content Security Policy in index.html. The sign-in of an account is kept in the browser, so a script
// that got into the page could take it. With this one the browser runs only the app's own files and talks only to
// the app's own server and its Supabase project.
// In the page and not in a header, because it has the hash of the script preloadPlugin.js writes there, and so it
// goes wherever the build goes. What only a header can say (who may show the app in a frame) is in vercel.json.
import { createHash } from 'node:crypto'

const originOf = (address) => {
  try {
    return new URL(address).origin
  } catch {
    return null // no .env: the build works, only without an account
  }
}

export function contentPolicy(html, supabaseUrl) {
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`)
  return Object.entries({
    'default-src': ["'none'"],
    'script-src': ["'self'", ...inline],
    'style-src': ["'self'"],
    'img-src': ["'self'", 'data:'], // the arrow of selects in App.css
    'font-src': ["'self'"],
    'connect-src': ["'self'", originOf(supabaseUrl)].filter(Boolean),
    'manifest-src': ["'self'"],
    'worker-src': ["'self'"],
    'form-action': ["'self'"],
    'base-uri': ["'none'"],
  })
    .map(([name, sources]) => `${name} ${sources.join(' ')}`)
    .join('; ')
}

export function contentSecurity() {
  let supabaseUrl
  return {
    name: 'content-security',
    apply: 'build',
    configResolved(config) {
      supabaseUrl = config.env.VITE_SUPABASE_URL
    },
    transformIndexHtml: {
      order: 'post', // after preloadPlugin.js
      handler: (html) => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: contentPolicy(html, supabaseUrl) }, injectTo: 'head-prepend' }],
    },
  }
}
