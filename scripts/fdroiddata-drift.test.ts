import { describe, expect, it } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  bunDrift,
  driftJobProblems,
  driftStepScript,
  lastBuildBunPin,
  runDrift,
} from './fdroiddata-drift';

const block = (version: string, bun: string) =>
  [
    `  - versionName: ${version}`,
    `    versionCode: ${version.replace(/\./g, '')}`,
    '    sudo:',
    '      - apt-get install -y -t forky npm',
    `      - npm -g install --allow-scripts=bun bun@${bun}`,
    '    gradle:',
    '      - phone',
  ].join('\n');

const metadata = (...blocks: string[]) =>
  [
    'Categories:',
    '  - Multimedia',
    '',
    'Builds:',
    ...blocks,
    '',
    'CurrentVersion: 0.8.141',
    '',
  ].join('\n');

describe('lastBuildBunPin', () => {
  // checkupdates copies the LAST block forward, so an older block's pin is irrelevant.
  it('reads the pin of the last build block, not an earlier one', () => {
    expect(lastBuildBunPin(metadata(block('0.8.140', '1.3.14'), block('0.8.141', '1.4.5')))).toBe(
      '1.4.5',
    );
  });

  it('is undefined when the last block installs no bun', () => {
    const noBun = ['  - versionName: 0.8.1', '    sudo:', '      - apt-get update'].join('\n');
    expect(lastBuildBunPin(metadata(block('0.8.0', '1.3.14'), noBun))).toBeUndefined();
  });

  it('is undefined for metadata with no Builds', () => {
    expect(lastBuildBunPin('Categories:\n  - Multimedia\n')).toBeUndefined();
  });
});

describe('bunDrift', () => {
  it('reports only the apps whose pin differs from the release build', () => {
    expect(
      bunDrift('1.4.5', [
        { applicationId: 'a.phone', pin: '1.3.14' },
        { applicationId: 'a.tv', pin: '1.4.5' },
      ]),
    ).toEqual([{ applicationId: 'a.phone', pin: '1.3.14' }]);
  });

  it('reports an app whose pin could not be read', () => {
    expect(bunDrift('1.4.5', [{ applicationId: 'a.tv', pin: undefined }])).toEqual([
      { applicationId: 'a.tv', pin: undefined },
    ]);
  });

  it('is empty when every app matches', () => {
    expect(bunDrift('1.4.5', [{ applicationId: 'a.phone', pin: '1.4.5' }])).toEqual([]);
  });
});

const apps = [{ applicationId: 'a.phone' }, { applicationId: 'a.tv' }];
const pinned = (pins: Record<string, string>) => async (id: string) =>
  metadata(block('0.8.142', pins[id]!));

describe('runDrift', () => {
  it('exits 0 with no body when every app matches', async () => {
    expect(await runDrift('1.4.5', pinned({ 'a.phone': '1.4.5', 'a.tv': '1.4.5' }), apps)).toEqual({
      code: 0,
    });
  });

  it('exits 1 with an issue body naming only the drifted app', async () => {
    const res = await runDrift('1.4.5', pinned({ 'a.phone': '1.3.14', 'a.tv': '1.4.5' }), apps);
    expect(res.code).toBe(1);
    expect(res.body).toContain('| `a.phone` | `bun@1.3.14` |');
    expect(res.body).not.toContain('a.tv');
  });

  // Never report drift from partial data: one unreadable app makes the answer unknown.
  it('exits 2 with no body when a later app cannot be read', async () => {
    const read = async (id: string) => {
      if (id === 'a.tv') throw new Error('HTTP 503');
      return metadata(block('0.8.142', '1.3.14'));
    };
    expect(await runDrift('1.4.5', read, apps)).toEqual({ code: 2 });
  });
});

const pagesYml = readFileSync(join(import.meta.dir, '../.github/workflows/pages.yml'), 'utf8');

describe('driftJobProblems', () => {
  it('accepts the real pages.yml', () => {
    expect(driftJobProblems(pagesYml)).toEqual([]);
  });

  it('rejects a commented-out invocation', () => {
    const commented = pagesYml.replace(
      /^(\s*)(body="\$\(bun run scripts\/fdroiddata-drift\.ts\)")/m,
      '$1# $2',
    );
    expect(commented).not.toBe(pagesYml);
    expect(driftJobProblems(commented)).toEqual([expect.stringContaining('has no')]);
  });

  it('rejects an `if:` on the job', () => {
    const disabled = pagesYml.replace(
      '  fdroiddata-drift:\n',
      '  fdroiddata-drift:\n    if: false\n',
    );
    expect(driftJobProblems(disabled)).toEqual([expect.stringContaining('if: false')]);
  });

  it('rejects a missing job', () => {
    expect(driftJobProblems('jobs:\n  publish:\n    steps: []\n')).toEqual([
      'has no `fdroiddata-drift` job',
    ]);
  });
});

// The step runs under `bash -e` (GitHub's default shell). A capture that lets -e
// end the step on exit 1 opened no issue at all — this runs the real step.
describe('the pages.yml drift step', () => {
  const script = driftStepScript(pagesYml)!;

  function runStep(scriptExit: number): string[] {
    const dir = mkdtempSync(join(tmpdir(), 'drift-step-'));
    try {
      const log = join(dir, 'gh.log');
      writeFileSync(
        join(dir, 'bun'),
        `#!/bin/sh\n[ "${scriptExit}" = 1 ] && echo 'drift body'\nexit ${scriptExit}\n`,
      );
      writeFileSync(
        join(dir, 'gh'),
        `#!/bin/sh\necho "$*" >> '${log}'\ncase "$1 $2" in 'issue list') echo 7;; esac\n`,
      );
      chmodSync(join(dir, 'bun'), 0o755);
      chmodSync(join(dir, 'gh'), 0o755);
      const res = spawnSync('bash', ['-e', '-c', script], {
        env: { PATH: `${dir}:${process.env.PATH}` },
        encoding: 'utf8',
      });
      expect(res.status).toBe(0);
      try {
        return readFileSync(log, 'utf8').trim().split('\n');
      } catch {
        return [];
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('comments on the open issue on drift (exit 1)', () => {
    expect(runStep(1).at(-1)).toBe('issue comment 7 --body drift body');
  });

  it('closes the open issue when fdroiddata matches (exit 0)', () => {
    expect(runStep(0).at(-1)).toStartWith('issue close 7');
  });

  it('touches no issue when fdroiddata is unreadable (exit 2)', () => {
    expect(runStep(2)).toEqual([]);
  });

  it('touches no issue when the script crashes (exit 127)', () => {
    expect(runStep(127)).toEqual([]);
  });
});
