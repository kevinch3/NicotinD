import { describe, it, expect } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

/**
 * Every workflow `bun install` is `--frozen-lockfile`. A plain install re-resolves
 * any `^` range that drifted from bun.lock, so a freshly published (or hijacked)
 * version would reach CI and the signing jobs unreviewed.
 */
const root = join(import.meta.dir, '..', '.github');
const dir = join(root, 'workflows');

type Step = { run?: string; uses?: string };
const steps = [
  ...readdirSync(dir)
    .filter((f) => f.endsWith('.yml'))
    .flatMap((file) => {
      const doc = parse(readFileSync(join(dir, file), 'utf8')) as {
        jobs?: Record<string, { steps?: Step[] }>;
      };
      return Object.entries(doc.jobs ?? {}).flatMap(([job, { steps = [] }]) =>
        steps.map((s) => ({ where: `${file}:${job}`, ...s })),
      );
    }),
  // Composite actions carry steps too: the shared `bun-install` retry lives in one.
  ...readdirSync(join(root, 'actions')).flatMap((action) => {
    const doc = parse(readFileSync(join(root, 'actions', action, 'action.yml'), 'utf8')) as {
      runs?: { steps?: Step[] };
    };
    return (doc.runs?.steps ?? []).map((s) => ({ where: `actions/${action}`, ...s }));
  }),
];
const runs = steps.filter((s) => s.run).map((s) => ({ where: s.where, run: s.run as string }));

describe('workflow installs', () => {
  it('finds the installs it is meant to police', () => {
    const installs =
      runs.filter((r) => /\bbun install\b/.test(r.run)).length +
      steps.filter((s) => s.uses === './.github/actions/bun-install').length;
    expect(installs).toBeGreaterThan(10);
  });

  it('never runs an unfrozen bun install', () => {
    const offenders = runs.filter((r) =>
      r.run
        .split('\n')
        .some(
          (l) =>
            /\bbun install\b/.test(l) &&
            !l.trim().startsWith('#') &&
            !l.includes('--frozen-lockfile') &&
            !l.includes('::'),
        ),
    );
    expect(offenders.map((o) => o.where)).toEqual([]);
  });
});
