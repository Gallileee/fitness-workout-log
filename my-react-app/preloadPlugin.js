// preloadPlugin.js
// Vite plugin: the first screen needs one more file, and which one depends on the address and the visitor: the
// client of the account or the demo's, and the English texts. The browser would find out only after it has run the
// main script, a round trip later. A small script in index.html asks for them at once.

const CHUNKS = {
  account: /node_modules\/@supabase\/supabase-js\//,
  demo: /src\/demo\/publicDemo\.js$/,
  english: /src\/lib\/english\.js$/,
}

// The names of the built files, by what they are for: { account: "assets/dist-1a2b.js", … }
export function findChunks(bundle) {
  const chunks = Object.values(bundle).filter((item) => item.type === 'chunk' && item.isDynamicEntry)
  return Object.fromEntries(
    Object.entries(CHUNKS).map(([use, module]) => {
      const chunk = chunks.find((c) => module.test((c.facadeModuleId ?? '').replaceAll('\\', '/')))
      if (!chunk) throw new Error(`no built file for "${use}", so it can't be asked for in advance`)
      return [use, chunk.fileName]
    }),
  )
}

// Runs in the page, before anything else. Only a hint: the app decides itself (lib/demoMode.js, lib/i18n.js), and when
// this guesses otherwise, a file is downloaded for nothing.
export function askForFiles(files, { document, location, navigator, storage }) {
  const query = new URLSearchParams(location.search)
  const demo = query.has('demo')
  let language = query.get('lang')
  let stored = null
  try {
    if (!demo) stored = storage()
  } catch {
    // Site data is blocked.
  }
  language ??= stored?.getItem('fitness.language') ?? (stored?.getItem('user') || /^(cs|sk)\b/i.test(navigator.language) ? 'cs' : 'en')
  for (const file of [demo ? files.demo : files.account, language === 'en' && files.english]) {
    if (!file) continue
    const link = document.createElement('link')
    link.rel = 'modulepreload'
    link.href = file
    document.head.append(link)
  }
}

export function preloadFirstScreen() {
  let base
  return {
    name: 'preload-first-screen',
    apply: 'build',
    configResolved(config) {
      base = config.base
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const files = Object.fromEntries(Object.entries(findChunks(bundle)).map(([use, file]) => [use, base + file]))
        const page = '{ document, location, navigator, storage: () => localStorage }'
        return [{ tag: 'script', children: `(${askForFiles})(${JSON.stringify(files)}, ${page})`, injectTo: 'head' }]
      },
    },
  }
}
