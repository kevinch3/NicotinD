import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';

/**
 * `check:route-auth` proves every `/api` group has an `app.use('<prefix>/*', auth)` line. Whether
 * that pattern MATCHES a request is the router's decision, and a Hono major can change it without
 * touching our source. See docs/quality-gates.md "Route auth is checked twice".
 */
const source = readFileSync(
  fileURLToPath(new URL('../../api/src/index.ts', import.meta.url)),
  'utf8',
);
const protectedPrefixes = [
  ...source.matchAll(/^\s*app\.use\('(\/api\/[\w/-]+)\/\*',\s*auth\);/gm),
].map((m) => m[1]);
// Any other spelling of the same call (wrapped, double-quoted) has to be read too.
const authMounts = [...source.matchAll(/\.use\(\s*[^,()]+,\s*auth\b/g)].length;

test('reads every auth mount in the API entry point', () => {
  expect(protectedPrefixes.length).toBeGreaterThanOrEqual(30);
  expect(protectedPrefixes).toHaveLength(authMounts);
});

test('answers without a session where it is meant to', async ({ request }) => {
  expect((await request.get('/api/health')).status()).toBe(200);
});

// The bare prefix is the case at risk: `/*` has to match nothing as well as something.
for (const [shape, suffix] of [
  ['the bare prefix', ''],
  ['a trailing slash', '/'],
  ['a child path', '/x'],
  ['a nested path', '/x/y/z'],
]) {
  test(`refuses a request without a session on ${shape}`, async ({ request }) => {
    const answered: string[] = [];
    for (const prefix of protectedPrefixes) {
      for (const method of ['GET', 'POST']) {
        const res = await request.fetch(prefix + suffix, { method, maxRedirects: 0 });
        if (res.status() !== 401) answered.push(`${method} ${prefix}${suffix} → ${res.status()}`);
      }
    }
    expect(answered).toEqual([]);
  });
}
