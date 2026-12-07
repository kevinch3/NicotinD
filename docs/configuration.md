# Configuration reference

Configuration is loaded from `config/default.yml` and overridden by environment
variables. `.env.example` in the repo root lists every option and is the source
of truth; this page summarizes the ones most installs touch.

| Variable                              | Default                 | Description                                                    |
| ------------------------------------- | ----------------------- | -------------------------------------------------------------- |
| `NICOTIND_PORT`                        | `8484`                  | API server port                                                |
| `LOG_FORMAT`                           | `pretty` locally; `json` in the Docker image | `json` prints one JSON object per log line (`docker logs \| jq`); `pretty` is pino-pretty. Unset, `NODE_ENV=production` also means `json` (#1626) |
| `NICOTIND_DATA_DIR`                    | `~/.nicotind`           | Data directory (SQLite DB, secrets, artist-overrides)          |
| `NICOTIND_OPUS_HEADER_GAIN`            | unset (off)             | Offer the loudness-normalization task; off until Opus header gain is confirmed on iOS 18.4+ |
| `NICOTIND_QUARANTINE_DIR`              | `<dataDir>/quarantine`  | Where transcode backups go. Set it when dataDir's filesystem cannot hold every original |
| `NICOTIND_MUSIC_DIR`                   | `~/Music`               | Shared music folder                                            |
| `NICOTIND_DOWNLOADS_DIR`               | `.downloads`            | Acquisition staging; top-level name under the music dir, or an absolute path |
| `NICOTIND_AUTO_COMPLETE_PARTIAL`      | `true`                  | A partial album download asks another peer for its missing tracks by itself ([download-pipeline.md](download-pipeline.md#a-partial-completes-itself-1879)) |
| `NICOTIND_AUTO_COMPLETE_STALL_MINUTES` | `10`                   | A running album download that has moved no bytes for this long asks another peer; `0` turns it off ([download-pipeline.md](download-pipeline.md#a-stalled-download-asks-another-peer-too-2048)) |
| `NICOTIND_MODE`                        | `embedded`              | `embedded` (best-effort manage Lidarr; slskd is its own addon) or `external` (connect to existing) |
| `NICOTIND_ACQUISITION`                 | `on`                    | Deployment-wide acquisition kill-switch (`off` = streaming-only install) |
| `NICOTIND_LRCLIB_URL` | `https://lrclib.net/api` | The LRCLIB API root the lyrics plugin asks. A test seam: e2e points it at a fixture ([e2e.md](e2e.md)); there is no reason to set it in a deployment |
| `NICOTIND_MUSICBRAINZ_URL` | `https://musicbrainz.org/ws/2` | The MusicBrainz API root of the shared server-side client Discover searches releases with. A test seam for e2e ([e2e.md](e2e.md)) |
| `NICOTIND_LISTENBRAINZ_URL` | `https://api.listenbrainz.org` | The ListenBrainz API root Discover asks for release listen counts. A test seam |
| `NICOTIND_LISTENBRAINZ_LABS_URL` | `https://labs.api.listenbrainz.org` | The ListenBrainz labs root Discover asks for similar artists. A test seam |
| `NICOTIND_LIDARR_URL` / `LIDARR_API_KEY` | embedded: `http://localhost:8686` + a generated key; external: *(none)* | Where Lidarr is. In `external` mode Lidarr is **off** unless one of these, a `lidarr:` block in the config file, or the setup wizard's Lidarr URL says where it is: no request goes to a guessed localhost, search says album results need Lidarr, and Lidarr-backed processing steps read "not configured" (#1729). The wizard's URL and key persist in `<dataDir>/secrets.json` |
| `NICOTIND_LIDARR_ROOT_FOLDER`          | `/config/nicotind-metadata` (external), `<dataDir>/lidarr-metadata` (embedded) | Lidarr's empty root folder, as its container sees it — never the music dir ([deployment.md](deployment.md#lidarr-is-a-metadata-source-issue-1580)) |
| `NICOTIND_LIBRARY_WATCH`               | `on`                    | Watch the music dir and add dropped-in files within seconds, no manual Sync ([library-scanner.md](library-scanner.md#music-dropped-into-the-folder-shows-up-on-its-own-issue-1740)) |
| `NICOTIND_LIBRARY_RESCAN_MINUTES`      | `0` (off)               | Also run a full library sync every N minutes: for network shares, where the watcher can't see another machine's writes |
| `NICOTIND_PLAYBACK_GRACE_MS`          | `15000`                 | How long a remote-playback session survives its output's socket dropping before it is released; the e2e server sets 2000 |
| `NICOTIND_REGISTRATION`                | *(unset)*               | Public self-signup. Unset = the Admin → User Management toggle owns it (starts closed); setting `off`/`on` pins it and makes that toggle read-only |
| `NICOTIND_MAIL_TRANSPORT`              | *(unset)*               | Email delivery: `off`, `smtp` or `outbox` (test-only: messages go to the `mail_outbox` table, read back at `GET /api/admin/mail/outbox`). Unset = Admin → Email delivery owns the config; **set = the whole mail config comes from the env** (`NICOTIND_SMTP_*`, defaults for the rest) and the card is read-only ([email-invitations.md](email-invitations.md)) |
| `NICOTIND_SMTP_HOST` / `NICOTIND_SMTP_PORT` | — / `587`          | SMTP server, read only while `NICOTIND_MAIL_TRANSPORT` is set. Port 587 = STARTTLS, 465 = implicit TLS |
| `NICOTIND_SMTP_SECURE`                 | `true` when the port is 465 | Implicit TLS from the first byte (`true`/`false`)       |
| `NICOTIND_SMTP_USER` / `NICOTIND_SMTP_PASSWORD` | —              | SMTP credentials while env-pinned. Configured in the UI instead, the password is stored write-only and left out of config exports unless secrets are opted in |
| `NICOTIND_SMTP_FROM`                   | —                       | The From address while env-pinned                              |
| `NICOTIND_PUBLIC_URL`                  | *(unset)*               | Where this server is reachable, e.g. `https://music.example.com`. The first base of every invite, reset and test-email link, ahead of the Funnel URL and the request origin; pins the card's *Public URL* field. Independent of mail |
| `NICOTIND_SERVER_NAME`                 | *(unset)*               | What emails and the invite page call this server. Unset: the host of the public URL, else the machine hostname unless it is a container id (Docker's `95fe07a0e91c`), else `NicotinD` (`resolveServerName`) |
| `NICOTIND_METADATA_FIX_ENABLED`        | `true`                  | Auto-repair missing MP3 tags after download                    |
| `NICOTIND_METADATA_FIX_MIN_SCORE`      | `85`                    | Minimum MusicBrainz match score (0-100) for auto-fill          |
| `NICOTIND_TRANSCODE_LOSSLESS_ENABLED`  | `true`                  | Transcode FLAC → Opus in place after download                  |
| `NICOTIND_TRANSCODE_LOSSLESS_BITRATE`  | `192`                   | Opus bitrate in kbps                                           |
| `NICOTIND_FFMPEG_SLOTS`                | core count (min 2)      | Process-wide cap on concurrent ffmpeg/ffprobe children; one slot is kept for streams and waveforms ([download-pipeline.md](download-pipeline.md)) |
| `SLSKD_ADDON_TOKEN` / `SLSKD_ADDON_SLSKD_*` | — | Addon-container envs (bearer token core registers with; slskd URL/creds) — see [acquisition-addon-protocol.md](acquisition-addon-protocol.md) |
| `NICOTIND_ANALYSIS_URL`                | —                       | Essentia analysis sidecar URL (BPM/key/mood inference)         |
| `NICOTIND_SENTRY_DSN`                  | — (off)                 | Server-side Sentry error reporting                             |
| `NICOTIND_UPDATE_CHECK`                | `on`                    | Daily GitHub-releases update check (`off` to disable)          |
| `NICOTIND_BACKUP*`                     | see [backup-restore.md](backup-restore.md) | Daily backup schedule + retention           |
| `NICOTIND_MIGRATION_BACKUP*`           | see [backup-restore.md](backup-restore.md) | Pre-migration snapshot (own switch + keep)  |

Related pages:

- [deployment.md](deployment.md) — Docker install, image tags, upgrade/rollback,
  the streaming-only profile, GPU passthrough for the analysis sidecar.
- [backup-restore.md](backup-restore.md) — backup schedule, `NICOTIND_BACKUP*`, `NICOTIND_MIGRATION_BACKUP*`
  envs, manual restore.
- [config-export.md](config-export.md) — portable JSON export/import of the
  human-decision config tables (host migration).
