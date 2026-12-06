import { describe, expect, it } from 'bun:test';
import { MAX_ATTEMPTS, decide, issueTitle, type FailedRun } from './ci-auto-rerun';

const release: FailedRun = {
  workflow: 'Build & Deploy',
  conclusion: 'failure',
  attempt: 1,
  event: 'push',
  headBranch: 'v0.8.143',
  headSha: 'aaa',
  masterSha: 'bbb',
};
const master: FailedRun = {
  ...release,
  workflow: 'CI & Edge',
  headBranch: 'master',
  masterSha: 'aaa',
};

describe('decide', () => {
  // v0.8.143 sat as a draft for two days behind one runner that never came.
  it('re-runs a failed release, whatever master is now', () => {
    expect(decide(release).action).toBe('rerun');
  });

  it('re-runs a failed run on master’s tip', () => {
    expect(decide(master).action).toBe('rerun');
    expect(decide({ ...master, workflow: 'Pages' }).action).toBe('rerun');
  });

  it('treats a timeout like a failure', () => {
    expect(decide({ ...release, conclusion: 'timed_out' }).action).toBe('rerun');
  });

  it('reports instead of retrying once the attempts are spent', () => {
    expect(decide({ ...release, attempt: MAX_ATTEMPTS - 1 }).action).toBe('rerun');
    expect(decide({ ...release, attempt: MAX_ATTEMPTS }).action).toBe('report');
  });

  it('leaves a superseded master run alone: the newer commit carries the fix or the failure', () => {
    expect(decide({ ...master, masterSha: 'ccc' }).action).toBe('ignore');
  });

  it.each([
    ['a PR run', { event: 'pull_request' }],
    ['a branch other than master', { headBranch: 'feat/x' }],
    ['a cancelled run', { conclusion: 'cancelled' }],
    ['a green run', { conclusion: 'success' }],
    ['an unwatched workflow', { workflow: 'Renovate' }],
  ])('ignores %s', (_label, patch) => {
    expect(decide({ ...master, ...patch }).action).toBe('ignore');
  });
});

describe('issueTitle', () => {
  it('is stable per workflow and ref, so a repeat comments on the same issue', () => {
    expect(issueTitle(release)).toBe(issueTitle({ ...release, attempt: 3 } as FailedRun));
    expect(issueTitle(release)).not.toBe(issueTitle(master));
  });
});
