// Types
export * from './types/acquire.js';
export * from './types/import.js';
export * from './types/addon.js';
export * from './types/downloader-output.js';
export * from './title-match.js';
export * from './audio-extensions.js';
export * from './upload-allowlist.js';
export * from './types/acquisition-candidate.js';
export * from './types/classify-acquire-url.js';
export * from './types/track-report.js';
export * from './types/curation-case.js';
export * from './types/acquire-as.js';
export * from './types/archive.js';
export * from './types/config.js';
export * from './types/spotify.js';
export * from './types/navidrome.js';
export * from './types/nicotind.js';
export * from './types/provider.js';
export * from './types/track-analysis.js';
export * from './types/artist-info.js';
export * from './types/processing.js';
export * from './types/metadata-fix.js';
export * from './types/lyrics.js';
export * from './types/waveform.js';
export * from './types/library-filter.js';
export * from './types/origin.js';
export * from './types/radio-poll.js';
export * from './types/radio-provenance.js';
export * from './types/radio-strategy.js';
export * from './types/user-preferences.js';
export * from './types/user-preferences-schema.js';
export * from './types/discover.js';
export * from './types/discover-schema.js';

// Synced-lyrics (LRC) parsing + the render-time offset — shared by the web
// karaoke surfaces and the API (health detector + MCP read tool).
export * from './lrc.js';

// Role ladder (capability helpers shared by API guards + web gating)
export * from './roles.js';

// slskd hunt query builders (shared by the API hunter + web hunt modal)
export * from './hunt-queries.js';

// Pairing / TV sign-in code alphabet (shared by the API minter + web scanner)
export * from './pairing-code.js';

// Remote playback client decisions (pure) — shared by the web service and the
// api-side multi-device simulation (#877).
export * from './remote-playback.js';

// Album identity (shared by the API's grouping/scanner, every Get lane's
// duplicate guard, and the web's Get control) — #1539
export * from './album-identity.js';

// MusicBrainz id shape (shared by the curator route + tag-sourced lookups)
export * from './mbid.js';

// Metadata-provider call counters (shared by the lidarr/musicbrainz seams + ServiceReview)
export * from './provider-health.js';

// Plugin SDK (capability contracts + manifest)
export * from './plugin/index.js';

// Utils
export * from './utils/logger.js';
export * from './utils/crypto.js';
export * from './utils/errors.js';
export * from './utils/folder-name.js';
export * from './utils/download-title.js';
export * from './utils/unknown-like.js';
export * from './utils/job-album-title.js';
export * from './utils/download-failure.js';
export * from './utils/expand-home.js';

// Version comparison (shared: server update-check + web APK self-update)
export * from './version.js';
export * from './addon-capability-risk.js';
export * from './addon-protocol-schema.js';

// Curated addon catalog (issue #517) — marketplace entries + compose snippet gen
export * from './addon-catalog.js';
