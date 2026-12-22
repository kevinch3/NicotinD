import { describe, expect, it } from 'bun:test';
import { codesignArgs } from './sign-mac.js';

const optionsForFile = () => ({ entitlements: 'build/entitlements.mac.plist' });

describe('codesignArgs', () => {
  it('signs the bundle and everything nested in it, with the app entitlements', () => {
    expect(codesignArgs({ app: 'NicotinD.app', identity: '-', optionsForFile })).toEqual([
      '--force',
      '--deep',
      '--sign',
      '-',
      '--entitlements',
      'build/entitlements.mac.plist',
      'NicotinD.app',
    ]);
  });

  it('refuses a real or missing identity rather than signing it the ad-hoc way', () => {
    for (const identity of ['Kevin Roberts (ABCDE12345)', undefined]) {
      expect(() => codesignArgs({ app: 'NicotinD.app', identity, optionsForFile })).toThrow(
        'only signs ad hoc',
      );
    }
  });

  it('refuses to sign without entitlements', () => {
    expect(() => codesignArgs({ app: 'NicotinD.app', identity: '-' })).toThrow('entitlements');
  });
});
