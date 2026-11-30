import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * A hold that does not match is not a hold. The CUDA-11 ABI lock was scoped to
 * the pip managers, Renovate reads packages/analysis/pyproject.toml with its
 * `poetry` manager, and the first real run proposed `numpy<3` and cuDNN 9.
 * Holds therefore match by package name, never by manager.
 */
const repoRoot = resolve(dirname(new URL(import.meta.url).pathname), '..');

type Rule = {
  schedule?: string[];
  matchPackageNames?: string[];
  matchManagers?: string[];
  allowedVersions?: string;
  enabled?: boolean;
};
type Config = Rule & {
  packageRules: Rule[];
  lockFileMaintenance?: Rule;
  vulnerabilityAlerts?: Rule;
};
const config = JSON.parse(readFileSync(join(repoRoot, 'renovate.json'), 'utf8')) as Config;
const rules = config.packageRules;

// Renovate's own regex form, `/pattern/flags`, which it tries before any versioning scheme.
const asRegex = (allowed: string | undefined): RegExp | undefined => {
  const m = allowed?.match(/^\/(.*)\/([a-z]*)$/);
  return m ? new RegExp(m[1], m[2]) : undefined;
};

const holdFor = (name: string): Rule | undefined =>
  rules.find(
    (r) =>
      (r.allowedVersions !== undefined || r.enabled === false) &&
      r.matchPackageNames?.includes(name),
  );

describe('renovate.json holds', () => {
  it('scopes no hold by manager', () => {
    const scoped = rules.filter(
      (r) => (r.allowedVersions !== undefined || r.enabled === false) && r.matchManagers,
    );
    expect(scoped).toEqual([]);
  });

  it.each(['essentia-tensorflow', 'numpy', 'nvidia-**'])(
    'disables the ABI-locked %s outright',
    (name) => {
      expect(holdFor(name)?.enabled).toBe(false);
    },
  );

  it.each([
    ['com.android.tools.build:gradle', '<9'],
    ['gradle', '<9'],
  ])('holds %s with Capacitor 8 (%s)', (name, range) => {
    expect(holdFor(name)?.allowedVersions).toBe(range);
  });

  // `<22` read as text and proposed JDK 22 anyway: semver-partial, the versioning setup-java
  // versions use, lets 22.0.2 satisfy `<22`. So these holds are regexes, tested on real versions.
  it.each([
    ['java-jdk', ['21', '21.0.5', '21.0.9+10'], ['22', '22.0.2', '25.0.1', '210.1']],
    ['python', ['3.11', '3.11-slim', '3.11.14-slim'], ['3.12', '3.15-slim', '3.110']],
    ['actions/python-versions', ['3.11.14'], ['3.12.1', '3.15.0']],
  ])('holds %s with a regex that admits only its pinned line', (name, kept, refused) => {
    const allowed = asRegex(holdFor(name)?.allowedVersions);
    expect(allowed).toBeDefined();
    expect(kept.filter((v) => !allowed!.test(v))).toEqual([]);
    expect(refused.filter((v) => allowed!.test(v))).toEqual([]);
  });

  it.each(['@capacitor/**', 'macos'])(
    'no longer holds %s, lifted by Capacitor 8 (#226)',
    (name) => {
      expect(holdFor(name)).toBeUndefined();
    },
  );

  it('keeps @types/node on the .nvmrc runtime major', () => {
    const major = Number(readFileSync(join(repoRoot, '.nvmrc'), 'utf8').trim().split('.')[0]);
    expect(holdFor('@types/node')?.allowedVersions).toBe(`<${major + 1}`);
  });

  it('keeps linuxserver/lidarr off its 0.8-era 8.x tags', () => {
    expect(holdFor('linuxserver/lidarr')?.allowedVersions).toBe('<8');
  });
});

describe('renovate.json schedules', () => {
  // GitHub starts a cron run when it can. Monday runs of the 05:00 UTC cron started 07:28-12:38
  // local time, so a `before 6am` window was closed every time Renovate arrived and it opened no
  // routine PR for two months. A window must be a whole day.
  const schedules = [
    ['top level', config.schedule],
    ['lockFileMaintenance', config.lockFileMaintenance?.schedule],
    ['vulnerabilityAlerts', config.vulnerabilityAlerts?.schedule],
    ...rules.map((r, i) => [`packageRules[${i}]`, r.schedule] as const),
  ] as const;

  it.each(schedules.filter(([, s]) => s !== undefined).map(([w, s]) => [w, s!]))(
    '%s bounds no hour',
    (_where, schedule) => {
      expect(schedule.filter((s) => /\b(before|after)\s+\d|\d\s*(am|pm)\b|:\d\d/i.test(s))).toEqual(
        [],
      );
    },
  );

  it('still batches routine PRs weekly', () => {
    expect(config.schedule).toEqual(['on monday']);
  });
});
