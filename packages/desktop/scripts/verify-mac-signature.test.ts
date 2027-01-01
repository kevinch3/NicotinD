import { describe, expect, it } from 'bun:test';
import { onlyDmg, parseCodesignDisplay, signatureProblems } from './verify-mac-signature.js';

const APP_ID = 'ar.kevinroberts.nicotind.desktop';

// The v0.8.147 dmg (#2133): Electron's own linker signature, nothing sealed.
const LINKER_SIGNED = `Executable=/Volumes/NicotinD/NicotinD.app/Contents/MacOS/NicotinD
Identifier=Electron
Format=app bundle with Mach-O thin (arm64)
CodeDirectory v=20400 size=366 flags=0x20002(adhoc,linker-signed) hashes=9+0 location=embedded
Signature=adhoc
Info.plist=not bound
TeamIdentifier=not set
Sealed Resources=none
Internal requirements=none`;

const AD_HOC = `Executable=/Volumes/NicotinD/NicotinD.app/Contents/MacOS/NicotinD
Identifier=${APP_ID}
Format=app bundle with Mach-O thin (arm64)
CodeDirectory v=20400 size=520 flags=0x2(adhoc) hashes=9+7 location=embedded
Signature=adhoc
Info.plist entries=34
TeamIdentifier=not set
Sealed Resources version=2 rules=13 files=9102
Internal requirements count=0 size=12`;

describe('signatureProblems', () => {
  const problems = (output: string) => signatureProblems(parseCodesignDisplay(output), APP_ID);

  it('accepts an ad-hoc signature that seals the bundle', () => {
    expect(problems(AD_HOC)).toEqual([]);
  });

  it('rejects the bundle v0.8.147 shipped, on all three counts', () => {
    const found = problems(LINKER_SIGNED);
    expect(found).toHaveLength(3);
    expect(found[0]).toContain('Electron');
    expect(found[1]).toContain('linker-signed');
    expect(found[2]).toContain('no sealed resources');
  });

  it('rejects an app with no signature at all', () => {
    expect(problems('NicotinD.app: code object is not signed at all')).toHaveLength(2);
  });

  it('rejects a signature whose resources are not sealed', () => {
    const output = AD_HOC.replace(/Sealed Resources.*/, 'Sealed Resources=none');
    expect(problems(output)).toHaveLength(1);
  });
});

describe('onlyDmg', () => {
  it('picks the dmg out of the release directory', () => {
    expect(onlyDmg(['latest-mac.yml', 'N-1-arm64.dmg', 'N-1-arm64.dmg.blockmap'])).toBe(
      'N-1-arm64.dmg',
    );
  });

  it('fails on an empty build and on an ambiguous one', () => {
    expect(() => onlyDmg(['latest-mac.yml'])).toThrow('found 0');
    expect(() => onlyDmg(['a.dmg', 'b.dmg'])).toThrow('found 2');
  });
});
