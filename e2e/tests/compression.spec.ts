import { test, expect, queryUrl, verses } from './support/fixtures';

/**
 * The embedded server gzips text responses (the ~700 KB JS bundle shrinks to ~210 KB), which matters on slow
 * connections.
 */
test('the JS bundle is sent gzipped', async ({ page }) => {
  test.skip(!!process.env.STEP_DEBUG, 'the unminified page has no bundle');
  const encodings = new Map<string, string | undefined>();
  page.on('response', (r) => {
    if (/\/js\/step\.[^/]*\.min\.js$/.test(r.url())) encodings.set(r.url(), r.headers()['content-encoding']);
  });
  await page.goto(queryUrl('version=KJV@reference=John.3'));
  await expect(verses(page).first()).toBeVisible();
  expect(encodings.size).toBeGreaterThan(0);
  for (const [url, encoding] of encodings) expect(encoding, url).toBe('gzip');
});

test('a passage is sent gzipped', async ({ request }) => {
  const reply = await request.get('/rest/search/masterSearch/version=KJV%7Creference=John.3');
  expect(reply.ok()).toBe(true);
  expect(reply.headers()['content-encoding']).toBe('gzip');
});
