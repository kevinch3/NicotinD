/**
 * Does fdroiddata still build our apps with the Bun the release was built with?
 *
 *   bun run scripts/fdroiddata-drift.ts
 *
 * `check:fdroid` holds the in-repo recipe copy to `BUN_VERSION`, but F-Droid
 * never reads that copy: checkupdates builds each new tag from fdroiddata
 * master's LAST build block. So a Bun bump here fails every F-Droid rebuild
 * until an fdroiddata MR moves that block (#2103, docs/fdroid.md).
 *
 * Exit 0: every app matches. Exit 1: drift — a Markdown issue body on stdout.
 * Exit 2: fdroiddata could not be read, so nothing is known either way.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'yaml';
import { FDROID_APPS } from '../packages/mobile/src/fdroid-repo.js';

export interface AppPin {
  applicationId: string;
  pin: string | undefined;
}

/** The `bun@<version>` the last `Builds` entry installs, or undefined. */
export function lastBuildBunPin(metadataYml: string): string | undefined {
  const doc = parse(metadataYml) as { Builds?: Array<{ sudo?: string[] | string }> } | null;
  const last = doc?.Builds?.at(-1);
  const sudo = [last?.sudo ?? []].flat().join('\n');
  return /\bbun@([\w.-]+)/.exec(sudo)?.[1];
}

/** The apps whose pin is not `ciBun`, an unreadable pin included. */
export function bunDrift(ciBun: string, pins: AppPin[]): AppPin[] {
  return pins.filter((p) => p.pin !== ciBun);
}

const rawUrl = (applicationId: string) =>
  `https://gitlab.com/fdroid/fdroiddata/-/raw/master/metadata/${applicationId}.yml`;

async function main(): Promise<number> {
  const repoRoot = resolve(dirname(new URL(import.meta.url).pathname), '..');
  const deploy = readFileSync(join(repoRoot, '.github/workflows/deploy.yml'), 'utf8');
  const ciBun = /BUN_VERSION:\s*'([^']+)'/.exec(deploy)?.[1];
  if (!ciBun) {
    console.error('.github/workflows/deploy.yml no longer defines BUN_VERSION.');
    return 2;
  }

  const pins: AppPin[] = [];
  for (const { applicationId } of FDROID_APPS) {
    try {
      const res = await fetch(rawUrl(applicationId), { signal: AbortSignal.timeout(30_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      pins.push({ applicationId, pin: lastBuildBunPin(await res.text()) });
    } catch (err) {
      console.error(`Could not read fdroiddata for ${applicationId}: ${String(err)}`);
      return 2;
    }
  }

  const drift = bunDrift(ciBun, pins);
  if (drift.length === 0) {
    console.error(`fdroiddata builds every app with bun@${ciBun}, as the release does.`);
    return 0;
  }
  const rows = drift
    .map((d) => `| \`${d.applicationId}\` | ${d.pin ? `\`bun@${d.pin}\`` : 'none found'} |`)
    .join('\n');
  console.log(
    [
      `The release builds with \`bun@${ciBun}\`, but fdroiddata master's last build block says:`,
      '',
      '| App | fdroiddata pin |',
      '| --- | --- |',
      rows,
      '',
      "F-Droid's checkupdates copies that block to every new tag, so each rebuild will fail the " +
        'reference comparison. Open an fdroiddata MR adding the latest release with ' +
        `\`bun@${ciBun}\` for both apps — see docs/fdroid.md "A Bun bump needs an fdroiddata MR ` +
        'in the same release". This issue closes itself once fdroiddata matches.',
    ].join('\n'),
  );
  return 1;
}

if (import.meta.main) process.exit(await main());
