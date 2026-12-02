import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  NETWORK_CHANGED,
  NETWORK_CHANGED_RETRIES,
  watchNetworkChanged,
} from '../scripts/lib/network-changed.mjs';
import { pinFonts } from '../tests/helpers/pinned-fonts';

/**
 * One screenshot per story (#473). The list comes from the built catalog's own
 * index, so a new story is covered the day it is written and fails until its
 * baseline is committed.
 */
interface StoryEntry {
  id: string;
  title: string;
  name: string;
  type: string;
}

const index = JSON.parse(
  readFileSync(join(import.meta.dirname, '../../web/storybook-static/index.json'), 'utf8'),
) as { entries: Record<string, StoryEntry> };
const stories = Object.values(index.entries).filter((e) => e.type === 'story');

/**
 * Stories whose picture is not a function of their inputs. Each needs its
 * reason: an entry here is a story nobody is watching.
 */
const UNSTABLE: Record<string, string> = {};

/** Per load; a retry extends the test timeout by this much. A story normally renders in under 1 s. */
const RENDER_TIMEOUT_MS = 8_000;

for (const story of stories) {
  test(`${story.title} / ${story.name}`, async ({ page }) => {
    test.skip(story.id in UNSTABLE, UNSTABLE[story.id]);
    await pinFonts(page);
    // A story whose chunk import died with ERR_NETWORK_CHANGED (a host interface
    // changed, #2094) gets one more load; any other render failure fails now.
    const net = watchNetworkChanged(page);
    for (let attempt = 0; ; attempt++) {
      net.reset();
      let failure: unknown;
      try {
        await page.goto(`/iframe.html?id=${story.id}&viewMode=story`);
      } catch (e) {
        // The page load itself can die with the network change, and is retried then.
        // Any other navigation failure is terminal, whatever else the visit saw.
        if (!String(e).includes(NETWORK_CHANGED)) throw e;
        failure = e;
      }
      if (failure === undefined) {
        try {
          await page.waitForFunction(
            () => {
              const root = document.querySelector('#storybook-root');
              return !!root && root.innerHTML.trim() !== '';
            },
            undefined,
            { timeout: RENDER_TIMEOUT_MS },
          );
          break;
        } catch (e) {
          failure = e;
        }
      }
      if (attempt >= NETWORK_CHANGED_RETRIES || !net.seen()) {
        throw new Error(
          `${story.id} did not render within ${RENDER_TIMEOUT_MS} ms` +
            (net.seen() ? ', again after ERR_NETWORK_CHANGED' : ' (no ERR_NETWORK_CHANGED seen)'),
          { cause: failure },
        );
      }
      test.info().annotations.push({ type: 'retried', description: NETWORK_CHANGED });
      // Each retry brings its own render budget, so the 30 s default never cuts one short.
      test.setTimeout(test.info().timeout + RENDER_TIMEOUT_MS + 2_000);
      console.warn(`${story.id}: re-loading after ${NETWORK_CHANGED}`);
    }
    net.stop();
    // A play function runs after the first render; wait for it, as the gates do.
    await page.waitForFunction(() => {
      const renders = (
        window as unknown as { __STORYBOOK_PREVIEW__?: { storyRenders?: { phase?: string }[] } }
      ).__STORYBOOK_PREVIEW__?.storyRenders;
      if (!Array.isArray(renders)) return true;
      return renders.every(
        (r) => !r?.phase || ['finished', 'errored', 'aborted'].includes(r.phase),
      );
    });
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${story.id}.png`, { animations: 'disabled' });
  });
}
