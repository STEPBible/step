import * as fs from 'fs';
import * as path from 'path';
import type { Page } from '@playwright/test';

/**
 * localStorage as STEP's Backbone.localStorage writes it, for a returning
 * visitor. Each model is stored under `<collection>-<id>` and the collection
 * key (`settings`, `history-searches`, `sidebar`, `passage-searches`) holds the
 * comma-separated list of ids. Fixtures live in e2e/fixtures/user-data/.
 */
export function loadStorageFixture(name: string): Record<string, string> {
  return JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'fixtures', 'user-data', `${name}.json`), 'utf8'));
}

/**
 * Put a fixture into localStorage before the app starts. It is written once
 * per browser context (a reload must not overwrite what the app saved since).
 */
export async function seedStorage(page: Page, data: Record<string, string>) {
  await page.addInitScript((entries) => {
    if (window.localStorage.getItem('e2e.seeded')) return;
    for (const [key, value] of Object.entries(entries)) window.localStorage.setItem(key, value);
    window.localStorage.setItem('e2e.seeded', '1');
  }, data);
}

/** Everything in localStorage, parsed where it is JSON. */
export const readStorage = (page: Page) =>
  page.evaluate(() => {
    const out: Record<string, string> = {};
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)!;
      out[key] = window.localStorage.getItem(key)!;
    }
    return out;
  });
