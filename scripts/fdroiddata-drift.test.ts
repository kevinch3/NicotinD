import { describe, expect, it } from 'bun:test';
import { bunDrift, lastBuildBunPin } from './fdroiddata-drift';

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
