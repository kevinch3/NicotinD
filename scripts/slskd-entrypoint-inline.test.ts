import { describe, expect, it } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { COMPOSE, composeBlock, currentBlock, inlineScript } from './slskd-entrypoint-inline.js';

/**
 * docker-compose.yml carries slskd's entrypoint script inline so an install is
 * that one file. The copy must equal what slskd-configure.sh renders to, and
 * compose must hand bash the script unchanged: an unescaped `$VAR` is
 * interpolated to an empty string with no error, which is how the first draft
 * of this shipped a script that wrote to "".
 */
const compose = readFileSync(COMPOSE, 'utf8');
const slskd = (parse(compose) as { services: { slskd: { entrypoint: string[] } } }).services.slskd;

describe('the inline slskd entrypoint', () => {
  it('is in sync with scripts/slskd-configure.sh', () => {
    // Stale? Run: bun scripts/slskd-entrypoint-inline.ts
    expect(currentBlock(compose)).toBe(composeBlock());
  });

  it('reaches bash as exactly the rendered script once compose unescapes it', () => {
    expect(slskd.entrypoint.slice(0, 2)).toEqual(['/bin/bash', '-c']);
    expect(slskd.entrypoint[3]).toBe('slskd-entrypoint');
    // Every `$` is doubled, so none is left for compose to interpolate.
    expect(slskd.entrypoint[2].replaceAll('$$', '')).not.toContain('$');
    expect(slskd.entrypoint[2].replaceAll('$$', '$')).toBe(inlineScript());
  });

  it('is valid bash that configures first, then execs slskd with the command args', () => {
    const script = inlineScript();
    expect(spawnSync('bash', ['-n'], { input: script }).status).toBe(0);
    expect(script.indexOf('retention')).toBeLessThan(script.indexOf('exec /usr/bin/tini'));
    expect(
      script.trimEnd().endsWith('exec /usr/bin/tini -- /entrypoint.sh /slskd/slskd "$@"'),
    ).toBe(true);
  });

  it('runs the configure step in a subshell, so its early `exit 0` cannot skip the exec', () => {
    const script = inlineScript('#!/bin/bash\necho configured\nexit 0\n').replace(
      /^exec .*$/m,
      'echo started "$@"',
    );
    const r = spawnSync('bash', ['-c', script, 'x', '--flag'], { encoding: 'utf8' });
    expect(r.stdout).toBe('configured\nstarted --flag\n');
  });

  it('stops the container when the configure step fails', () => {
    const script = inlineScript('echo bad >&2\nexit 1\n').replace(/^exec .*$/m, 'echo started');
    const r = spawnSync('bash', ['-c', script], { encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toBe('');
  });
});
