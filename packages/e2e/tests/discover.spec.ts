import type { APIRequestContext } from '@playwright/test';
import { test, expect, ADMIN, FIXTURE, bearer } from '../helpers';
import {
  FIXTURE_ADDON_TOKEN,
  RICK_ASTLEY_PAYLOAD,
  startFixtureAddon,
  type FixtureAddon,
} from './helpers/fixture-addon';
import { resetFixtureLidarr, seedFixtureLidarr } from './helpers/fixture-lidarr';
import {
  clearFixtureMetabrainz,
  seedFixtureMetabrainz,
  type FixtureReleaseGroup,
} from './helpers/fixture-metabrainz';

const ADDON_ID = 'fixture-discover-addon';
const SEED_ARTIST = FIXTURE.single.artist;
const SEED_MBID = 'd1500000-0000-4000-8000-000000000000';

/** Five artists the seed's listeners also play; none is in the library. */
const SUGGESTED = ['Get', 'Hide', 'Avoid', 'Keep', 'Stay'].map((word, i) => ({
  word,
  mbid: `d15c0000-0000-4000-8000-00000000000${i + 1}`,
  name: `Discover ${word} Artist`,
  album: {
    id: `d15c0a1b-0000-4000-8000-00000000000${i + 1}`,
    title: `Discover ${word} Album`,
    type: 'album',
    firstReleaseDate: '1990-05-01',
    tags: word === 'Avoid' ? ['heavy metal'] : ['rock'],
    listens: 1000 - i,
  } satisfies FixtureReleaseGroup,
}));
const [GET, HIDE, AVOID] = SUGGESTED;

/**
 * Discover end to end (#2117): a library artist's MBID seeds it, the fixture
 * ListenBrainz/MusicBrainz answer the lookups the server makes in the
 * background, the tiles fill, and a Get goes through the fixture Lidarr and
 * addon into Activity. Not interested, its restore in Settings, and an avoided
 * genre each change the row. The job is never completed, so nothing lands.
 */
test.describe('discover new artists', () => {
  let addon: FixtureAddon;
  let auth: Record<string, string>;
  let seedArtistId = '';

  const tile = (page: import('@playwright/test').Page, mbid: string) =>
    page.locator(`[data-testid="discover-tile"][data-mbid="${mbid}"]`);

  const discoverJobs = async (request: APIRequestContext) => {
    const res = await request.get('/api/downloads/jobs', { headers: auth });
    const jobs = res.ok() ? ((await res.json()) as Array<{ id: string; method: string }>) : [];
    return jobs.filter((j) => j.method === ADDON_ID);
  };

  test.beforeAll(async ({ request }) => {
    const login = await request.post('/api/auth/login', { data: ADMIN });
    auth = bearer(((await login.json()) as { token: string }).token);

    const artists = (await (
      await request.get('/api/library/artists', { headers: auth })
    ).json()) as Array<{ id: string; name: string }>;
    seedArtistId = artists.find((a) => a.name === SEED_ARTIST)?.id ?? '';
    expect(seedArtistId, 'fixture seed artist must exist').not.toBe('');
    const tagged = await request.put(`/api/library/artists/${seedArtistId}/mbid`, {
      headers: auth,
      data: { mbid: SEED_MBID },
    });
    expect(tagged.ok()).toBeTruthy();

    await seedFixtureMetabrainz({
      similar: {
        [SEED_MBID]: SUGGESTED.map((s, i) => ({
          artist_mbid: s.mbid,
          name: s.name,
          score: 0.9 - i * 0.1,
        })),
      },
      releaseGroups: Object.fromEntries(SUGGESTED.map((s) => [s.mbid, [s.album]])),
    });
    await seedFixtureLidarr([
      {
        id: 31,
        foreignArtistId: GET.mbid,
        artistName: GET.name,
        albums: [
          {
            id: 311,
            foreignAlbumId: GET.album.id,
            title: GET.album.title,
            year: 1990,
            tracks: ['Discover Song'],
          },
        ],
      },
    ]);

    addon = await startFixtureAddon({
      id: ADDON_ID,
      payload: {
        // Never completed, so the file's own tags never land.
        flacPath: RICK_ASTLEY_PAYLOAD.flacPath,
        artist: GET.name,
        album: GET.album.title,
        title: 'Discover Song',
        filename: `Music\\${GET.name}\\${GET.album.title}\\01 Discover Song.flac`,
      },
    });
    expect(
      (
        await request.post('/api/plugins/addons', {
          headers: auth,
          data: { url: addon.url, token: FIXTURE_ADDON_TOKEN },
        })
      ).status(),
    ).toBe(201);
    expect(
      (
        await request.post(`/api/plugins/${ADDON_ID}/enable`, {
          headers: auth,
          data: { consent: true },
        })
      ).ok(),
    ).toBeTruthy();

    const prefs = await request.put('/api/discover/preferences', {
      headers: auth,
      data: {
        seedSource: 'library',
        genresFavoured: [],
        genresAvoided: [],
        releaseTypes: ['album'],
        yearFrom: null,
        yearTo: null,
      },
    });
    expect(prefs.ok()).toBeTruthy();
  });

  test.afterAll(async ({ request }) => {
    for (const job of await discoverJobs(request)) {
      await request.delete(`/api/downloads/jobs/${job.id}`, { headers: auth }).catch(() => {});
    }
    await request.delete(`/api/plugins/addons/${ADDON_ID}`, { headers: auth }).catch(() => {});
    await addon?.close();
    await resetFixtureLidarr();
    await clearFixtureMetabrainz([SEED_MBID, ...SUGGESTED.map((s) => s.mbid)]);
    for (const s of SUGGESTED) {
      await request.delete(`/api/discover/dismissals/${s.mbid}`, { headers: auth }).catch(() => {});
    }
    await request
      .put('/api/discover/preferences', {
        headers: auth,
        data: {
          seedSource: 'auto',
          genresFavoured: [],
          genresAvoided: [],
          releaseTypes: ['album'],
          yearFrom: null,
          yearTo: null,
        },
      })
      .catch(() => {});
    if (seedArtistId) {
      await request
        .put(`/api/library/artists/${seedArtistId}/mbid`, { headers: auth, data: { mbid: null } })
        .catch(() => {});
    }
  });

  test('the tiles fill from the seed, and Get reaches Activity', async ({ page, request }) => {
    await page.goto('/get?tab=discover');
    await expect(page.getByTestId('get-tab-discover')).toBeVisible();
    for (const s of SUGGESTED) await expect(tile(page, s.mbid)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(SEED_ARTIST).first()).toBeVisible();
    // The Activity pane belongs to its own tab only.
    await expect(page.locator('app-downloads')).toHaveCount(0);

    await tile(page, GET.mbid).getByTestId('catalog-album-get').click();
    await expect
      .poll(async () => (await discoverJobs(request)).length, { timeout: 30_000 })
      .toBe(1);

    await page.goto('/get?tab=activity');
    await expect(page.getByTestId('downloads-active')).toContainText(GET.album.title, {
      timeout: 15_000,
    });
  });

  test('Not interested hides an artist, Settings restores it, and an avoided genre drops one', async ({
    page,
  }) => {
    await page.goto('/get?tab=discover');
    await expect(tile(page, HIDE.mbid)).toBeVisible({ timeout: 45_000 });

    // The tile goes before the server answers; Settings must read the saved dismissal.
    const dismissed = page.waitForResponse(
      (r) =>
        r.url().includes('/api/discover/dismissals') && r.request().method() === 'POST' && r.ok(),
    );
    await tile(page, HIDE.mbid).getByTestId('discover-tile-dismiss').click();
    await dismissed;
    await expect(tile(page, HIDE.mbid)).toHaveCount(0);

    await page.goto('/settings/discover');
    // Settings groups open collapsed (settings-consistency); open the two used here.
    for (const group of ['discover-hidden', 'discover-genres']) {
      const section = page.locator(`[data-group-id="${group}"]`);
      if (!(await section.getByTestId('settings-group-body').isVisible())) {
        await section.getByTestId('settings-group-toggle').click();
      }
    }
    const hidden = page.getByTestId('discover-hidden-row').filter({ hasText: HIDE.name });
    await expect(hidden).toBeVisible();
    await hidden.getByTestId('discover-hidden-restore').click();
    await expect(hidden).toHaveCount(0);

    const avoid = page.locator('[data-picker="discover-avoid"]');
    await avoid.getByTestId('genre-picker-input').fill('Metal');
    // The chip is drawn before the save answers; wait for the save itself.
    const saved = page.waitForResponse(
      (r) =>
        r.url().includes('/api/discover/preferences') && r.request().method() === 'PUT' && r.ok(),
    );
    await avoid.getByTestId('genre-picker-add').click();
    await saved;
    await expect(avoid.getByTestId('genre-chip')).toContainText('Metal');

    await page.goto('/get?tab=discover');
    await expect(tile(page, HIDE.mbid)).toBeVisible({ timeout: 15_000 });
    await expect(tile(page, AVOID.mbid)).toHaveCount(0);
    await expect(tile(page, GET.mbid)).toBeVisible();
  });
});
