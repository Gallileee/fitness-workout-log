// appShellPlugin.js
// Vite plugin: writes the list of built files into the service worker (public/sw.js),
// so it knows what to save for opening the app offline.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const WORKER = 'sw.js'
const DEMO = /(^|\/)publicDemo-[^/]*\.js$/ // src/demo/publicDemo.js
const PLACEHOLDER = /^const BUILD = .*$/m

// files: { name: contents } of everything the build serves, names relative to the base path.
// entry: the files index.html asks for. shell: saved at install. lazy: saved when first used.
export function describeBuild(files, workerSource) {
  const names = Object.keys(files)
    .filter((name) => name !== WORKER && !name.endsWith('.map'))
    .sort()
  const html = String(files['index.html'] ?? '')
  const assets = names.filter((name) => name !== 'index.html')
  // woff2 is enough: every browser this build targets reads it.
  // Nor does the sample data of the demo belong on everybody's device.
  const lazy = assets.filter((name) => name.endsWith('.woff2') || DEMO.test(name))
  const shell = assets.filter((name) => !/\.(woff2?|ttf|otf)$/.test(name) && !DEMO.test(name))
  const entry = shell.filter((name) => /\.(js|css)$/.test(name) && html.includes(name))

  const hash = createHash('sha256').update(workerSource)
  for (const name of names) hash.update(`\0${name}\0`).update(files[name])
  return { version: hash.digest('hex').slice(0, 12), entry, shell, lazy }
}

export function fillWorker(workerSource, build) {
  if (!PLACEHOLDER.test(workerSource)) throw new Error(`${WORKER} has no "const BUILD = …" line to fill in`)
  if (!build.entry.length) throw new Error('index.html names no built files, so the app could not open offline')
  return workerSource.replace(PLACEHOLDER, () => `const BUILD = ${JSON.stringify(build)}`)
}

function publicFiles(dir) {
  if (!dir || !existsSync(dir)) return {}
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((item) => item.isFile() && !item.name.startsWith('.'))
      .map((item) => {
        const file = path.join(item.parentPath, item.name)
        return [path.relative(dir, file).replaceAll('\\', '/'), readFileSync(file)]
      }),
  )
}

export function appShell() {
  let config
  return {
    name: 'app-shell',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    writeBundle(options, bundle) {
      const files = publicFiles(config.publicDir)
      for (const [name, item] of Object.entries(bundle)) files[name] = item.type === 'chunk' ? item.code : item.source
      const source = readFileSync(path.join(config.publicDir, WORKER), 'utf8')
      writeFileSync(path.join(options.dir, WORKER), fillWorker(source, describeBuild(files, source)))
    },
  }
}
