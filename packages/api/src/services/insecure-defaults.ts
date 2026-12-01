/**
 * Boot-time warnings for unsafe deployment defaults (issues #612, #2098).
 *
 * The GHCR image is public and the licence is AGPL, so this deployment's
 * defaults are the ones strangers run. Two were dangerous: a `docker.sock`
 * mount that is host-root-equivalent, which left the default compose file in
 * #1015 and is warned about only when an override still mounts it; and addon
 * tokens that default to the literal `change-me`, which stay a warning. Making
 * the addons refuse the placeholder would break every install still running on
 * it at its next `:edge` pull, and `${VAR:?}` in compose fails even for addons
 * an operator does not run (#2098). So the message says what to do, and names
 * no release it will not keep.
 *
 * WHY THESE CHECKS AND NOT AN ENV SCAN: core never sees `SLSKD_ADDON_TOKEN` —
 * those are env vars on the addon containers, which live in their own repos.
 * What core holds is `addon_registrations.token`, which is the credential an
 * admin actually registered. That is also the better signal: an unused default
 * sitting in a compose file harms nobody, a registered one is live.
 */
import { existsSync } from 'node:fs';
import type { Database } from 'bun:sqlite';

export const DOCKER_SOCKET = '/var/run/docker.sock';

/** The compose placeholder. Anything registered with it is effectively unauthenticated. */
export const PLACEHOLDER_TOKEN = 'change-me';

export interface InsecureDefault {
  code: 'addon-token-default' | 'docker-socket-mounted';
  message: string;
}

export interface InsecureDefaultsDeps {
  /** Injected so the socket check is testable without one. */
  socketExists?: (path: string) => boolean;
}

/**
 * Unsafe deployment defaults in effect, in the order they matter.
 *
 * Read-only: it reports, it never mutates or refuses to boot — see the module
 * docstring for why the token stays a warning.
 */
export function findInsecureDefaults(
  db: Database,
  deps: InsecureDefaultsDeps = {},
): InsecureDefault[] {
  const socketExists = deps.socketExists ?? existsSync;
  const found: InsecureDefault[] = [];

  // A token, not the socket, first: a placeholder credential is exploitable by
  // anything already on the Docker network, which is a lower bar than RCE.
  let placeholders: { url: string }[] = [];
  try {
    placeholders = db
      .query<{ url: string }, [string]>('SELECT url FROM addon_registrations WHERE token = ?')
      .all(PLACEHOLDER_TOKEN);
  } catch {
    // Pre-dates the table (or a partially-migrated DB). Nothing to warn about,
    // and a boot-time advisory must never be the thing that stops a boot.
    placeholders = [];
  }
  if (placeholders.length > 0) {
    found.push({
      code: 'addon-token-default',
      message:
        `${placeholders.length} addon(s) are registered with the placeholder token ` +
        `"${PLACEHOLDER_TOKEN}": ${placeholders.map((p) => p.url).join(', ')}. ` +
        `Anything that can reach them on the Docker network can drive them. ` +
        `Set a real token (compose: SLSKD_ADDON_TOKEN / YTDLP_ADDON_TOKEN / SPOTDL_ADDON_TOKEN) ` +
        `and re-register them under Extensions.`,
    });
  }

  if (socketExists(DOCKER_SOCKET)) {
    found.push({
      code: 'docker-socket-mounted',
      message:
        `${DOCKER_SOCKET} is mounted into this container. The Docker API is read-write ` +
        `regardless of the :ro flag, so this is host-root-equivalent privilege, granted ` +
        `for one admin log viewer. The default compose file no longer mounts it; remove it ` +
        `from your override unless you need the log viewer and accept that trade ` +
        `(see docker-compose.override.example.yml and docs/deployment.md).`,
    });
  }

  return found;
}
