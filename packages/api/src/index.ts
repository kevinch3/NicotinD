import { hostname } from 'node:os';
import { HuntScheduler } from './services/hunt-scheduler.js';
import { OpenAPIHono } from '@hono/zod-openapi';
import { swaggerUI } from '@hono/swagger-ui';
import { serveStatic, createBunWebSocket } from 'hono/bun';
import { nativeAppCors } from './middleware/cors.js';
import { trackInFlight } from './middleware/in-flight.js';
import { startLoopBlockRecorder } from './services/loop-block-store.js';
import type {
  NicotinDConfig,
  TrackStatus,
  ArtistInfoResult,
  GenreQuery,
  GenreResult,
} from '@nicotind/core';
import type { Lidarr } from './lidarr/index.js';
import type { ServiceManager } from './service-manager/index.js';
import { authMiddleware } from './middleware/auth.js';
import { errorHandler } from './middleware/error-handler.js';
import { authRoutes } from './routes/auth.js';
import { setupRoutes } from './routes/setup.js';
import { searchRoutes } from './routes/search.js';
import { downloadRoutes } from './routes/downloads.js';
import { libraryRoutes } from './routes/library.js';
import { ShareRescanScheduler } from './services/share-rescan-scheduler.js';
import { streamingRoutes } from './routes/streaming.js';
import { healthRoutes } from './routes/health.js';
import { recordBootVersion } from './services/update-check.js';
import { systemRoutes } from './routes/system.js';
import { settingsRoutes } from './routes/settings.js';
import { adminRoutes } from './routes/admin.js';
import { presenceRoutes } from './routes/presence.js';
import { historyRoutes } from './routes/history.js';
import { privacyRoutes } from './routes/privacy.js';
import { userPreferencesRoutes } from './routes/user-preferences.js';
import { recommendationRoutes } from './routes/recommendations.js';
import { discoverRoutes } from './routes/discover.js';
import { DiscoverLookupService } from './services/discover/lookup.service.js';
import { discoverPlanner } from './services/discover/suggestions.js';
import { ListenBrainzClient } from './services/listenbrainz-client.js';
import { playbackRoutes } from './routes/playback.js';
import { libraryEventRoutes } from './routes/library-events.js';
import { curationRoutes, describeTarget } from './routes/curation.js';
import { deleteOne } from './services/library-deletion.js';
import { mutateSongMetadata } from './services/song-metadata-mutate.js';
import { mutateSongGenre } from './services/song-genre-mutate.js';
import { mutateArtistIdentity } from './services/artist-identity-mutate.js';
import { usersRoutes } from './routes/users.js';
import { shareRoutes } from './routes/share.js';
import { radioPollAdminRoutes, radioPollPublicRoutes } from './routes/radio-polls.js';
import { devicesRoutes } from './routes/devices.js';
import { inviteAdminRoutes, invitePublicRoutes } from './routes/invites.js';
import { passwordResetAdminRoutes, passwordResetPublicRoutes } from './routes/password-reset.js';
import { adminUserEmailRoutes } from './routes/admin-user-email.js';
import { mailAdminRoutes } from './routes/mail.js';
import { MailService } from './services/mail/mailer.js';
import { MailSettingsStore } from './services/mail/settings.js';
import { resolveServerName } from './services/server-name.js';
import { accountRoutes } from './routes/account.js';
import { recoveryPublicRoutes, withRecovery } from './routes/recovery.js';
import { RecoverySetting } from './services/recovery-setting.js';
import { agentTokensRoutes } from './routes/agent-tokens.js';
import { subsonicKeysRoutes } from './routes/subsonic-keys.js';
import { openSubsonicRoutes } from './routes/opensubsonic.js';
import { internalUpstream } from './services/opensubsonic-upstream.js';
import { mcpRoutes } from './routes/mcp.js';
import { remoteAccessRoutes } from './routes/remote-access.js';
import { importRoutes } from './routes/import.js';
import { importUploadRoutes } from './routes/import-upload.js';
import { shouldServeSpaIndex } from './services/spa-fallback.js';
import { cacheControlForStatic } from './services/static-cache.js';
import { ImportUploadService } from './services/import-upload.service.js';
import { LibraryImportService } from './services/library-import.service.js';
import { reviewRoutes } from './routes/review.js';
import { RemoteAccess } from './services/tailscale.js';
import { shareMetaHandler } from './routes/share-meta.js';
import { discographyRoutes } from './routes/discography.js';
import { AlbumGetService } from './services/album-get.service.js';
import { TrackGetService } from './services/track-get.service.js';
import { AutoCompleteService } from './services/auto-complete.service.js';
import { catalogNotConfiguredRoutes, catalogRoutes } from './routes/catalog.js';
import { MusicBrainzClient, MB_USER_AGENT } from './services/musicbrainz-client.js';
import { archiveRoutes } from './routes/archive.js';
import { ArchiveSearchService } from './services/archive-search.service.js';
import { spotifyRoutes } from './routes/spotify.js';
import {
  SpotifySearchService,
  gatedSpotifyArtistImageLookup,
} from './services/spotify-search.service.js';
import { makePluginArtistImageLookup } from './services/artist-image-plugin.js';
import { sourcesRoutes } from './routes/sources.js';
import { CandidateSearchAggregator } from './services/candidate-search.js';
import {
  AlbumHuntOrchestrator,
  ArchiveAlbumHunter,
  SpotifyAlbumHunter,
} from './services/source-hunter.js';
import { archiveToCandidate, spotifyToCandidate } from '@nicotind/core';
import { watchlistRoutes } from './routes/watchlist.js';
import { playlistRoutes } from './routes/playlists.js';
import { acquireRoutes } from './routes/acquire.js';
import { AcquireMetadataPrefetch } from './services/acquire-metadata-prefetch.js';
import { pluginRoutes } from './routes/plugins.js';
import { radioRoutes } from './routes/radio.js';
import { PluginRegistry } from './services/plugins/registry.js';
import { upsertTrackStatus } from './services/plugins/host-context.js';
import { recordAcquireJobTrack } from './services/acquire-playlist.js';
import { registerBuiltinPlugins } from './services/plugins/builtin.js';
import {
  activeRemoteAcquisitionAddon,
  loadRegisteredAddons,
  promotePendingAddons,
} from './services/addons/manager.js';
import { registerBundledAddons } from './services/addons/bundled/registry.js';
import { AddonJobPoller } from './services/addons/job-poller.js';
import { AddonCircuitBreaker } from './services/addons/circuit-breaker.js';
import { AcquisitionToggle } from './services/acquisition-toggle.js';
import { RegistrationToggle, readRegistrationEnv } from './services/registration-toggle.js';
import {
  requireAcquisitionEnabledMiddleware,
  requireAcquisitionMiddleware,
} from './services/plugins/gate.js';
import { AcquireWatcher } from './services/acquire-watcher.js';
import { DiscographyService } from './services/discography.service.js';
import { mountWebUiMissing, webUiBuilt } from './middleware/web-dist-missing.js';
import { startLibraryPickup } from './services/library-pickup.js';
import { sourceEnabled } from './services/source-plugin-ids.js';
import { CatalogService } from './services/catalog-search.service.js';
import { ArtistProvisioningService } from './services/artist-provisioning.service.js';
import { lidarrRootPolicyFor } from './services/lidarr-root.js';
import { applyIdleBudgets } from './middleware/idle-budget.js';
import { SingleEnrichmentService } from './services/single-enrichment.service.js';
import { WatchlistService } from './services/watchlist.service.js';
import { AutoAcquireService } from './services/auto-acquire.service.js';
import { reconcileOnBoot as reconcileAcquisitionJobs } from './services/acquisition-job-store.js';
import { recordAttempt, setAttemptRecorder } from './services/acquisition-attempts.js';
import { MaintenanceService } from './services/maintenance/maintenance.service.js';
import { reconcileTranscodeRunsOnBoot } from './services/transcode-run-store.js';
import { LibraryProcessingService } from './services/library-processing.service.js';
import { AudioFeaturesClient } from './services/audio-features-client.js';
import { ProviderRegistry } from './services/provider-registry.js';
import { LibrarySearchProvider } from './services/providers/library-provider.js';
import { reservedDirsFor } from './services/library-paths.js';
import { sweepStaleTranscodeTemps } from './services/post-download-transcode.js';
import { isKnownOneActName } from './services/artist-identity-store.js';
import { LibraryScanner, artistIdFor, type RebucketResult } from './services/library-scanner.js';
import { backfillAcquisitions } from './services/acquisition-backfill.js';
import { albumIdsForPaths } from './services/album-ids-for-paths.js';
import { LibraryCurator } from './services/library-curator.js';
import { LibraryOrganizer } from './services/library-organizer.js';
import { getDownloadsSettings } from './services/downloads-settings.js';
import { getLibraryFormatSettings } from './services/library-format-settings.js';
import { AcoustIdLookup } from './services/acoustid-lookup.js';
import { normalizeArtistForGrouping, normalizeForGrouping } from './services/album-grouping.js';
import { createLogger } from '@nicotind/core';
import { getDatabase, initDatabase } from './db.js';
import { dirname, join } from 'node:path';
import { createWebSocketHandlers } from './services/websocket.js';
import { coalescedRun } from './services/coalesced-run.js';
import { runLibrarySyncCycle } from './services/library-sync-cycle.js';
import { closeResolvedJointCards } from './services/joint-credits.js';
import type { AuthEnv } from './middleware/auth.js';

export type ProcessingRef = { current: LibraryProcessingService | null };

export interface CreateAppOptions {
  config: NicotinDConfig;
  lidarr: Lidarr | null;
  serviceManager: ServiceManager;
  webDistPath?: string;
  saveLidarrConnectionFn?: (conn: { url: string; apiKey: string }) => void;
  stagingDir?: string;
  acoustidApiKey?: string;
  version?: string;
}

export function createApp({
  config,
  lidarr,
  serviceManager,
  webDistPath,
  saveLidarrConnectionFn,
  stagingDir,
  acoustidApiKey,
  version,
}: CreateAppOptions) {
  const expandedDataDir = config.dataDir.startsWith('~')
    ? config.dataDir.replace('~', process.env.HOME ?? '/root')
    : config.dataDir;

  const db = initDatabase(expandedDataDir);

  // Version-history ledger: record every version this server has ever booted
  // (support: "did this DB ever run 0.1.180?"). One INSERT OR IGNORE per boot.
  if (version) recordBootVersion(db, version);

  // Every addon hunt and enqueue lands one row in the attempt ledger (#1626).
  setAttemptRecorder((record) => recordAttempt(db, record));

  // Startup hygiene for the unified acquisition jobs: fail items idle past the
  // 24h valve (a restart must never strand a job "downloading") and prune
  // long-finished jobs. Same contract the AcquireWatcher gives acquire_jobs.
  reconcileAcquisitionJobs(db);

  const expandedMusicDir = config.musicDir.startsWith('~')
    ? config.musicDir.replace('~', process.env.HOME ?? '/root')
    : config.musicDir;

  // Work nobody is waiting on — enrichment, pollers — fails fast while Lidarr's
  // breaker is open instead of queueing more requests into it (#1581).
  const backgroundLidarr = lidarr?.background() ?? null;

  // Canonical-library pipeline: the native LibraryScanner reads tags off disk
  // straight into our sqlite (replacing Navidrome's async scan), LibraryCurator
  // hides/classifies. The UI reads only from these tables.
  // One reserved set for the whole process: the dirs the organizer writes to
  // are exactly the dirs the scanner skips. → docs/library-path-conventions.md
  const reservedDirs = reservedDirsFor({
    downloadsDir: config.downloads.dir,
    unsortedRoot: `${expandedDataDir}/unsorted`,
  });
  const scanner = new LibraryScanner(expandedMusicDir, db, reservedDirs);
  // A temp encode orphaned by a hard kill (deploy restart, OOM) is invisible to
  // the scanner as of #841, but still costs disk — and installs predating that
  // fix hold leaks under the old scannable name. Sweep once at boot.
  sweepStaleTranscodeTemps(expandedMusicDir);
  const curator = new LibraryCurator(db);
  const syncLog = createLogger('library-sync');
  // Declared here (assigned below, once its deps exist) so the incremental scan
  // seam can fire an eager processing kick the moment a download is scanned in —
  // late-bound via `.current`, evaluated at call time.
  const processingRef: ProcessingRef = { current: null };
  // Coalesced: a song delete, genre edit or artist merge each trigger this, and
  // a burst of them used to start one overlapping full scan apiece (#1303).
  const runSyncAndCurate = coalescedRun(async (): Promise<void> => {
    try {
      await runLibrarySyncCycle({
        scanFull: () => scanner.scanFull(),
        closeResolvedCards: () => void closeResolvedJointCards(db),
        reclassifyAll: () => curator.reclassifyAll('full-sync'),
        // Runs once (guarded by a library_sync_state marker); cheap no-op on
        // subsequent boots.
        backfillAcquisitions: () => backfillAcquisitions(db),
        // A fresh install, or downloads that arrived while the server was down,
        // start enriching now instead of at the next tick.
        kickEnrichment: () => void processingRef.current?.enrichNewSongsNow(),
      });
    } catch (err) {
      syncLog.error({ err }, 'Library scan/curate cycle failed');
    }
  });
  // Reconcile a just-organized batch at the download→library seam: expand the
  // post-move file paths to their album folders and run an album-scoped
  // rescan + orphan-row prune, so cross-wave duplicate rows never surface (not
  // only after the next full scan). Synchronous from the caller's view — no
  // async external scanner, so no scan-timing races.
  // A curation fix re-buckets only the artists it names (#1521): a full scan
  // took 15 s on prod to move 3 songs. Reclassifies just the albums touched.
  const rebucket = async (names: string[]): Promise<RebucketResult> => {
    const result = await scanner.rebucketArtists(names);
    curator.reclassify(result.albumIds, 'curation-fix');
    return result;
  };
  const reconcileAlbumDirs = async (albumDirs: string[]): Promise<void> => {
    try {
      // Nothing landed → nothing to reconcile and nothing to reclassify. This
      // used to run a full-library reclassify even for an empty batch.
      if (albumDirs.length === 0) return;
      const touchedAlbumIds = await scanner.reconcileAlbums(albumDirs);
      curator.reclassify(touchedAlbumIds, 'scan-incremental');
      // A scanned song is library-visible at once; this nudges enrichment (and
      // the new-album cover fill) for it now rather than at the next tick.
      // Fire-and-forget: a no-op if a run is already in flight, and never blocks
      // the scan seam.
      void processingRef.current?.enrichNewSongsNow();
    } catch (err) {
      syncLog.error({ err }, 'Incremental reconcile/curate failed');
    }
  };
  const scanIncremental = (relPaths: string[]): Promise<void> =>
    reconcileAlbumDirs([...new Set(relPaths.map((p) => dirname(join(expandedMusicDir, p))))]);
  // First full scan runs in the background — the UI gracefully shows an empty
  // library until it lands rather than blocking startup.
  void runSyncAndCurate();

  // Music dropped into the library folder shows up without a manual Sync
  // (#1740): a watcher for local disks, an opt-in periodic sync for network
  // shares. Both feed the same reconcile/sync paths as everything else.
  const libraryPickup = startLibraryPickup({
    musicDir: expandedMusicDir,
    reserved: reservedDirs,
    watch: config.libraryWatch,
    rescanMinutes: config.libraryRescanMinutes,
    reconcileAlbumDirs,
    runSync: runSyncAndCurate,
  });

  const app = new OpenAPIHono();
  const { upgradeWebSocket, websocket } = createBunWebSocket();

  // Cross-origin support for the native (Capacitor) app — see middleware/cors.ts.
  app.use('/api/*', nativeAppCors());

  // Attribute a blocked event loop to the request holding it (#1058). Mounted
  // before auth so a request that never reaches a route still cannot be the
  // unexplained one.
  app.use('/api/*', trackInFlight());
  startLoopBlockRecorder(db);

  app.route(
    '/api/health',
    healthRoutes(version, undefined, {
      db,
      disk: { data: expandedDataDir, music: expandedMusicDir },
    }),
  );

  // Documentation
  app.doc('/openapi.json', {
    openapi: '3.0.0',
    info: {
      version: '1.0.0',
      title: 'NicotinD API',
      description: 'API for NicotinD — Soulseek acquisition + native music library/streaming',
    },
  });

  app.get('/doc', swaggerUI({ url: '/openapi.json' }));

  // Global middleware
  app.onError(errorHandler);

  // Shared LibraryOrganizer: moves files from any staging dir into
  // <musicDir>/<Artist>/<Album>/<NN - Title>.<ext>. Reused by both
  // DownloadWatcher (slskd) and AcquireWatcher (yt-dlp/spotdl).
  const sharedOrganizer = new LibraryOrganizer({
    musicDir: config.musicDir,
    stagingDir,
    acoustid:
      config.metadataFix.enabled && acoustidApiKey ? new AcoustIdLookup(acoustidApiKey) : undefined,
    unsortedRoot: `${expandedDataDir}/unsorted`,
    preferFlacSkipMp3: config.downloads.preferFlacSkipMp3,
    // A reader, not a value: the operator can change this at runtime and the
    // organizer outlives the edit (#824 — on prod the config file is absent, so
    // the stored setting is the only writable home).
    transcodeLossless: () =>
      getDownloadsSettings(db, config.downloads.transcodeLossless).transcodeLossless,
    libraryFormat: () => getLibraryFormatSettings(db).format,
    jobLookup: (directory) => {
      const exact = db
        .query<{ artist_name: string | null; album_title: string | null }, [string]>(
          `SELECT artist_name, album_title FROM album_jobs
           WHERE directory = ? AND album_title IS NOT NULL
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(directory);
      if (exact) return { artist: exact.artist_name, album: exact.album_title };

      const segments = directory.replace(/\\/g, '/').split('/').filter(Boolean);
      if (segments.length < 2) return null;
      const candidateAlbum = segments[segments.length - 1]!;
      const candidateArtist = segments[segments.length - 2]!;
      const normAlbum = normalizeForGrouping(candidateAlbum);
      const normArtist = normalizeArtistForGrouping(candidateArtist);

      const activeJobs = db
        .query<{ artist_name: string; album_title: string }, []>(
          `SELECT artist_name, album_title FROM album_jobs
           WHERE state = 'active' AND artist_name IS NOT NULL AND album_title IS NOT NULL
           ORDER BY created_at DESC LIMIT 50`,
        )
        .all();

      for (const job of activeJobs) {
        if (
          normalizeForGrouping(job.album_title) === normAlbum &&
          normalizeArtistForGrouping(job.artist_name) === normArtist
        ) {
          return { artist: job.artist_name, album: job.album_title };
        }
      }
      return null;
    },
    // A compound the library knows is one act keeps its album even when the job
    // was created for one of its members.
    // Through an alias too, as the scanner's fold guard reads it.
    oneActLookup: (name) => isKnownOneActName(db, name, artistIdFor),
    // Canonical Lidarr track titles for an album folder, so the reconciler drops
    // foreign rips (matching the scanner's canonical-aware track selection). The
    // folder is named by the canonical title (see jobLookup above), so its
    // last-two segments map back to the album_jobs artist/album.
    canonicalTitlesLookup: (dir) => {
      const segs = dir.replace(/\\/g, '/').split('/').filter(Boolean);
      if (segs.length < 2) return null;
      const album = segs[segs.length - 1]!;
      const artist = segs[segs.length - 2]!;
      const row = db
        .query<{ canonical_tracks_json: string }, [string, string]>(
          `SELECT canonical_tracks_json FROM album_jobs
           WHERE artist_name = ? AND album_title = ? AND canonical_tracks_json IS NOT NULL
           ORDER BY created_at DESC LIMIT 1`,
        )
        .get(artist, album);
      if (!row) return null;
      try {
        const parsed = JSON.parse(row.canonical_tracks_json);
        return Array.isArray(parsed) && parsed.length ? (parsed as string[]) : null;
      } catch {
        return null;
      }
    },
  });

  // The acquisition-jobs hygiene (24h idle valve + TTL prune) used to ride the
  // retry reconciler's sweep; with the slskd engine addon-side (phase 3) it
  // runs on its own interval so a vanished transfer can never strand a job.
  const jobHygieneTimer = setInterval(() => reconcileAcquisitionJobs(db), 60_000);
  jobHygieneTimer.unref?.();

  // Spotify portrait lookup for the artist-image enrichment task. Bridged through
  // a ref because SpotifySearchService is constructed further down (it needs the
  // plugin registry for live creds); the scheduler only invokes this lazily during
  // a run, by which point the ref is populated.
  const spotifyArtistImageRef: { lookup: ((name: string) => Promise<string | null>) | null } = {
    lookup: null,
  };
  // Plugin-backed (Discogs) portrait lookup for the same chain (issue #422) —
  // same ref-bridge: populated once the plugin registry exists below.
  // `interactive` backs the on-demand fill route: a person's click is never
  // refused by Lidarr's breaker, only background work is (#1581).
  const artistImagePluginRef: {
    lookup: ((artist: { id: string; name: string }) => Promise<string | null>) | null;
    interactive: ((artist: { id: string; name: string }) => Promise<string | null>) | null;
  } = { lookup: null, interactive: null };

  // Discogs artist-info lookup for the artist-info enrichment task (issue #195).
  // Same ref-bridge as spotifyArtistImageRef: LibraryProcessingService is
  // constructed before the plugin registry exists, so the scheduler only
  // invokes this lazily during a run, by which point the ref is populated.
  const artistInfoRef: {
    lookup: ((mbid: string) => Promise<ArtistInfoResult | null>) | null;
  } = { lookup: null };
  // Same lazy-ref pattern for the release-scoped genre capability (#194).
  const genreRef: {
    lookup: ((query: GenreQuery) => Promise<GenreResult | null>) | null;
  } = { lookup: null };

  // Analysis-sidecar client for the audio-features enrichment task; null when
  // no sidecar is configured (the task then reports itself unavailable).
  const audioFeaturesClient = config.analysis.url
    ? new AudioFeaturesClient({ baseUrl: config.analysis.url })
    : null;

  // Windowed library-processing scheduler — runs enrichment tasks (BPM, genre,
  // key, energy, audio features, artist images) over the library, only inside
  // the configured daily window.
  // Acquisition-toggle ref: the toggle is constructed after the services that
  // read it; before it exists, report "enabled".
  const acquisitionOnRef: { enabled: (() => boolean) | null } = { enabled: null };
  processingRef.current = new LibraryProcessingService({
    db,
    lidarr: backgroundLidarr,
    musicDir: expandedMusicDir,
    dataDir: expandedDataDir,
    lookupArtistImageSpotify: (name) =>
      spotifyArtistImageRef.lookup?.(name) ?? Promise.resolve(null),
    lookupArtistImageDiscogs: (artist) =>
      artistImagePluginRef.lookup?.(artist) ?? Promise.resolve(null),
    lookupArtistInfo: (mbid) => artistInfoRef.lookup?.(mbid) ?? Promise.resolve(null),
    lookupGenreForRelease: (query) => genreRef.lookup?.(query) ?? Promise.resolve(null),
    audioFeaturesClient,
  });

  // Provider registry holds the always-on local library provider. The slskd
  // (network/browse/download) provider is registered/unregistered by the slskd
  // *plugin* on enable/disable — so the search network lane, downloads enqueue,
  // and user-browse gate on the plugin with no route changes.
  const registry = new ProviderRegistry();
  registry.register(new LibrarySearchProvider(db));

  // Plugin kernel — kind-agnostic enable/disable/consent/config + capability
  // resolution (default-off compliance posture: zero acquisition capability
  // until a plugin is enabled).
  const plugins = new PluginRegistry({
    db,
    dataDir: expandedDataDir,
    // Plugins report job progress through the host context; route it to the
    // acquire_jobs row (best-effort; rows without progress simply no-op).
    emitProgress: (jobId, progress) => {
      try {
        db.run(`UPDATE acquire_jobs SET progress = ? WHERE id = ?`, [
          JSON.stringify(progress),
          jobId,
        ]);
      } catch {
        // Non-fatal — progress is best-effort.
      }
    },
    emitLabel: (jobId, label) => {
      try {
        db.run(`UPDATE acquire_jobs SET label = ? WHERE id = ?`, [label, jobId]);
      } catch {
        // Non-fatal — label is best-effort.
      }
    },
    // Upsert one track's status into the job's tracks_json by title match —
    // fires once per track (many times per job), unlike the single-shot label.
    // Also upserts the acquire_job_tracks row (keyed job_id+title, position =
    // first-appearance order) that the post-ingest playlist step resolves
    // against — for EVERY event, path or not; title-only sources (spotdl)
    // rely on the title-fallback resolution of these rows.
    emitTrack: (jobId, track) => {
      try {
        const row = db
          .query<{ tracks_json: string | null }, [string]>(
            `SELECT tracks_json FROM acquire_jobs WHERE id = ?`,
          )
          .get(jobId);
        if (!row) return;
        let tracks: { title: string; status: TrackStatus; path?: string }[] = [];
        if (row.tracks_json) {
          try {
            tracks = JSON.parse(row.tracks_json);
          } catch {
            tracks = [];
          }
        }
        db.run(`UPDATE acquire_jobs SET tracks_json = ? WHERE id = ?`, [
          JSON.stringify(upsertTrackStatus(tracks, track)),
          jobId,
        ]);
        recordAcquireJobTrack(db, jobId, track);
      } catch {
        // Non-fatal — track status is best-effort.
      }
    },
  });
  registerBuiltinPlugins(plugins, {
    config,
    dataDir: expandedDataDir,
    acoustidApiKey,
  });
  // Remote addons registered by URL (acquisition addon protocol) — re-register
  // from their persisted manifest snapshots after the builtins so id
  // collisions resolve in the builtins' favor.
  // Auto-disable an addon that repeatedly violates the protocol contract (§4).
  // Transient failures (timeout/5xx) never count; only the addon's own fault does.
  const addonBreakerLog = createLogger('addon-breaker');
  const addonBreaker = new AddonCircuitBreaker({
    onTrip: (id, reason) => {
      addonBreakerLog.warn({ addon: id, reason }, 'auto-disabling addon after contract violations');
      void plugins.disable(id).catch(() => {});
    },
  });
  loadRegisteredAddons(plugins, db, { providerRegistry: registry, breaker: addonBreaker });
  // First-party bundled addons (archive.org) — registered through the same lane
  // as external addons, in-process, non-removable, disabled until the admin
  // enables the consent-gated card. Needs a staging dir to download into.
  if (stagingDir) {
    registerBundledAddons(plugins, {
      stagingDir,
      providerRegistry: registry,
      breaker: addonBreaker,
    });
  }
  // Background promoter for one-click catalog installs (issue #517 PR2): a
  // `pending` registration flips to `active` once its container answers its
  // manifest. GET /catalog promotes interactively too; this is the safety net
  // for an admin who installed and walked away. A no-op when nothing is pending.
  const addonPromoteTimer = setInterval(() => {
    void promotePendingAddons(plugins, db, {
      providerRegistry: registry,
      breaker: addonBreaker,
    }).catch(() => {});
  }, 60_000);
  addonPromoteTimer.unref();

  // Library deletions must stop advertising removed files to the Soulseek
  // network — since phase 3 that crosses the protocol as the addon's
  // library-changed notify (the addon debounces its own shares.rescan).
  const notifyAddonLibraryChanged = async (): Promise<void> => {
    const addon = activeRemoteAcquisitionAddon(plugins);
    if (addon) await addon.client.notifyLibraryChanged();
  };
  // The host half of the addon protocol job loop: mirrors every enabled remote
  // addon's jobs into the unified feed tables and ingests finished files over
  // HTTP through the same organize→scan pipeline slskd completions use. Ticks
  // are no-ops while no remote addon is enabled.
  // A partial album asks another peer for the rest by itself (#1879).
  // One gate in front of the acquisition source for every queue that searches
  // it: picker > Get > auto-complete (#1945).
  const huntScheduler = new HuntScheduler();
  const autoComplete = new AutoCompleteService({
    huntScheduler,
    db,
    getPlugin: (addonId) => plugins.get(addonId),
    enabled: () => config.downloads.autoCompletePartial && (acquisitionOnRef.enabled?.() ?? true),
    stallMs: () => config.downloads.autoCompleteStallMinutes * 60_000,
  });
  const addonJobPoller = new AddonJobPoller({
    db,
    registry: plugins,
    incomingDir: join(expandedDataDir, 'addon-incoming'),
    organizer: sharedOrganizer,
    scan: scanIncremental,
    isEnabled: () => acquisitionOnRef.enabled?.() ?? true,
    onJobClosed: (coreJobId) => autoComplete.onJobClosed(coreJobId),
  });
  addonJobPoller.start();
  autoComplete.resumePending();
  autoComplete.start();
  // why: registerBuiltinPlugins already builds a MusicBrainzClient for Discogs
  // artist-info resolution, but keeps it private to that function — a second
  // instance here (sharing the same on-disk cache file) is cheaper than
  // exporting/threading the first one through, and the two never race since
  // the cache is read-through JSON keyed by query, not an exclusive lock.
  const mbClient = new MusicBrainzClient(
    join(expandedDataDir, 'musicbrainz-cache.json'),
    MB_USER_AGENT,
    // Test seam for the e2e fixture, as NICOTIND_LRCLIB_URL.
    { baseUrl: process.env.NICOTIND_MUSICBRAINZ_URL || undefined },
  );
  // Populate the artist-info ref now that the plugin registry (and Discogs) exist.
  artistInfoRef.lookup = (mbid) => {
    const [provider] = plugins.getEnabledWithCapability('artist-info');
    return provider?.artistInfo?.fetchArtistInfo({ mbid }) ?? Promise.resolve(null);
  };
  // Populate the genre ref (#194): the first enabled genre-capable metadata
  // plugin (Discogs) resolves release genres for the genre-discogs task.
  genreRef.lookup = (query) => {
    const [provider] = plugins.getEnabledWithCapability('genre');
    return provider?.genre?.fetchGenres(query) ?? Promise.resolve(null);
  };
  // Populate the plugin-backed artist-image ref (issue #422): enablement is
  // re-checked inside on every call, so a live plugin toggle takes effect
  // without a restart.
  artistImagePluginRef.lookup = makePluginArtistImageLookup({
    db,
    lidarr: backgroundLidarr,
    plugins,
  });
  artistImagePluginRef.interactive = makePluginArtistImageLookup({ db, lidarr, plugins });
  // (The pre-plugin acquisition migration was retired with the last in-process
  // acquisition plugin — spotdl/yt-dlp are external addons now, so there is
  // nothing left to seed enabled on an upgrade.)
  // Default-on metadata plugins: seed enabled idempotently (no-op once a row
  // exists), then initEnabled() activates them on this same boot.
  plugins.seedEnabled('lrclib', 'system');
  void plugins.initEnabled();

  // Reusable gate for acquisition-only features (hunt, watchlist).
  const requireAcquisition = requireAcquisitionMiddleware(plugins);
  // Deployment-wide acquisition kill-switch (#235): when off, every acquisition
  // route group hard-404s. Zero-cost pass-through when on.
  // TODO(#235): env-only for now (the confidently-safe subset). Left open on the
  // issue: an admin *runtime* toggle (persisted, no restart) — the background
  // services here are constructed at boot and can't be cleanly torn down live;
  // hiding the Extensions → Acquisition section for admins; and dropping the
  // slskd/Lidarr services from the shipped compose file for the off profile.
  // Runtime kill-switch (issue #235). `NICOTIND_ACQUISITION=off` stays a hard
  // floor an admin cannot lift; within that, the toggle is live.
  // Public-signup kill-switch (issue #824). `readRegistrationEnv()` is what makes
  // the UI control possible: `config.registrationEnabled` has already collapsed
  // env/file/default into one boolean, so only the raw var says whether an
  // operator *pinned* the value or left the decision to the admin.
  const registrationToggle = new RegistrationToggle(
    db,
    readRegistrationEnv(),
    config.registrationEnabled,
  );
  const registrationOn = () => registrationToggle.enabled();

  const acquisitionToggle = new AcquisitionToggle(db, config.acquisitionEnabled);
  const acquisitionOn = () => acquisitionToggle.enabled();
  acquisitionOnRef.enabled = acquisitionOn;
  const requireAcquisitionEnabled = requireAcquisitionEnabledMiddleware(acquisitionOn);

  // Built before any route that needs them: link bases (Funnel) and mail are
  // shared by invites, resets, account email and recovery.
  const remoteAccess = new RemoteAccess(db);
  // Mail (docs/email-invitations.md): one MailService for the process, so every
  // sender (invites, resets, verification, notices) shares the daily cap and the
  // send log. The operator's public URL is the first base of every link minted.
  const mailSettings = new MailSettingsStore(db);
  const mail = new MailService({ db, settings: mailSettings });
  const publicUrl = () => mailSettings.publicUrl();
  // What people see this server called in emails and on the invite page —
  // never the container id `os.hostname()` returns in Docker.
  const serverName = () =>
    resolveServerName({
      explicit: process.env.NICOTIND_SERVER_NAME,
      publicUrl: publicUrl(),
      host: hostname(),
    });
  // "Forgot password?": default off, and only ever on while mail is.
  const recovery = new RecoverySetting(db, () => mail.status().enabled);

  // Public routes. Self-service recovery (docs/email-invitations.md, increment
  // 5: recovery-status, forgot, verify-email) shares the /api/auth group — one
  // mount per prefix, so check:route-auth audits it as the group it is.
  app.route(
    '/api/auth',
    withRecovery(
      authRoutes(config.jwt.secret, config.jwt.expiresIn, registrationOn, acquisitionOn),
      recoveryPublicRoutes({ db, mail, recovery, remoteAccess, publicUrl, serverName }),
    ),
  );
  app.route(
    '/api/setup',
    setupRoutes({
      config,
      serviceManager,
      saveLidarrConnectionFn: saveLidarrConnectionFn ?? (() => {}),
    }),
  );

  applyIdleBudgets(app);

  // Protected routes
  const auth = authMiddleware(config.jwt.secret);
  app.use('/api/search/*', auth);
  app.use('/api/downloads/*', auth);
  app.use('/api/uploads/*', auth);
  app.use('/api/library/*', auth);
  app.use('/api/review/*', auth);
  app.use('/api/stream/*', auth);
  app.use('/api/cover/*', auth);
  // Waveform artifact (issue #643) — mounted by streamingRoutes at the bare
  // /api prefix like stream/cover, so it needs its own decision line here.
  app.use('/api/peaks/*', auth);
  app.use('/api/system/*', auth);
  app.use('/api/settings/*', auth);
  app.use('/api/admin/*', auth);
  // Browser-upload import lane. Authenticated like any other group; the role
  // check is per-route (`requireAcquirer`), and it is deliberately NOT behind
  // the acquisition kill-switch — see the mount site.
  app.use('/api/import/*', auth);
  app.use('/api/presence/*', auth);
  app.use('/api/history/*', auth);
  app.use('/api/recommendations/*', auth);
  app.use('/api/discover/*', auth);
  app.use('/api/privacy/*', auth);
  app.use('/api/me/*', auth);
  // Radio + catalog were mounted without auth (issue #461). Radio returns real
  // library rows; catalog drives outbound Lidarr/MusicBrainz lookups and its
  // /discography endpoint provisions an artist into Lidarr — all reachable
  // unauthenticated. Every caller of both is inside the authenticated app
  // shell, so gating them is a no-op for real clients. `check:route-auth` now
  // fails the build if a new group is mounted without a decision.
  app.use('/api/radio/*', auth);
  app.use('/api/catalog/*', auth);
  app.use('/api/users/*', auth);
  app.use('/api/ws/*', auth);
  app.use('/api/playback/*', auth);
  app.use('/api/discography/*', auth);
  app.use('/api/watchlist/*', auth);
  // Hunt + watchlist are acquisition features — gated on an enabled download
  // plugin (applied after auth so an unauthenticated caller still gets 401).
  app.use('/api/discography/*', requireAcquisition);
  app.use('/api/watchlist/*', requireAcquisition);
  app.use('/api/playlists/*', auth);
  app.use('/api/acquire/*', auth);
  app.use('/api/plugins/*', auth);
  app.use('/api/archive/*', auth);
  app.use('/api/spotify/*', auth);
  app.use('/api/sources/*', auth);
  // Agent-token management (issue #232) is done by a logged-in curator, so it
  // runs behind the normal JWT auth. `/api/mcp` is deliberately NOT here — it
  // authenticates with the agent token itself, not a JWT.
  app.use('/api/agent-tokens/*', auth);
  // OpenSubsonic API keys: self-service, any signed-in user (docs/opensubsonic.md).
  app.use('/api/subsonic-keys/*', auth);
  // Deployment kill-switch (#235): the whole acquisition surface hard-404s when
  // the install disabled acquisition. Mounted after auth so 401 still precedes
  // 404. `/api/search` is deliberately NOT here — it must keep returning library
  // results (it self-suppresses only its network fan-out, see searchRoutes).
  app.use('/api/discography/*', requireAcquisitionEnabled);
  app.use('/api/watchlist/*', requireAcquisitionEnabled);
  app.use('/api/acquire/*', requireAcquisitionEnabled);
  app.use('/api/archive/*', requireAcquisitionEnabled);
  app.use('/api/spotify/*', requireAcquisitionEnabled);
  app.use('/api/sources/*', requireAcquisitionEnabled);
  app.use('/api/downloads/*', requireAcquisitionEnabled);
  app.use('/api/discover/*', requireAcquisitionEnabled);

  app.get(
    '/api/ws/playback',
    upgradeWebSocket((c) => {
      const user = (c as unknown as { get(key: 'user'): AuthEnv['Variables']['user'] }).get('user');
      return createWebSocketHandlers(user.sub);
    }),
  );

  // The env kill-switch is read live (not captured) so an operator flipping it
  // takes effect without a restart, matching the acquisition toggle.
  const historyEnabled = () => config.historyEnabled;

  app.route('/api/search', searchRoutes(registry, acquisitionOn));
  // Operator-triggered whole-library passes (issue #622). One runner, one busy
  // guard: metadata-optimize, the Opus standardization and the full rescan all
  // contend for the same DB and disk, so they must not overlap.
  // Any run still marked `running` at boot outlived its process — nothing
  // survives a restart mid-pass — so it is swept before anything can read a
  // stale "running" as live. This is the half that makes writing a row at
  // START sound; neither half works alone.
  reconcileTranscodeRunsOnBoot(db);

  const maintenance = new MaintenanceService({
    db,
    lidarr,
    musicDir: expandedMusicDir,
    dataDir: expandedDataDir,
    // Defaults to dataDir. Set it when dataDir cannot hold every original —
    // which on a box whose dataDir sits on the root filesystem it cannot.
    quarantineDir: process.env.NICOTIND_QUARANTINE_DIR || undefined,
    // Off unless explicitly enabled: see the field's doc on MaintenanceDeps.
    opusHeaderGain: /^(1|true|yes|on)$/i.test(process.env.NICOTIND_OPUS_HEADER_GAIN ?? ''),
    coverCacheDir: `${expandedDataDir}/cover-cache`,
    transcodeLossless: () =>
      getDownloadsSettings(db, config.downloads.transcodeLossless).transcodeLossless,
    runSync: runSyncAndCurate,
  });
  app.route(
    '/api/admin',
    adminRoutes({
      serverName,
      acquisition: acquisitionToggle,
      registration: registrationToggle,
      historyEnabled,
      musicDir: expandedMusicDir,
      dataDir: expandedDataDir,
      quarantineDir: process.env.NICOTIND_QUARANTINE_DIR || undefined,
      db,
      processing: processingRef.current,
      maintenance,
      version,
      mail,
    }),
  );
  // MCP agent (issue #232): agent-token-authenticated (not JWT), refiner-capped.
  app.route('/api/agent-tokens', agentTokensRoutes({ musicDir: expandedMusicDir }));
  app.route('/api/subsonic-keys', subsonicKeysRoutes(getDatabase));
  // OpenSubsonic (docs/opensubsonic.md): outside /api because every Subsonic
  // client hard-codes /rest. It authenticates each call with an API key itself,
  // then runs it against this same app as the key's owner.
  const librarySearch = new LibrarySearchProvider(db);
  app.route(
    '/rest',
    openSubsonicRoutes({
      getDb: getDatabase,
      serverVersion: version ?? 'dev',
      upstream: internalUpstream((req) => app.fetch(req), config.jwt.secret),
      searchLibrary: async (q) => (await librarySearch.search(q)).results,
    }),
  );
  app.route(
    '/api/mcp',
    mcpRoutes(
      config.musicDir,
      notifyAddonLibraryChanged,
      expandedDataDir,
      { runSync: runSyncAndCurate, rebucket },
      {
        lidarr,
        mb: mbClient,
        plugins,
        coverCacheDir: `${expandedDataDir}/cover-cache`,
        scanIncremental,
      },
      { curator },
      {
        getAddon: () => activeRemoteAcquisitionAddon(plugins),
        isAcquisitionEnabled: acquisitionOn,
        minMatchPct: config.watchlist.minMatchPct,
        lidarr,
        // Called per tool call, after `trackGet` exists further down.
        requestTrackGet: (req) => trackGet.request(req),
      },
    ),
  );
  app.route('/api/presence', presenceRoutes());
  app.route('/api/history', historyRoutes(historyEnabled));
  app.route('/api/privacy', privacyRoutes(historyEnabled));
  app.route('/api/me', userPreferencesRoutes());
  // Own prefix: a second mount at /api/me would be one group to the route-auth audit.
  app.route(
    '/api/me/account',
    accountRoutes({
      serverName,
      db,
      jwtSecret: config.jwt.secret,
      jwtExpiresIn: config.jwt.expiresIn,
      mail,
      remoteAccess,
      publicUrl,
    }),
  );
  app.route('/api/recommendations', recommendationRoutes());
  // Discover (docs/discover.md): its own ListenBrainz clients, one per host so
  // neither limiter starves the other, and the shared MusicBrainz client. All
  // three are called only from the one lookup worker.
  const discoverLabs = new ListenBrainzClient({
    labsUrl: process.env.NICOTIND_LISTENBRAINZ_LABS_URL || undefined,
  });
  const discoverCounts = new ListenBrainzClient({
    baseUrl: process.env.NICOTIND_LISTENBRAINZ_URL || undefined,
  });
  const discoverLookups = new DiscoverLookupService({
    db,
    plan: discoverPlanner(db, historyEnabled),
    lookups: {
      similarArtists: (mbid) => discoverLabs.getSimilarArtists(mbid),
      releaseGroups: (mbid, type, offset) => mbClient.searchArtistReleaseGroups(mbid, type, offset),
      listenCounts: (ids) => discoverCounts.getReleaseGroupListenCounts(ids),
    },
  });
  app.route(
    '/api/discover',
    discoverRoutes({
      db,
      lookups: discoverLookups,
      historyEnabled,
      capabilities: () => ({ catalog: lidarr != null, source: plugins.hasAnyAcquisitionEnabled() }),
    }),
  );
  app.route('/api/playback', playbackRoutes());
  // The track Get (#1885): same reservation as the album Get, the source's
  // `tracks` intent. Served under /api/downloads, behind its auth and acquirer gate.
  // Assigned once Lidarr is wired below; until then (or without Lidarr) only track Gets queue.
  let albumGetForQueue: AlbumGetService | null = null;
  const trackGet = new TrackGetService({
    huntScheduler,
    db,
    getAddon: () => activeRemoteAcquisitionAddon(plugins),
  });
  trackGet.resumePending();
  // Partial-track discard (#810) deletes files, so it carries the same
  // debounced share-rescan the review inbox's discard uses.
  app.route(
    '/api/downloads',
    downloadRoutes(
      registry,
      plugins,
      {
        musicDir: config.musicDir,
        shareRescan: new ShareRescanScheduler(notifyAddonLibraryChanged),
      },
      {
        lidarr: lidarr ?? null,
        getAddon: () => activeRemoteAcquisitionAddon(plugins),
        minMatchPct: config.watchlist.minMatchPct,
      },
      trackGet,
      (jobId) => albumGetForQueue?.queueStatus(jobId) ?? trackGet.queueStatus(jobId),
    ),
  );
  // Mounted before the library routes so `/events` is not shadowed by a
  // parameterised library path. Curator triage rides the same rule.
  app.route('/api/library/events', libraryEventRoutes());
  app.route(
    '/api/library/curation',
    curationRoutes({
      applyDeps: {
        // The REAL mutation services, not a triage-local copy of the write:
        // an applied case runs exactly the path the HTTP route and the MCP
        // tool run (docs/curator-triage.md §4).
        mutateSongMetadata,
        mutateArtistIdentity,
        mutateSongGenre,
        deleteSong: deleteOne,
        songMetadataDeps: { musicDir: config.musicDir, scanIncremental },
        songGenreDeps: { musicDir: config.musicDir },
        artistIdentityDeps: { dataDir: expandedDataDir },
        rebucket,
        deletionDeps: {
          musicDir: config.musicDir,
          shareRescan: new ShareRescanScheduler(notifyAddonLibraryChanged),
        },
      },
      describeTarget: (kind, id) => describeTarget(db, kind, id),
    }),
  );
  app.route(
    '/api/library',
    libraryRoutes(config.musicDir, {
      curator,
      runSync: runSyncAndCurate,
      rebucket,
      lidarr,
      coverCacheDir: `${expandedDataDir}/cover-cache`,
      dataDir: expandedDataDir,
      maintenance,
      pluginRegistry: plugins,
      notifyLibraryChanged: notifyAddonLibraryChanged,
      audioFeaturesClient,
      mbClient,
      scanIncremental,
      acquisition: {
        getAddon: () => activeRemoteAcquisitionAddon(plugins),
        isAcquisitionEnabled: acquisitionOn,
        minMatchPct: config.watchlist.minMatchPct,
      },
      requestTrackGet: (req) => trackGet.request(req),
      // Same provider chain the windowed artist-image task uses, so the
      // on-demand fill isn't a Lidarr-only shortcut (issue #250).
      lookupArtistImageSpotify: (name) =>
        spotifyArtistImageRef.lookup?.(name) ?? Promise.resolve(null),
      lookupArtistImageDiscogs: (artist) =>
        artistImagePluginRef.interactive?.(artist) ?? Promise.resolve(null),
    }),
  );
  app.route(
    '/api',
    streamingRoutes(expandedMusicDir, db, expandedDataDir, config.lidarr?.url ?? null),
  );
  app.route(
    '/api/system',
    systemRoutes(serviceManager, config, {
      triggerScan: runSyncAndCurate,
      maintenance,
      version,
      musicDir: expandedMusicDir,
    }),
  );
  app.route('/api/settings', settingsRoutes(config));
  app.route('/api/share', shareRoutes(config.jwt.secret, auth));
  // Radio evaluation polls (docs/radio-eval-polls.md): the public half — the
  // poll token is the credential, media via short-lived read-only share JWTs.
  // The admin half mounts under /api/admin/* below.
  app.route('/api/radio-polls', radioPollPublicRoutes(config.jwt.secret));
  app.route('/api/admin/radio-polls', radioPollAdminRoutes({ version }));
  // Device pairing (QR link): claim is public (the pairing token is the
  // credential), so /api/devices is deliberately NOT in the blanket-auth list —
  // pair/list/revoke apply auth per-route.
  app.route(
    '/api/devices',
    devicesRoutes({
      jwtSecret: config.jwt.secret,
      jwtExpiresIn: config.jwt.expiresIn,
      auth,
      remoteAccess,
    }),
  );
  app.route('/api/admin/remote-access', remoteAccessRoutes(remoteAccess));
  // Invitations (docs/email-invitations.md): the admin half rides the
  // /api/admin/* blanket auth; the public half takes the invite token as its
  // credential, the same trust model as the pairing claim.
  app.route('/api/admin/mail', mailAdminRoutes({ db, mail, remoteAccess, recovery, serverName }));
  app.route(
    '/api/admin/invites',
    inviteAdminRoutes({ db, remoteAccess, publicUrl, mail, serverName }),
  );
  app.route(
    '/api/invites',
    invitePublicRoutes({
      db,
      jwtSecret: config.jwt.secret,
      jwtExpiresIn: config.jwt.expiresIn,
      serverName,
    }),
  );
  // Password reset links: same split — an admin issues, the token spends.
  app.route(
    '/api/admin/password-resets',
    passwordResetAdminRoutes({ db, remoteAccess, publicUrl, mail, serverName }),
  );
  // *Assign email…*: the admin names an address, a link to it proves it.
  app.route(
    '/api/admin/user-emails',
    adminUserEmailRoutes({ db, remoteAccess, publicUrl, mail, serverName }),
  );
  app.route(
    '/api/password-reset',
    passwordResetPublicRoutes({
      db,
      jwtSecret: config.jwt.secret,
      jwtExpiresIn: config.jwt.expiresIn,
      mail,
      serverName,
    }),
  );
  // ServiceReview: one read-only snapshot aggregating the running service's
  // telemetry (hardware metrics, slskd state, library scan, update check,
  // backups, processing summary, jobs, audit tail, …). Admin-only; the
  // /api/admin/* blanket auth + the route's own admin check both apply.
  app.route(
    '/api/admin/review',
    reviewRoutes({
      version,
      dataDir: expandedDataDir,
      processing: processingRef.current,
      maintenance,
      analysisClient: audioFeaturesClient,
    }),
  );
  app.route('/api/users', usersRoutes(registry));
  app.route('/api/playlists', playlistRoutes());
  app.route('/api/radio', radioRoutes());
  app.route('/api/plugins', pluginRoutes(plugins, db, registry, addonBreaker));
  // Metadata search sources, constructed once and shared between the legacy
  // per-source lanes and the source-agnostic blended aggregator.
  const archiveSearch = new ArchiveSearchService();
  const spotifySearch = new SpotifySearchService(() => {
    // Read the admin's current credentials live so a config edit takes effect
    // without a restart.
    const cfg = plugins.getConfig('spotify');
    return {
      clientId: (cfg.clientId as string) || config.acquire.spotify.clientId,
      clientSecret: (cfg.clientSecret as string) || config.acquire.spotify.clientSecret,
    };
  });
  // Now that the Spotify search service exists, let the artist-image enrichment
  // task reach it — gated on the plugin being enabled (see
  // `gatedSpotifyArtistImageLookup`), since this background task has no route
  // to gate it the way /api/spotify/search does.
  spotifyArtistImageRef.lookup = gatedSpotifyArtistImageLookup(spotifySearch, () =>
    plugins.isEnabled('spotify'),
  );
  // archive.org metadata search lane — always mounted (no Lidarr/slskd dep); the
  // route itself 503s unless the `archive` plugin is enabled.
  app.route('/api/archive', archiveRoutes({ search: archiveSearch, plugins }));
  // Spotify metadata fallback lane — downloads route to spotDL via /api/acquire.
  app.route('/api/spotify', spotifyRoutes({ search: spotifySearch, plugins }));
  // Source-agnostic blended search: every enabled metadata source mapped to the
  // unified AcquisitionCandidate shape. Adding a source = one adapter line + a
  // pure mapper (see docs/source-agnostic-acquisition.md). Soulseek stays on
  // /api/search (its polled live-progress search is blended client-side).
  const candidateAggregator = new CandidateSearchAggregator(
    [
      {
        id: 'archive',
        search: async (q) => (await archiveSearch.search(q)).map(archiveToCandidate),
      },
      {
        id: 'spotify',
        search: async (q) => (await spotifySearch.search(q)).map(spotifyToCandidate),
      },
    ],
    sourceEnabled(plugins),
  );
  app.route('/api/sources', sourcesRoutes({ aggregator: candidateAggregator }));
  // Source-agnostic album hunt across the metadata sources (Soulseek keeps its
  // specialized two-phase live search; these are the request/response sources).
  const sourceHunt = new AlbumHuntOrchestrator(
    [new ArchiveAlbumHunter(archiveSearch), new SpotifyAlbumHunter(spotifySearch)],
    sourceEnabled(plugins),
  );

  // Ingest-time enrichment of loose singles/EPs (release type + artwork). Only
  // wired when Lidarr is configured; absent → acquisition degrades to heuristic.
  let enrichSingles: ((relPaths: string[]) => Promise<void>) | undefined;

  // No Lidarr: the catalog answers with a typed reason, not a 404 (#1729).
  // One mount either way, so check:route-auth sees a single /api/catalog.
  let catalogApp: ReturnType<typeof catalogNotConfiguredRoutes> = catalogNotConfiguredRoutes();

  if (lidarr) {
    const discographySvc = new DiscographyService(lidarr, db);
    const rootPolicy = lidarrRootPolicyFor(config, {
      dataDir: expandedDataDir,
      musicDir: expandedMusicDir,
    });
    const catalogSvc = new CatalogService(lidarr, rootPolicy);
    const artistProvisioning = new ArtistProvisioningService({ lidarr, db, rootPolicy });
    const enrichmentSvc = new SingleEnrichmentService({
      db,
      catalog: catalogSvc,
      coverCacheDir: `${expandedDataDir}/cover-cache`,
    });
    enrichSingles = async (relPaths) => {
      await enrichmentSvc.enrich(relPaths);
      // Reclassify so the freshly-written release-meta takes effect immediately
      // (the incremental scan already ran with the heuristic). Scoped to the
      // albums owning these paths — this lane has no scanner call to take ids
      // from, and it runs straight after scanIncremental, so an unscoped sweep
      // here made the URL-acquire path pay for the whole library twice per job.
      curator.reclassify(albumIdsForPaths(db, relPaths), 'enrich-singles');
    };
    const albumGet = new AlbumGetService({
      huntScheduler,
      db,
      lidarr,
      getAddon: () => activeRemoteAcquisitionAddon(plugins),
      coverCacheDir: join(expandedDataDir, 'cover-cache'),
    });
    // A restart between a click and its hunt must not drop the album.
    albumGet.resumePending();
    albumGetForQueue = albumGet;
    app.route(
      '/api/discography',
      discographyRoutes({
        albumGet,
        huntScheduler,
        getAddon: () => activeRemoteAcquisitionAddon(plugins),
        discography: discographySvc,
        provisioning: artistProvisioning,
        sourceHunt,
        lidarr,
        db,
        dataDir: expandedDataDir,
      }),
    );
    catalogApp = catalogRoutes({ catalog: catalogSvc, provisioning: artistProvisioning, db });

    // Watchlist auto-hunt poller — reuses the same hunter + catalog as the
    // interactive flow, so an auto-acquired album is indistinguishable from a
    // manually hunted one (same job record, same fallback recovery).
    const watchlistSvc = new WatchlistService({
      db,
      catalog: catalogSvc,
      lidarr: lidarr.background(),
      getAddon: () => activeRemoteAcquisitionAddon(plugins),
      intervalMs: config.watchlist.intervalMs,
      minMatchPct: config.watchlist.minMatchPct,
      enabled: config.watchlist.enabled,
      // Also honor the deployment kill-switch (#235) so a disabled install never
      // auto-acquires even if a plugin claims the download capability.
      isAcquisitionEnabled: () => acquisitionOn() && plugins.hasCapability('download'),
    });
    app.route('/api/watchlist', watchlistRoutes(watchlistSvc));
    // Start whenever the ENVIRONMENT permits, not the runtime toggle: the poller
    // re-checks `isAcquisitionEnabled()` every tick and no-ops while it's off, so
    // starting it is what makes a runtime *enable* take effect without a restart
    // (issue #235). An env-disabled install still never starts it.
    if (config.acquisitionEnabled) watchlistSvc.start();

    // Native auto-acquisition loop (opt-in): sweeps Lidarr's wanted/missing list
    // and auto-acquires each album through the same shared core as the watchlist
    // poller. Off by default — it initiates downloads unattended.
    if (config.acquisitionEnabled && config.downloads.autoAcquireEnabled) {
      const autoAcquireSvc = new AutoAcquireService({
        db,
        getAddon: () => activeRemoteAcquisitionAddon(plugins),
        lidarr: lidarr.background(),
        intervalMs: config.downloads.autoAcquireIntervalMs,
        maxPerSweep: config.downloads.autoAcquireMaxPerSweep,
        minMatchPct: config.watchlist.minMatchPct,
        isAcquisitionEnabled: () => acquisitionOn() && plugins.hasCapability('download'),
      });
      autoAcquireSvc.start();
    }
  }
  app.route('/api/catalog', catalogApp);

  // URL-based acquisition (yt-dlp / spotdl). The watcher routes each URL to an
  // enabled resolve-capable plugin via the registry; submit 503s when none is
  // enabled/available, so no config guard is needed here.
  const acquireWatcher = new AcquireWatcher({
    db,
    dataDir: expandedDataDir,
    registry: plugins,
    organizeBatch: (files) => sharedOrganizer.organizeBatch(files),
    scanIncremental,
    enrichSingles,
  });
  const acquirePrefetch = new AcquireMetadataPrefetch(db, spotifySearch);
  app.route('/api/acquire', acquireRoutes(acquireWatcher, plugins, db, acquirePrefetch));

  // Admin folder import (docs/import.md): the fourth caller of the shared
  // organize → scan seam. Mounted under /api/admin so the blanket auth applies;
  // deliberately NOT behind requireAcquisitionEnabled — importing files the
  // admin already owns must work on a streaming-only install.
  const libraryImport = new LibraryImportService({
    db,
    dataDir: expandedDataDir,
    musicDir: expandedMusicDir,
    organizeBatch: (files) => sharedOrganizer.organizeBatch(files),
    scanIncremental,
  });
  app.route('/api/admin/import', importRoutes({ db, service: libraryImport }));

  // The browser-upload lane (docs/import.md). Mounted at `/api/import`, NOT under
  // `/api/admin` and deliberately NOT behind `requireAcquisitionEnabledMiddleware`:
  // a streaming-only install has no acquisition stack and is the deployment most
  // likely to need to fill its library from a folder. Per-route `requireAcquirer`
  // is the auth decision (check:route-auth).
  const importUploads = new ImportUploadService({
    db,
    dataDir: expandedDataDir,
    musicDir: expandedMusicDir,
  });
  importUploads.sweepStale();
  app.route(
    '/api/import',
    importUploadRoutes({ db, uploads: importUploads, imports: libraryImport }),
  );

  // Serve web UI static files. Missing build → say so instead of a bare 404 (#1732).
  if (webDistPath && !webUiBuilt(webDistPath)) {
    mountWebUiMissing(app, webDistPath, createLogger('web-ui'));
  } else if (webDistPath) {
    // Cache directives first: `serveStatic` sets only Content-Type, and a
    // response with no freshness information is heuristically cacheable — which
    // is how a browser pins a stale `index.html`/`ngsw.json` and an installed
    // PWA stops seeing updates (#1126). See services/static-cache.ts.
    app.use('*', async (c, next) => {
      const value = cacheControlForStatic(c.req.path);
      if (value) c.header('Cache-Control', value);
      await next();
    });
    app.use('*', serveStatic({ root: webDistPath }));
    // Server-side OG/Twitter meta for shared links so crawlers (Slack, iMessage,
    // WhatsApp, …) render a rich preview — they don't run the SPA's JS. Must come
    // before the index.html catch-all below.
    app.get('/share/:token', shareMetaHandler({ db, jwtSecret: config.jwt.secret, webDistPath }));
    app.get('*', async (c, next) => {
      const path = c.req.path;
      if (path === '/doc' || path === '/openapi.json' || path.startsWith('/api/')) {
        return next();
      }
      // A missing ASSET must 404, not receive the HTML shell with a 200 (#925).
      // A client holding a pre-deploy build requests a chunk that no longer
      // exists; answering with index.html makes the browser parse HTML as an ES
      // module and report a module-loading error that points nowhere near the
      // real cause. The 404 is what lets the client recognise a stale build and
      // reload — see `isStaleChunkError` on the web side.
      if (!shouldServeSpaIndex(path, c.req.header('accept'))) {
        return c.notFound();
      }
      return await serveStatic({ root: webDistPath, path: '/index.html' })(c, next);
    });
  }

  return { app, processingRef, maintenance, websocket, remoteAccess, libraryPickup, mail };
}

export { AutoAcquireService } from './services/auto-acquire.service.js';
export { Lidarr } from './lidarr/index.js';
export { lidarrRootPolicyFor, provisionLidarrRootAtBoot } from './services/lidarr-root.js';
export { ServiceManager, NativeProcessStrategy } from './service-manager/index.js';
export { initDatabase, getDatabase, optimizeDatabase } from './db.js';
export { maybeCheckForUpdate } from './services/update-check.js';
export { SERVER_IDLE_TIMEOUT_S } from './middleware/idle-budget.js';
export { findInsecureDefaults } from './services/insecure-defaults.js';
// initServerSentry is intentionally NOT re-exported from the barrel: it must be
// imported via the isolated `@nicotind/api/instrument` subpath so Sentry inits
// before Hono/http modules load. See src/instrument.ts.
export { MailService } from './services/mail/mailer.js';
export type { MailKind, MailSendResult } from './services/mail/mailer.js';
