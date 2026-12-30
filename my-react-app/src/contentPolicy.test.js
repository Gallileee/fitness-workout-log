import { createHash } from "node:crypto"
import { expect, test } from "vitest"
import { contentPolicy } from "../securityPlugin"

const parts = (html, address) => Object.fromEntries(contentPolicy(html, address).split("; ").map((part) => [part.split(" ")[0], part.split(" ").slice(1)]))

test("allows exactly the page's own inline scripts, by their content", () => {
  const code = "(function () { 'a' })()"
  const policy = parts(`<script>${code}</script><script type="module" src="/a.js"></script>`)
  expect(policy["script-src"]).toEqual(["'self'", `'sha256-${createHash("sha256").update(code).digest("base64")}'`])
  expect(policy["default-src"]).toEqual(["'none'"])
})

test("talks to the Supabase project's address and no other, or to none", () => {
  expect(parts("", "https://abc.supabase.co/some/path")["connect-src"]).toEqual(["'self'", "https://abc.supabase.co"])
  for (const missing of [undefined, "", "not an address"]) expect(parts("", missing)["connect-src"]).toEqual(["'self'"])
})
