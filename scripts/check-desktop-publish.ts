/**
 * Fail when a desktop packaging job can publish nothing and still go green.
 *
 *   bun run check:desktop-publish
 *
 * WHY: electron-builder's GitHub publisher declines to upload into a release
 * whose type does not match its `releaseType`, logs `skipped publishing` once
 * per file, and **exits 0**. deploy.yml's `release-notes` job used to create the
 * tag's release as published seconds after the tag landed, so the publisher's
 * `draft` default silently dropped every AppImage, deb, dmg and `latest-*.yml`
 * from v0.1.232 to v0.8.39 — ~40 releases, two months, both jobs green (#1261).
 *
 * Then v0.8.103: deploy.yml now makes the tag's release as a DRAFT first
 * (`create-draft`), and the API reports a draft's tag as `untagged-…`. The
 * publisher, which finds its release by tag, never saw the draft, created a
 * second release for the tag and published it — desktop files only, `latest`
 * without the APKs. So electron-builder no longer publishes at all; each
 * packaging job uploads by release id instead, like android and ios.
 *
 * What this gate holds, per packaging job — a wiring invariant spanning
 * deploy.yml and packages/desktop/scripts that no unit test sees both ends of:
 *
 *   1. electron-builder runs with `--publish never`, never a publishing mode.
 *   2. An upload step attaches the artifacts by id (scripts/github-release.ts).
 *   3. After it, a step checks that what was built actually reached the release.
 *   4. `desktop-mac` also checks the dmg's signature, after the upload (#2133).
 *
 * And for `publish-release` (#1631): it waits for every packaging job but runs
 * past a failed one (`!cancelled()`), requires only `android`, and takes each
 * desktop feed as `--feed <asset>=${{ needs.<job>.result }}`. Under the default
 * `success()` a cancelled desktop-mac held back v0.8.122's working APKs, and
 * F-Droid builds from the tag found nothing there.
 *
 * A safety step nobody wired is off: the step can be dropped, renamed,
 * reordered before the upload, or neutered with `continue-on-error`, and every
 * one of those restores the exact silence #1261 shipped in.
 *
 * DENOMINATOR: it fails when it finds FEWER packaging jobs than it expects
 * rather than passing over an empty set. A gate that stops finding its subject
 * is not a gate that passes — that is how a renamed job would retire this
 * check without anyone deciding to.
 *
 * NETWORK-FREE: everything here is read off the repo.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'yaml';

const ROOT = resolve(import.meta.dir, '..');
const WORKFLOW = '.github/workflows/deploy.yml';

/**
 * The packaging jobs that must carry the check. Named rather than discovered so
 * that deleting one is a decision someone makes here, not a silent pass.
 */
export const PACKAGING_JOBS = ['desktop-linux', 'desktop-mac'];

/** electron-builder invoked in a mode that publishes (anything but `never`). */
const BUILDER_PUBLISHES =
  /electron-builder\b[^\n]*--publish(?:[ =](?!never\b)|\s*$)|electron-builder\b[^\n]*\s-p\s+(?!never\b)/;

/** The build step: electron-builder, publishing or not. */
const BUILD_STEP = /electron-builder\b/;

/** The publish step: the upload into the draft by release id. */
const PUBLISH_STEP = /scripts\/github-release\.ts upload\b/;

/** The backstop step: whatever invokes the verifier. */
const VERIFY_STEP = /verify-published-assets/;

/** The verifier's path, as the workflow spells it, so a move is caught here. */
const VERIFY_SCRIPT = /(\S*verify-published-assets\.ts)/;

/** desktop-mac's signature check (#2133): a command line of its own, not a comment or `|| true`. */
const SIGNATURE_STEP = /^\s*bun (?:run )?(\S*verify-mac-signature\.ts)[^\n|&;#]*$/m;

type Step = { run?: string; uses?: string; 'continue-on-error'?: boolean | string };
type Job = { steps?: Step[]; needs?: string[] | string; if?: string };

/** The updater feed each packaging job produces, as `publish --feed` names it. */
export const FEEDS: Record<string, string> = {
  'desktop-linux': 'latest-linux.yml',
  'desktop-mac': 'latest-mac.yml',
};

const PUBLISH_CMD = /scripts\/github-release\.ts publish\b/;
const escape = (v: string): string => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The `publish-release` contract from #1631. Returns one message per breach. */
export function auditPublishJob(job: Job): string[] {
  const errors: string[] = [];
  const where = `${WORKFLOW}: job \`publish-release\``;
  const needs = new Set(typeof job.needs === 'string' ? [job.needs] : (job.needs ?? []));
  const cond = job.if ?? '';

  for (const name of ['android', ...PACKAGING_JOBS]) {
    if (!needs.has(name)) {
      errors.push(
        `${where} does not need \`${name}\`, so it can publish before ${name} has uploaded.`,
      );
    }
  }
  if (!/!\s*cancelled\(\)/.test(cond)) {
    errors.push(
      `${where} is not gated on \`!cancelled()\`. Under the default success() a failed desktop ` +
        `job holds back the APKs, and F-Droid finds nothing at the tag (#1631).`,
    );
  }
  if (!/needs\.android\.result\s*==\s*'success'/.test(cond)) {
    errors.push(
      `${where} must require \`needs.android.result == 'success'\`: the APKs are what the ` +
        `release cannot ship without.`,
    );
  }
  for (const name of PACKAGING_JOBS) {
    if (new RegExp(`needs\\.${escape(name)}\\.result\\s*==\\s*'success'`).test(cond)) {
      errors.push(`${where} requires \`${name}\` to succeed, which couples the APKs to it again.`);
    }
  }

  const step = (job.steps ?? []).find((s) => PUBLISH_CMD.test(s.run ?? ''));
  if (!step) {
    errors.push(`${where} has no \`github-release.ts publish\` step.`);
    return errors;
  }
  const run = step.run ?? '';
  const expectArg = /--expect\s+["']?([^"'\s]+)/.exec(run)?.[1] ?? '';
  for (const [name, asset] of Object.entries(FEEDS)) {
    if (expectArg.split(',').includes(asset)) {
      errors.push(
        `${where} lists \`${asset}\` in --expect, which requires it unconditionally. Pass it ` +
          `as --feed so a failed ${name} withholds only its own feed.`,
      );
    }
    const feed = new RegExp(
      `--feed\\s+["']?${escape(asset)}=\\$\\{\\{\\s*needs\\.${escape(name)}\\.result\\s*\\}\\}`,
    );
    if (!feed.test(run)) {
      errors.push(
        `${where} does not pass \`--feed ${asset}=\${{ needs.${name}.result }}\`. Without it the ` +
          `feed is either dropped or required regardless of ${name}.`,
      );
    }
  }
  return errors;
}

/** `desktop-mac` must check the dmg it uploaded is really signed (#2133). */
export function auditMacSignature(steps: Step[]): string[] {
  const where = `${WORKFLOW}: job \`desktop-mac\``;
  const at = steps.findIndex((s) => SIGNATURE_STEP.test(s.run ?? ''));
  if (at === -1) {
    return [
      `${where} never checks the dmg's signature. An unsigned app builds green and opens as ` +
        `"damaged" (#2133) — run packages/desktop/scripts/verify-mac-signature.ts after the upload.`,
    ];
  }
  const errors: string[] = [];
  const step = steps[at]!;
  if (at <= steps.findIndex((s) => PUBLISH_STEP.test(s.run ?? ''))) {
    errors.push(`${where} must check the dmg's signature in its own step AFTER the upload.`);
  }
  const continueOnError = step['continue-on-error'];
  if (continueOnError !== undefined && continueOnError !== false) {
    errors.push(`${where}'s signature check must omit \`continue-on-error\` or set it to false.`);
  }
  const script = SIGNATURE_STEP.exec(step.run ?? '')![1]!;
  if (!existsSync(resolve(ROOT, script))) {
    errors.push(`${where} runs \`${script}\`, which does not exist.`);
  }
  return errors;
}

/**
 * Where the publish and verify steps sit in one job's step list.
 *
 * Exported for the unit test: the interesting cases (no verify step, verify
 * before publish, verify neutered) are all orderings that are a nuisance to
 * stage as real workflow files.
 */
export function auditJob(name: string, steps: Step[]): string[] {
  const errors: string[] = [];
  const buildAt = steps.findIndex((s) => BUILD_STEP.test(s.run ?? ''));
  const publishAt = steps.findIndex((s) => PUBLISH_STEP.test(s.run ?? ''));
  const verifyAt = steps.findIndex((s) => VERIFY_STEP.test(s.run ?? ''));

  if (buildAt === -1) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` no longer runs electron-builder. If desktop packaging ` +
        `moved or was dropped, update PACKAGING_JOBS in this gate deliberately.`,
    );
    return errors;
  }

  for (const step of steps) {
    if (BUILDER_PUBLISHES.test(step.run ?? '')) {
      errors.push(
        `${WORKFLOW}: job \`${name}\` lets electron-builder publish. Its publisher finds the ` +
          `release by tag and cannot see the draft, so it creates and publishes a second ` +
          `release (v0.8.103). Run it with \`--publish never\` and upload by id.`,
      );
    }
  }

  if (publishAt === -1) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` builds desktop artifacts but never uploads them to the ` +
        `release — add a step running \`scripts/github-release.ts upload --id\` after the build.`,
    );
    return errors;
  }

  if (publishAt < buildAt) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` uploads at step ${publishAt + 1}, BEFORE electron-builder ` +
        `builds at step ${buildAt + 1}.`,
    );
  }

  if (verifyAt === -1) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` uploads desktop artifacts but never verifies the ` +
        `artifacts landed. An upload that skips files can still exit 0 (#1261) — add a step ` +
        `running packages/desktop/scripts/verify-published-assets.ts after the publish step.`,
    );
    return errors;
  }

  if (verifyAt < publishAt) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` verifies published artifacts at step ${verifyAt + 1}, BEFORE ` +
        `it uploads at step ${publishAt + 1}. Checking before the upload asserts nothing.`,
    );
  }

  const step = steps[verifyAt]!;
  if (step['continue-on-error'] === true || step['continue-on-error'] === 'true') {
    errors.push(
      `${WORKFLOW}: job \`${name}\`'s verify step is \`continue-on-error\`, which restores the ` +
        `green-with-nothing-published failure this check exists to prevent.`,
    );
  }

  const scriptPath = VERIFY_SCRIPT.exec(step.run ?? '')?.[1];
  if (!scriptPath) {
    errors.push(`${WORKFLOW}: job \`${name}\`'s verify step names no verify-published-assets.ts.`);
  } else if (!existsSync(resolve(ROOT, scriptPath))) {
    errors.push(
      `${WORKFLOW}: job \`${name}\` runs \`${scriptPath}\`, which does not exist. The step would ` +
        `fail the job on every release rather than check it.`,
    );
  }

  return errors;
}

function main(): void {
  const workflow = parse(readFileSync(resolve(ROOT, WORKFLOW), 'utf8')) as {
    jobs?: Record<string, Job>;
  };
  const jobs = workflow.jobs ?? {};
  const errors: string[] = [];

  for (const name of PACKAGING_JOBS) {
    const job = jobs[name];
    if (!job) {
      errors.push(
        `${WORKFLOW}: job \`${name}\` is gone. This gate checked it for publishing silence; ` +
          `removing it from PACKAGING_JOBS has to be a decision, not a rename.`,
      );
      continue;
    }
    errors.push(...auditJob(name, job.steps ?? []));
    if (name === 'desktop-mac') errors.push(...auditMacSignature(job.steps ?? []));
  }

  const publishJob = jobs['publish-release'];
  if (!publishJob) {
    errors.push(`${WORKFLOW}: job \`publish-release\` is gone; its #1631 contract is unchecked.`);
  } else {
    errors.push(...auditPublishJob(publishJob));
  }

  console.log(
    `Checked ${PACKAGING_JOBS.length} desktop packaging job(s) and publish-release in ${WORKFLOW}.`,
  );

  if (errors.length > 0) {
    console.error(`\n❌ ${errors.length} problem(s):\n`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log('✅ Every desktop packaging job uploads by release id and verifies what arrived.');
}

if (import.meta.main) main();
