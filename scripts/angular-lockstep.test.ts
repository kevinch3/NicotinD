import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Angular's framework packages peer each other at one exact version, and `peer = false` in
 * bunfig.toml keeps bun from saying so. See docs/dependency-management.md "Angular moves in lockstep".
 */
const repoRoot = resolve(import.meta.dir, '..');
const read = (file: string) => readFileSync(join(repoRoot, file), 'utf8');

const web = JSON.parse(read('packages/web/package.json')) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const declared = { ...web.dependencies, ...web.devDependencies };
// The CLI repo's packages: released separately, on their own patch numbers.
const tooling = ['@angular/build', '@angular/cli'];
const framework = Object.keys(declared).filter(
  (n) => n.startsWith('@angular/') && !tooling.includes(n),
);

const lock = read('bun.lock');
// Every copy: bun records a second version under its parent, as "<parent>/<name>".
const locked = (name: string) => [
  ...new Set(
    [...lock.matchAll(new RegExp(`^ {4}"(?:[^"]+/)?${name}": \\["${name}@([^"]+)"`, 'gm'))].map(
      (m) => m[1],
    ),
  ),
];

describe('Angular lockstep', () => {
  it('finds the framework packages it compares', () => {
    expect(framework.length).toBeGreaterThanOrEqual(9);
    expect(framework).toContain('@angular/animations');
  });

  it('locks every framework package at one version', () => {
    const core = locked('@angular/core');
    // The copy the web app loads, which a nested one must not stand in for.
    expect(lock).toMatch(/^ {4}"@angular\/core": \[/m);
    expect(core).toHaveLength(1);
    expect(framework.map((n) => [n, locked(n)])).toEqual(framework.map((n) => [n, core]));
  });

  it('declares them with one range, so no update can move a single package', () => {
    expect([...new Set(framework.map((n) => declared[n]))]).toHaveLength(1);
  });

  it('has Renovate raise the ranges of the whole group together', () => {
    const { packageRules } = JSON.parse(read('renovate.json')) as {
      packageRules: { groupName?: string; matchPackageNames?: string[]; rangeStrategy?: string }[];
    };
    const group = packageRules.find((r) => r.matchPackageNames?.includes('@angular/**'));
    expect(group).toMatchObject({ groupName: 'angular', rangeStrategy: 'bump' });
  });
});
