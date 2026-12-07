import { describe, it, expect } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

/**
 * A re-run of a Pages deploy must name its artifact per attempt (#2115).
 *
 * Artifacts belong to the run, not the attempt, so a re-run's upload adds a
 * second `github-pages` beside the first and deploy-pages refuses with
 * "Multiple artifacts named "github-pages"". ci-auto-rerun re-runs Pages on
 * failure, so with the default name every retry after the first is doomed.
 * docs/releasing.md "ci-auto-rerun.yml".
 */
type Step = { uses?: string; with?: Record<string, string> };
type Workflow = { jobs: Record<string, { steps?: Step[] }> };

const dir = join(import.meta.dir, '..', '.github', 'workflows');
const jobs = readdirSync(dir)
  .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
  .flatMap((f) => {
    const wf = parse(readFileSync(join(dir, f), 'utf8')) as Workflow;
    return Object.entries(wf.jobs).map(([name, job]) => ({
      id: `${f}#${name}`,
      steps: job.steps ?? [],
    }));
  })
  .filter((j) => j.steps.some((s) => s.uses?.startsWith('actions/upload-pages-artifact@')));

describe('Pages artifact per attempt', () => {
  it('finds the Pages publish job', () => {
    expect(jobs.map((j) => j.id)).toContain('pages.yml#publish');
  });

  for (const { id, steps } of jobs) {
    it(`${id} uploads and deploys an artifact named for the run attempt`, () => {
      const upload = steps.find((s) => s.uses?.startsWith('actions/upload-pages-artifact@'));
      const deploy = steps.find((s) => s.uses?.startsWith('actions/deploy-pages@'));
      expect(upload?.with?.name).toContain('${{ github.run_attempt }}');
      expect(deploy?.with?.artifact_name).toBe(upload?.with?.name);
    });
  }
});
