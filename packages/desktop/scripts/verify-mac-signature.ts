/**
 * Fail when the built macOS dmg holds an app Gatekeeper will call "damaged".
 *
 *   bun run packages/desktop/scripts/verify-mac-signature.ts [--dir <release dir>]
 *
 * WHY (#2133): electron-builder logs `skipped macOS application code signing`
 * and exits 0 when it finds no identity, so every dmg shipped with only the
 * signature Electron's linker leaves on its executable, sealing none of the
 * bundle. The app runs locally and is refused once a browser quarantines it.
 *
 * Reads the dmg, not `release/mac-arm64/`: the dmg is what people download.
 * macOS only. → docs/desktop-app.md "macOS is ad-hoc signed"
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parse } from 'yaml';
import { RELEASE_DIR } from './verify-published-assets.js';

const DESKTOP_ROOT = path.resolve(import.meta.dir, '..');

export interface BundleSignature {
  identifier: string | null;
  linkerSigned: boolean;
  sealedResources: boolean;
}

/** Pure: read what `codesign -dv --verbose=2 <app>` prints (on stderr). */
export function parseCodesignDisplay(output: string): BundleSignature {
  return {
    identifier: /^Identifier=(.+)$/m.exec(output)?.[1]?.trim() ?? null,
    linkerSigned: /^CodeDirectory .*flags=\S*\blinker-signed\b/m.test(output),
    sealedResources: /^Sealed Resources version=\d+/m.test(output),
  };
}

/** Pure: one message per way the signature falls short of covering the bundle. */
export function signatureProblems(sig: BundleSignature, appId: string): string[] {
  const problems: string[] = [];
  if (sig.identifier !== appId) {
    problems.push(`signed as \`${sig.identifier ?? 'nothing'}\`, expected \`${appId}\``);
  }
  if (sig.linkerSigned) {
    problems.push('only linker-signed: electron-builder never signed the bundle');
  }
  if (!sig.sealedResources) {
    problems.push('no sealed resources: a quarantined download opens as "damaged"');
  }
  return problems;
}

/** The one dmg in `entries`. None, or several, is a build this cannot vouch for. */
export function onlyDmg(entries: string[]): string {
  const dmgs = entries.filter((e) => e.endsWith('.dmg'));
  if (dmgs.length !== 1) {
    throw new Error(`Expected exactly one .dmg, found ${dmgs.length}: ${dmgs.join(', ') || '-'}`);
  }
  return dmgs[0]!;
}

function exec(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): { ok: boolean; output: string } {
  const r = spawnSync(cmd, args, { ...opts, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const output = `${r.stdout ?? ''}${r.stderr ?? ''}${r.error ? r.error.message : ''}`.trim();
  return { ok: r.status === 0, output };
}

/** Every problem with the app bundle at `app`; empty when it is good to ship. */
function inspectApp(app: string, appId: string): string[] {
  const problems: string[] = [];

  const display = exec('codesign', ['-dv', '--verbose=2', app]);
  console.log(display.output);
  problems.push(...signatureProblems(parseCodesignDisplay(display.output), appId));

  const verify = exec('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
  if (!verify.ok) problems.push(`codesign --verify failed: ${verify.output}`);

  // Prove the signed app starts, and that what it bundles still runs and loads native code.
  const electron = path.join(app, 'Contents', 'MacOS', path.basename(app, '.app'));
  const asNode = { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } };
  const resources = path.join(app, 'Contents', 'Resources');
  const bun = path.join(resources, 'bin', 'bun');
  const api = path.join(resources, 'backend', 'packages', 'api');
  const runs: [string, string, string[], Parameters<typeof exec>[2]?][] = [
    ['Electron', electron, ['-e', 'console.log(process.versions.electron)'], asNode],
    ['bundled bun', bun, ['--version']],
    ['bundled ffmpeg', path.join(resources, 'bin', 'ffmpeg'), ['-version']],
    [
      'sharp in the bundled bun',
      bun,
      ['-e', "console.log(require('sharp').versions.vips)"],
      { cwd: api },
    ],
  ];
  for (const [label, cmd, args, opts] of runs) {
    const r = exec(cmd, args, opts);
    if (r.ok) console.log(`${label}: ${r.output.split('\n')[0]}`);
    else problems.push(`${label} does not run: ${r.output || 'killed with no output'}`);
  }
  return problems;
}

function main(): void {
  if (process.platform !== 'darwin') throw new Error('Needs macOS (codesign, hdiutil).');

  const at = process.argv.indexOf('--dir');
  const dir = path.resolve(at === -1 ? RELEASE_DIR : (process.argv[at + 1] ?? ''));
  const dmg = path.join(dir, onlyDmg(readdirSync(dir)));
  const { appId, productName } = parse(
    readFileSync(path.join(DESKTOP_ROOT, 'electron-builder.yml'), 'utf8'),
  ) as { appId: string; productName: string };

  const mount = mkdtempSync(path.join(tmpdir(), 'nicotind-dmg-'));
  const attach = exec('hdiutil', ['attach', dmg, '-nobrowse', '-readonly', '-mountpoint', mount]);
  if (!attach.ok) {
    rmdirSync(mount);
    throw new Error(`Could not mount ${dmg}: ${attach.output}`);
  }

  let problems: string[];
  try {
    problems = inspectApp(path.join(mount, `${productName}.app`), appId);
  } finally {
    const detach = exec('hdiutil', ['detach', mount, '-force']);
    if (detach.ok) rmdirSync(mount);
    else console.error(`Could not unmount ${mount}, it is still attached: ${detach.output}`);
  }

  if (problems.length > 0) {
    throw new Error(
      `${path.basename(dmg)} is not properly signed (#2133):\n  - ${problems.join('\n  - ')}`,
    );
  }
  console.log(`\n✅ ${path.basename(dmg)} is signed, sealed, and its bundled binaries run.`);
}

if (import.meta.main) {
  try {
    main();
  } catch (err) {
    console.error(`\n❌ ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}
