/**
 * Unattended recovery for a failed release or master run (ci-auto-rerun.yml).
 *
 * Every release failure in 2026-12 was a third-party hiccup, not a defect: a
 * macOS runner that never came (v0.8.143), essentia.upf.edu timing out (the
 * analysis image), ffmpeg-static's download dropping (v0.8.141). Each left a
 * release as a draft until a human pressed "Re-run failed jobs". This does it,
 * a bounded number of times, then opens an issue so a real defect still reaches
 * a person. See docs/releasing.md "Unattended recovery".
 */

/** The workflows a failure of which blocks what ships. PR runs are never retried. */
export const WATCHED: Record<string, 'tag' | 'master'> = {
  'Build & Deploy': 'tag',
  'CI & Edge': 'master',
  Pages: 'master',
};

/** Attempts per run, the first included. A third red attempt is a defect. */
export const MAX_ATTEMPTS = 3;

export interface FailedRun {
  workflow: string;
  conclusion: string;
  attempt: number;
  event: string;
  headBranch: string;
  headSha: string;
  /** master's tip now; a superseded master run is not worth re-running. */
  masterSha: string;
}

export type Decision =
  | { action: 'rerun'; reason: string }
  | { action: 'report'; reason: string }
  | { action: 'ignore'; reason: string };

export function decide(run: FailedRun): Decision {
  const kind = WATCHED[run.workflow];
  if (!kind) return { action: 'ignore', reason: `${run.workflow} is not watched` };
  // 'cancelled' is a human or a superseding push; 'success' needs nothing.
  if (run.conclusion !== 'failure' && run.conclusion !== 'timed_out') {
    return { action: 'ignore', reason: `concluded ${run.conclusion}` };
  }
  if (run.event === 'pull_request') {
    return { action: 'ignore', reason: 'a PR failure is the author’s to read' };
  }
  if (kind === 'master') {
    if (run.headBranch !== 'master') return { action: 'ignore', reason: 'not master' };
    if (run.headSha !== run.masterSha) {
      return { action: 'ignore', reason: 'superseded by a newer master commit' };
    }
  }
  if (run.attempt >= MAX_ATTEMPTS) {
    return { action: 'report', reason: `still failing after ${run.attempt} attempts` };
  }
  return { action: 'rerun', reason: `attempt ${run.attempt} of ${MAX_ATTEMPTS} failed` };
}

/** One issue per workflow and ref, so a repeat failure comments instead of piling up. */
export function issueTitle(run: Pick<FailedRun, 'workflow' | 'headBranch'>): string {
  return `CI: ${run.workflow} failing on ${run.headBranch} after automatic re-runs`;
}

function gh(...args: string[]): string {
  const r = Bun.spawnSync(['gh', ...args], { stderr: 'inherit' });
  if (r.exitCode !== 0) throw new Error(`gh ${args.join(' ')} exited ${r.exitCode}`);
  return r.stdout.toString().trim();
}

if (import.meta.main) {
  const env = (k: string) => process.env[k] ?? '';
  const runId = env('RUN_ID');
  const url = env('RUN_URL');
  const run: FailedRun = {
    workflow: env('WORKFLOW'),
    conclusion: env('CONCLUSION'),
    attempt: Number(env('ATTEMPT')),
    event: env('EVENT'),
    headBranch: env('HEAD_BRANCH'),
    headSha: env('HEAD_SHA'),
    masterSha: gh('api', `repos/{owner}/{repo}/commits/master`, '--jq', '.sha'),
  };
  const d = decide(run);
  console.log(`${run.workflow} #${runId} (${run.headBranch}): ${d.action} — ${d.reason}`);

  if (d.action === 'rerun') {
    gh('run', 'rerun', runId, '--failed');
    console.log(`::notice::Re-ran the failed jobs of ${url} (${d.reason}).`);
  } else if (d.action === 'report') {
    const title = issueTitle(run);
    const body = `${url} failed ${run.attempt} times in a row, so ci-auto-rerun stopped retrying: this is not a transient download or runner hiccup.`;
    const open = gh(
      'issue',
      'list',
      '--state',
      'open',
      '--search',
      `"${title}" in:title`,
      '--json',
      'number,title',
      '--jq',
      `map(select(.title == ${JSON.stringify(title)}))[0].number // empty`,
    );
    if (open) gh('issue', 'comment', open, '--body', body);
    else gh('issue', 'create', '--title', title, '--body', body);
    console.log(`::error::${title}: ${url}`);
  }
}
