/**
 * electron-builder's `mac.sign` hook: ad-hoc sign the whole app in one pass.
 *
 * WHY not the built-in signer: it opens every file in the bundle at once to look
 * for binaries, following symlinks. The staged backend's isolated `node_modules`
 * turns 9,000 files into 50,000 that way, and the build died on `EMFILE` (#2133).
 *
 * `--deep` signs the helpers and frameworks. The binaries under Resources (bun,
 * ffmpeg, sharp) keep the signatures they came with and are sealed as resources.
 * A Developer ID would need each of them signed one by one: replace this then.
 *
 * Run by Node, not Bun: types are stripped, so erasable syntax only.
 */
import { execFileSync } from 'node:child_process';

export interface MacSignOptions {
  app: string;
  identity?: string;
  optionsForFile?: (file: string) => { entitlements?: string | string[] };
}

/** Pure: the `codesign` arguments, or a throw for an identity this cannot sign with. */
export function codesignArgs(opts: MacSignOptions): string[] {
  if (opts.identity !== '-') {
    throw new Error(
      `sign-mac.ts only signs ad hoc, got identity \`${opts.identity}\`. A real certificate ` +
        `needs its nested binaries signed one by one: see docs/desktop-app.md.`,
    );
  }
  const entitlements = opts.optionsForFile?.(opts.app).entitlements;
  if (typeof entitlements !== 'string') throw new Error('No entitlements file to sign with.');
  return ['--force', '--deep', '--sign', '-', '--entitlements', entitlements, opts.app];
}

export function sign(opts: MacSignOptions): void {
  execFileSync('codesign', codesignArgs(opts), { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', opts.app], { stdio: 'inherit' });
}
