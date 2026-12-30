import { test, expect, expandGroup } from '../helpers';

/**
 * Settings → Mosaic tiles: the chosen kinds are what the home mosaic lists.
 * Puts the shared admin back on the default set afterwards.
 */
test.describe('mosaic tile choice', () => {
  const DEFAULTS = ['song', 'genre', 'playlist', 'vibe'];

  test.afterEach(async ({ page }) => {
    await page.goto('/settings');
    await page.evaluate(async (mosaicKinds) => {
      await fetch('/api/me/preferences', {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${localStorage.getItem('nicotind_token')}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ mosaicKinds }),
      });
      localStorage.removeItem('nicotind-prefs');
    }, DEFAULTS);
  });

  test('shows only albums once only albums are ticked, also after a reload', async ({ page }) => {
    await page.goto('/settings');
    await expandGroup(page, 'settings-appearance');
    const box = (kind: string) => page.getByTestId(`mosaic-kind-${kind}`);
    await box('album').check();
    for (const kind of DEFAULTS) await box(kind).uncheck();
    await expect(box('album')).toBeDisabled();

    await page.goto('/');
    const links = page.getByTestId('mosaic-tile-link');
    await expect(links.first()).toHaveAttribute('data-tile-kind', 'album');
    await page.reload();
    await expect(links.first()).toHaveAttribute('data-tile-kind', 'album');
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute('data-tile-kind', 'album');
    }
  });
});
