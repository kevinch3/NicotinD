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
import { fileURLToPath } from 'node:url';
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

export interface DriftResult {
  code: 0 | 1 | 2;
  /** The Markdown issue body — present only for code 1. */
  body?: string;
}

/**
 * Compare every app's fdroiddata pin with `ciBun`. Any unreadable app makes the
 * whole answer unknown (2), so drift is never reported from partial data.
 */
export async function runDrift(
  ciBun: string,
  readMetadata: (applicationId: string) => Promise<string>,
  apps: readonly { applicationId: string }[] = FDROID_APPS,
): Promise<DriftResult> {
  const pins: AppPin[] = [];
  for (const { applicationId } of apps) {
    try {
      pins.push({ applicationId, pin: lastBuildBunPin(await readMetadata(applicationId)) });
    } catch (err) {
      console.error(`Could not read fdroiddata for ${applicationId}: ${String(err)}`);
      return { code: 2 };
    }
  }

  const drift = bunDrift(ciBun, pins);
  if (drift.length === 0) return { code: 0 };
  const rows = drift
    .map((d) => `| \`${d.applicationId}\` | ${d.pin ? `\`bun@${d.pin}\`` : 'none found'} |`)
    .join('\n');
  return {
    code: 1,
    body: [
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
  };
}

const INVOCATION = 'bun run scripts/fdroiddata-drift.ts';

interface WorkflowStep {
  if?: unknown;
  run?: string;
}

/** The `run:` script of pages.yml's step that invokes this script, if any. */
export function driftStepScript(pagesYml: string): string | undefined {
  const doc = parse(pagesYml) as { jobs?: Record<string, { steps?: WorkflowStep[] }> } | null;
  const steps = doc?.jobs?.['fdroiddata-drift']?.steps ?? [];
  return steps.find((s) => uncommentedLines(s.run).some((l) => l.includes(INVOCATION)))?.run;
}

/**
 * Why pages.yml's `fdroiddata-drift` job would not run this script after a
 * release — empty when it will. Parsed rather than grepped, so a commented-out
 * invocation or an `if:` on the job or step counts as not running.
 */
export function driftJobProblems(pagesYml: string): string[] {
  const doc = parse(pagesYml) as {
    jobs?: Record<string, { if?: unknown; steps?: WorkflowStep[] }>;
  } | null;
  const job = doc?.jobs?.['fdroiddata-drift'];
  if (!job) return ['has no `fdroiddata-drift` job'];
  const problems: string[] = [];
  if (job.if !== undefined)
    problems.push(`gates the \`fdroiddata-drift\` job on \`if: ${String(job.if)}\``);
  const step = (job.steps ?? []).find((s) =>
    uncommentedLines(s.run).some((l) => l.includes(INVOCATION)),
  );
  if (!step) problems.push(`has no \`fdroiddata-drift\` step that runs \`${INVOCATION}\``);
  else if (step.if !== undefined)
    problems.push(`gates the drift step on \`if: ${String(step.if)}\``);
  return problems;
}

function uncommentedLines(run: string | undefined): string[] {
  return (run ?? '').split('\n').filter((l) => !/^\s*#/.test(l));
}

async function fetchMetadata(applicationId: string): Promise<string> {
  const res = await fetch(rawUrl(applicationId), { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function main(): Promise<number> {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const deploy = readFileSync(join(repoRoot, '.github/workflows/deploy.yml'), 'utf8');
  const ciBun = /BUN_VERSION:\s*'([^']+)'/.exec(deploy)?.[1];
  if (!ciBun) {
    console.error('.github/workflows/deploy.yml no longer defines BUN_VERSION.');
    return 2;
  }
  const { code, body } = await runDrift(ciBun, fetchMetadata);
  if (code === 0)
    console.error(`fdroiddata builds every app with bun@${ciBun}, as the release does.`);
  if (body) console.log(body);
  return code;
}

if (import.meta.main) process.exit(await main());
