# F-Droid distribution

NicotinD is AGPL-3.0-only and self-hosted, which makes F-Droid the natural store for it — and the
only install path for the TV APK that is not "enable unknown sources on your telly". This page
covers how the single build satisfies the inclusion policy, the repository we publish ourselves, and
what is still needed to get the two app entries into the main F-Droid repo. Issue #1168.

## There is no variant any more

F-Droid's [inclusion policy](https://f-droid.org/docs/Inclusion_Policy/) ruled out three things the
GitHub build used to do. All three are now fixed in the **single** build, so the release's own APKs
are the ones our F-Droid repository serves — one APK per form factor, no gradle flavours, no plugin
allowlist, no manifest overlay.

| Policy | How it is satisfied |
| --- | --- |
| Prebuilt binaries are trusted only from Debian, Maven Central, Google Maven, OSS Sonatype, OSS JFrog, JitPack and Clojars | `@capacitor/barcode-scanner`'s native lib came from OutSystems' private Azure Maven feed. #1168 removed the plugin outright rather than working around it — see mobile-app.md "The QR scanner, and why it is gone". |
| An app must not download executable binaries without opt-in consent explaining it bypasses F-Droid's checks | The self-updater **shows only for a sideload**: `getInstallerPackage` (the apk-update plugin) + `isSideloadInstaller` (`lib/apk-update.ts`), true only when Android's own package installer installed the app. Every store, tool or unknown installer hides it. |
| "All applications must have their own distinct Android Application ID" | The TV build carries `.tv` on every channel (`androidAppId`), so phone and TV are two entries. |

### Why runtime rather than a build flavour

A flavour would have meant two builds of everything forever, and it was already the reason the
release lane produced **four** APKs. Who installed the app is a fact the system will tell you, so
#1168 asks it instead — and the same binary is then correct in both channels. `REQUEST_INSTALL_PACKAGES`
stays declared because the sideloaded copy genuinely needs it.

**An allowlist, not a blocklist (#1503).** The first version hid the updater for a list of F-Droid
clients (F-Droid, F-Droid Basic, Droid-ify, Neo Store). An F-Droid reviewer pointed out that those
same clients installing through root or Shizuku report `com.android.shell` or no installer, so the
updater still appeared beside the store. `isSideloadInstaller` instead matches `*.packageinstaller`
— Android's own installer, which is what a downloaded APK *and* our `ACTION_VIEW` self-update
report (OEMs ship their own, e.g. `com.miui.packageinstaller`). Its failure mode is a device that
reports no installer for a plain sideload: it loses the button and updates from the release page or
our F-Droid repo instead. A shell too old to have `getInstallerPackage` keeps the button — it
predates F-Droid, so it can only be a sideload.

### Migration, once

A TV APK sideloaded before 0.7.x carries the old shared `applicationId`, so the suffixed build
installs **alongside** it rather than upgrading it. The stale copy has to be removed by hand. That is
the price of phone and TV finally being separate apps — which also means a TV APK can no longer be
installed over the phone one and silently swap the UI.

## Gates

- **`check:fdroid`** (CI-blocking) got much smaller in #1168: the arms that guarded the build
  flavour were **deleted rather than left passing vacuously**, which is the dead config this gate
  exists to reject. What remains are the five things still silently breakable — fastlane metadata
  outside F-Droid's byte caps in any locale; the Pages lane losing its reference to the scripts that
  build and publish the repository (nothing fails, the repository just stops moving); the release
  lane renaming or no longer producing the APKs the repository serves, which the Pages job downloads
  from the latest release **by name**; a release with **no changelog for its own versionCode**, which
  F-Droid renders as blank release notes (it happened twice before the arm existed); and the
  fdroiddata recipe drifting from the build it describes.
- **`packages/mobile/src/app-id.test.ts`** covers the `.tv` suffix, and `fdroid-repo.test.ts`
  asserts `FDROID_APPS` agrees with it — two places encode that id, and a drift would advertise an
  id no APK carries.
- **`packages/web/src/app/lib/apk-update.spec.ts`** + `update.service.spec.ts` cover the runtime
  gating, including that an unknown installer keeps the in-app updater and that the check does not
  block the initial render. Both gating tests were confirmed to fail without the fix.
- **deploy.yml** no longer assembles or verifies a separate variant — there isn't one. It publishes
  two APKs, and `check:fdroid` asserts their names still match what the Pages job downloads.

## The toolchain question — answered

This was filed as the open feasibility risk. It is not a blocker, in either direction.

**Bun is probably allowed.** The policy's prebuilt-binary clause ends: "…and compilers or build
tools **which are not included in Debian can be acceptable**. Whenever possible, Debian-packaged
dependencies should be chosen above other options." Bun is MIT-licensed FLOSS and not in Debian, so
it lands in that sentence — reviewer discretion with a stated preference for Debian-packaged
alternatives, not exclusion. Ask on the merge request rather than assuming either way.

**And the whole build works with no bun at all.** Probed on `d4311f2c` in a throwaway worktree with
its own `node_modules`, npm 10.9.8 / Node 22.23.1, start to finish:

| Step | Result |
| --- | --- |
| `npm install` as-is | **fails** — `EUNSUPPORTEDPROTOCOL: workspace:*`, on npm 10 *and* npm 12 |
| `workspace:*` → `*` in the 9 package.json entries, then `npm install --legacy-peer-deps` | 1918 packages, clean |
| `node scripts/build-changelog.ts` (the `prebuild` hook, which shells out to `bun`) | works — Node ≥ 22.18 strips types natively |
| `ng build` | clean, 8.9 s |
| `cap sync android` | plugins resolved |
| `NICOTIND_APP_ID_SUFFIX=.tv ./gradlew assembleDebug` | APK, `package="ar.kevinroberts.nicotind.tv"` |

Three things that fall out of that, all of which matter to a recipe:

- **`*` is enough**; no `file:` rewriting. npm resolves a bare `*` against the workspace. `--legacy-peer-deps`
  is needed only for a `@storybook/angular` peer range on `@angular/common` — dev tooling F-Droid
  never builds. **Not landed**: it is only needed if bun is refused, and re-verifying the bun install
  and `bun.lock` around it is its own risk. Whether bun still resolves `*` to workspace packages is
  **untested** — deliberately, to avoid drifting the shared bun store (#1088).
- **The recipe must run `cap sync`, not just gradle.** The *tracked* `capacitor.settings.gradle`
  hardcodes bun's store layout
  (`../../../node_modules/.bun/@capacitor+android@6.2.1/node_modules/@capacitor/android/capacitor`)
  plus a fixed `../../../` depth, so it is wrong for any other install layout or checkout depth.
  `cap sync` rewrote it to `../../../node_modules/@capacitor/android/capacitor` under npm. This is
  the same file that must never be committed after a local `cap update`.
- **`cap sync` also rewrites the tracked `capacitor.build.gradle`**, so an Android build under a
  non-bun install layout dirties two tracked files. Restore them; don't commit those versions.

## Store metadata

Fastlane layout, one tree per entry, both `en-US` and `es-ES` (the two locales the app itself ships):

| Entry | Tree |
| --- | --- |
| phone (`ar.kevinroberts.nicotind`) | `fastlane/metadata/android/<locale>/` — **repo root**, see below |
| TV (`ar.kevinroberts.nicotind.tv`) | `src/tv/fastlane/metadata/android/<locale>/` — **repo root**, see below |

### The phone tree lives at the repo ROOT, and it has to

fdroidserver reads listing metadata from exactly four places (2.4.5, `update.py`,
`insert_localized_app_metadata`). The two that read the app's own checkout are:

```
build/<applicationId>/fastlane/metadata/android/<locale>/
build/<applicationId>/src/<buildFlavour>/fastlane/metadata/android/<locale>/
```

`build/<applicationId>/` is the **checkout root**, and `subdir` does not move that search. Verified
by running the real globs against both layouts: `fastlane/` at the root matches, and
`packages/mobile/fastlane/` matches nothing. While the tree lived there, F-Droid would have found
**no** listing at all — not the wrong one, none — and nothing would have errored.

So `fastlane/` sits at the repo root even though `packages/mobile/` would be tidier. `FDROID_APPS`
carries the path (`fastlaneDir`, repo-root relative) so the builder, the gate and `fdroid:changelog`
all read the one place.

**Do not put descriptions in fdroiddata.** fdroiddata's fourth glob (`metadata/<applicationId>/
<locale>/`) does work, and we tried it first — a reviewer told us to take it out
([MR 49342](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/49342)), and the App Inclusion
template says the same: fdroiddata carries the **build metadata only**, and everything else is
pulled from the upstream fastlane tree so the author can maintain it without opening an MR.

### The TV entry needs a flavour, and that is not what #1168 deleted

Both apps build from this one repository, which creates two problems that share one answer.

**The root tree has no flavour gate.** fdroidserver applies `build/<appid>/fastlane/` to *every*
app checked out from this repo, then overwrites it **file by file** from
`src/<flavour>/fastlane/` (`sorted()` puts `fastlane` before `src`; later reads win). So the TV
entry inherits the phone's listing for every file the TV tree does not also have — silently, with
nothing to read as an error. `check:fdroid` therefore requires the TV tree to be a **superset** of
the root one.

**`src/<flavour>/fastlane` is read only when the recipe's `gradle:` names that flavour** — and that
same name is what fdroidserver passes to `assemble<Flavour>Release`. So the flavour is not optional
packaging; it is the key to the listing.

It also solves a second blocker. The `.tv` suffix used to come from `NICOTIND_APP_ID_SUFFIX`, which
our CI sets and **F-Droid's buildserver has no way to set** — a TV entry there would have built the
phone's application id. `productFlavors { tv { applicationIdSuffix ".tv" } }` supplies it from
gradle instead, verified by building: `assembleTvRelease` with no environment at all badges
`ar.kevinroberts.nicotind.tv`.

The flavours carry **no code, resources or dependencies** — what differs between the two APKs is the
web bundle `cap sync` copied into `assets/`, which no gradle variant can change. That is why this is
not a reversal of #1168: what that removed was a *distribution* flavour with its own plugin list and
manifest overlay. These two are an application-id carrier and a metadata path.

One consequence with teeth: **a bare `./gradlew assembleRelease` now builds both flavours from
whatever bundle is in `assets/`**, so the TV APK would ship the phone UI under the TV id and nothing
would fail. `check:fdroid` forbids it in `deploy.yml`.

Run `fdroid rewritemeta <applicationId>` on the recipe before submitting — it canonicalises key order
and strips comments, so the copy in fdroiddata will not match ours byte-for-byte. That is expected;
ours keeps the comments because they explain the toolchain pins to the next reader.

Both descriptions state plainly that there is no QR pairing, that the in-app updater hides itself on
a store install, and that `REQUEST_INSTALL_PACKAGES` is nonetheless declared. A listing that
contradicts the manifest it ships with is what gets a submission bounced.

**Changelogs** are named by `versionCode`, not semver — that is how F-Droid pairs a changelog with a
build. `bun run --filter @nicotind/mobile fdroid:changelog` derives the name from `androidVersion()`,
the same function CI feeds to gradle, so a changelog cannot be filed under a code no APK was built
with. It reduces the generated `CHANGELOG.md` section to plain bullets inside the 500-byte cap,
dropping whole entries and saying how many rather than cutting mid-URL. The cap is counted in UTF-8
**bytes** (`utf8Bytes`), the unit `check:fdroid` measures. It used to count JS string length, and
the `•` each entry starts with is one character but three bytes, so a note of many short entries
came out at 517 bytes and would have failed the gate on its own release commit.

**It runs inside `bun run release`** — `.versionrc.json`'s `postchangelog` hook, which fires after
`CHANGELOG.md` is written and before the release commit, so the changelog lands *in* the bump commit
and every tag is self-consistent. `commitAll: true` is what lets it: without it
commit-and-tag-version commits an explicit path list (`git commit <bumpFiles> <CHANGELOG.md>`) and
anything else staged is dropped on the floor.

This was a manual step until 0.8.4, and the manual step was skipped every time: 0.8.2 shipped with
only a `6056` changelog, 0.8.3 with only `8002`, 0.8.4 with none of its own — all three would have
published blank release notes. `check:fdroid` now fails on a missing changelog for the current
version, which turned the old advice ("run it after `bun run release`") into a gate that reddened
master on every release until someone remembered. Automating the step was the fix; the gate alone
just moved the cost.

**The release job runs `check:fdroid` on the release commit before pushing it** (`release.yml`), and
removes the local tag and fails if it does not pass. The generated changelogs are the one file class
only that commit produces, and CI does not re-run on `chore(release)` pushes
([releasing.md](releasing.md)), so this is the only place they are checked — and it now happens
before the tag exists anywhere, not after it has shipped.

One consequence worth knowing: `commitAll` commits the **index**, not the working tree, so unstaged
churn (`packages/web/public/changelog.json`, regenerated by any web build) stays out. Anything you
had *staged* before running `release` would be swept into the release commit.

**Screenshots are deliberately absent**, and both `images/README.md` files say why at the point of
use. The fixture-based Playwright harness has exactly one album — "E2E Test Album", noise cover —
which is right for the README and wrong for a store listing, where it reads as an empty app. A real
capture needs a live library (`playwright.live-screens.config.ts` is the hook) plus a spec that does
not navigate by fixture name; the TV entry additionally needs the `tv` bundle, since that UI is a
build-time route fork. F-Droid does not require screenshots, so this does not block submission.

`check:fdroid` validates every locale's title/short_description/full_description against F-Droid's
byte caps and every changelog's name and size — **byte** length, because the accented Spanish copy is
multi-byte and a character-counted cap would pass text the store cuts.

## Submitting to the main repo

Two merge requests to [`fdroiddata`](https://gitlab.com/fdroid/fdroiddata), one per application id,
**phone first** — a leanback-only second app from the same repository is the unusual half, and it is
worth learning what the reviewer wants from the ordinary one first.

The build recipe lives at **`packages/mobile/fdroiddata/ar.kevinroberts.nicotind.yml`**, in this
repository rather than only in a fork, so it is reviewed alongside the code it builds and
`check:fdroid` can hold it to that code. To submit: fork `fdroiddata`, branch
`ar.kevinroberts.nicotind`, copy the file to `metadata/ar.kevinroberts.nicotind.yml`, commit as
`New App: ar.kevinroberts.nicotind`, open the MR.

A merge request carries the **build metadata only** — one file:

```
metadata/ar.kevinroberts.nicotind.yml          # after `fdroid rewritemeta`
```

Descriptions, changelogs and images are pulled from this repo's root `fastlane/` tree, not committed
to fdroiddata (see "Store metadata"). We got that wrong on the first attempt and were corrected.

`fdroid lint ar.kevinroberts.nicotind` passes clean on fdroidserver 2.4.5 against fdroiddata's own
config — lint it there, not against a stub config, because a stub has no category list and reports a
valid category as invalid.

**The recipe's whole build was run for real** (2026-09-18) from a clean clone with no `node_modules`:
`bun install --frozen-lockfile` → web build → `cap sync android` → `assemblePhoneRelease` with **no
environment set**, producing `versionCode='8001' versionName='0.8.1'` and **0** class definitions
matching ML Kit, GMS, Firebase, osbarcode or OutSystems out of 5226. `fdroid build` itself was not
used: it locks the root account, because it assumes a disposable buildserver VM.

### The buildserver's node is too old for Angular

Found by F-Droid's own CI on the first real `fdroid build` (2026-09-19), not by anything here:

```
Node.js version v24.3.0 detected.
The Angular CLI requires a minimum Node.js version of v22.22.3 or v24.15.0 or v26.0.0.
```

bun installs fine and runs the workspace scripts, but `ng` is executed by the **system node**, so
the bun pin never covered this. The recipe then installed node too — the `.nvmrc` version from
nodejs.org, checksummed against its `SHASUMS256.txt`. That download is gone since 2026-10-09; see
[Toolchain from Debian and npm](#toolchain-from-debian-and-npm).

**Use the `.tar.gz`, not the `.tar.xz`.** The next run got as far as `/tmp/node.tar.gz: OK` and then
died on `tar (child): xz: Cannot exec: No such file or directory` — the buildserver has no xz. Both
formats are published with checksums, and gzip is one fewer thing to have to install. The gate
deliberately does not pin the extension: that is packaging, not the thing worth protecting.

Worth generalising: every build input F-Droid supplies is one we do not control and never test
against, and a mismatch fails only there — which is why each one is gated.

### `bunx` needs its own symlink

Third failure in the same job, after the web build had already succeeded:

```
bash: line 1: bunx: command not found
```

The bun release **zip contains only the `bun` binary**. `bunx` is a separate name on `PATH` that
bun's own installer creates as a symlink to that same binary — bun dispatches on `argv[0]`. Our
sudo block linked `bun` and not `bunx`, so the prebuild died three commands later, which reads like
a Capacitor problem rather than a `PATH` one. Moot since bun comes from npm, whose package ships
`bunx` as its own bin.

### Toolchain from Debian and npm

F-Droid's reviewer asked for node from Debian (MR 49342, 2026-10-09), and that is fdroiddata's house
pattern: of its recipes, ~650 build entries add forky and `apt-get install -y -t forky npm`, and the
merged bun apps install bun with `npm -g install bun@<version>`. So the recipe downloads nothing by
hand any more:

```yaml
sudo:
  - echo "deb https://deb.debian.org/debian forky main" > /etc/apt/sources.list.d/forky.list
  - apt-get update
  - apt-get install -y -t forky npm
  - npm -g install --allow-scripts=bun bun@1.4.5
```

- **Forky, not trixie.** The buildserver image is `buildserver-trixie`, whose `nodejs` is 20.19 —
  below Angular's floor. Forky had 24.21.0 (2026-10-09); there is no trixie backport.
- **Node's patch level is not pinned, and does not need to be.** Our CI builds with `.nvmrc`
  (24.24.0), F-Droid with whatever forky carries. Measured on `v0.8.109` with
  `SOURCE_DATE_EPOCH` fixed: the web bundle built under node 24.19.0 and 24.21.0 is byte-identical,
  all 149 files, and so is the v0.8.148 tree's under 24.19.0 and 24.24.0 (157 files) — node runs `ng`, and esbuild, not node, emits the bundle. A forky jump to node 26
  stays inside Angular's accepted range. If a future comparison fails on `assets/public/`, a node
  change is the first suspect.
- **bun stays pinned** to CI's `BUN_VERSION`: it resolves `bun.lock` and runs the scripts. The npm
  package is the same release; its postinstall takes the binary from `@oven/bun-linux-x64` on the npm
  registry, which is why the install needs `--allow-scripts=bun`.
- **`UpdateCheckMode: Tags ^v[0-9.]+$`.** The four releases #1493 broke left `untagged-…` tags on
  GitHub; the pattern keeps checkupdates on release tags whether or not those are deleted.

`check:fdroid` holds all four: forky npm, `bun@<BUN_VERSION>` from npm, no `curl`/`wget` outside a
comment, and the tag pattern.

### The source scanner rejects what `bun install` leaves behind

Fourth failure, and the first that is not a toolchain assumption — every recipe command succeeded,
including `cap sync`:

```
ERROR: Found binary at node_modules/.bun/@esbuild+linux-x64@0.27.3/…/bin/esbuild
ERROR: Found Java JAR file at node_modules/.bun/@trapezedev+gradle-parse@7.1.3/…/groovy-3.0.9.jar
ERROR: Could not build app ar.kevinroberts.nicotind.tv: Can't build due to 22 errors while scanning
```

`fdroid build` runs `scanner.scan_source()` **between prebuild and gradle** (`build.py`: after
`prepare_source`, before the assemble), and any binary, JAR, shared library, wasm module or archive
in the tree is an error. All 22 were under `node_modules/`: three esbuild binaries, two wasm
modules, the capacitor CLI's nine template tarballs, trapeze's three groovy/json JARs, two libvips
shared libraries, and `ffmpeg-static`. The fix is one line per recipe:

```yaml
    scandelete:
      - node_modules
```

Three things in `scanner.py` decide that shape, and all three are worth knowing before touching it:

- **`scandelete` deletes the flagged file, not the path.** `removeproblem()` calls `os.remove()` on
  the individual file the scan objected to — never `rmtree`. That is what makes a broad entry safe
  here: the capacitor plugin projects gradle actually builds from live *inside* `node_modules`
  (`capacitor.settings.gradle` points `projectDir` at `node_modules/.bun/@capacitor+android@…`), and
  a tree-wide delete would take them with it.
- **An entry that matches nothing is itself an error** (`count += 1`, "Unused scandelete path").
  So the version-pinned form — `node_modules/.bun/@esbuild+linux-x64@0.27.3` — is a time bomb: it
  fails the build the day that dependency bumps, *because it stopped matching*. One broad entry is
  the only self-maintaining form.
- **`scanignore` wins over `scandelete`** (`handleproblem` tests it first). If a plugin's own
  `build.gradle` were ever flagged — an unknown maven repo, say — `scandelete` would delete it and
  gradle would fail on a missing project. That is why the React Native recipes in fdroiddata pair a
  broad `scandelete: node_modules/` with a `scanignore` list of plugin `build.gradle` paths. We need
  no such list today: none of the six gradle-referenced plugin subtrees contains a flagged file.
  Re-check that if a plugin is added — the failure is a deleted build file, not a scan error.
  `@capacitor/haptics` (#1376) was checked by reading its tree: Java, a manifest and a `build.gradle`
  with the same repository block as the other `@capacitor/*` plugins, no binaries. It first shipped in
  `v0.8.96`; `v0.8.109` and `v0.8.111`, both carrying it, reproduced (see *Reproducible builds*).

Verified by running fdroidserver's own `scan_source()` against this checkout, and by intersecting
the flagged set with every `node_modules` path the gradle build references. (Locally that scan also
flags `android/app/build/` and `.gradle/` artifacts, and a stale `@capacitor/barcode-scanner` the
lockfile no longer installs — a fresh clone has none of them, which is why F-Droid's number is 22
and this machine's is four digits.)

### The JDK that runs gradle decides what is in `classes.dex`

Fifth failure, and the one the whole reproducible-build decision rested on. The build now completes;
F-Droid rebuilds it and compares:

```
Unexpected diff output:
  assets/dexopt/baseline.prof  differ
  assets/dexopt/baseline.profm differ
  classes.dex                  differ
```

Three entries out of 658. Everything else — every web asset, `resources.arsc`, `AndroidManifest.xml`
— byte-identical, so the `ngsw.json` pin and `dependenciesInfo` both held.

Parsing the two dex headers, ours carries **exactly one extra class**:
`com.getcapacitor.plugin.util.HttpRequestHandler$1`, javac's synthetic holder for an enum switch
(`$SwitchMap$…$ResponseType`). The two baseline profiles index into the dex, so they are
consequences of that one class, not separate causes.

**Our CI built on JDK 17; fdroiddata's CI builds every app on JDK 21** (`apt-get install -y
openjdk-21-jdk-headless` + `update-alternatives --set java`, in their pipeline, not per app).

Measured rather than assumed, because the obvious test says the opposite: **standalone `javac` 21
emits that switch map exactly like `javac` 17**, at every `--release` level. It is the full AGP/D8
pipeline that diverges. Four `assembleTvRelease` builds settle it:

| build | `class_defs` | switch map |
| --- | --- | --- |
| ours published (CI, JDK 17) | 5226 | yes |
| F-Droid (Debian OpenJDK 21.0.12) | 5225 | no |
| local, JDK 17 | 5226 | yes |
| local, JDK 21 (Temurin 21.0.5) | 5225 | no |

And the local Temurin 21 build's `classes.dex` is **byte-identical** to F-Droid's Debian 21 one
(`a33f9db1…`) — so the major version is the entire story, independent of vendor and patch release.

`deploy.yml` therefore builds on 21, which Capacitor 8 also requires, and which the
reference binary has to match. Gated against fdroiddata's number, because the failure mode is a
green release here and a refused rebuild there, one release later.

**The general rule this settles:** with `Binaries:` + `AllowedAPKSigningKeys:`, our release toolchain
is no longer ours to choose. It has to track F-Droid's, and every part of it that can change the
output needs a gate — `bun`, `node`, and now the JDK.

### Every one of these was invisible from here

Node too old, no `xz`, no `bunx`, the scanner, then the JDK — five round-trips, and the first three were
assumptions about a machine we do not have. Local verification cannot catch those: this repo's own
`bun` install ships `bunx`, this machine has `xz`, and our Node is the version `.nvmrc` pins. The
scanner one was different in kind — it is a *policy* check, reproducible here, and it was findable
in advance by reading `scanner.py`. The gates exist so the *next* drift is caught here instead, but
the first discovery of each will always be F-Droid's CI. Budget for that rather than treating a red
pipeline there as a surprise.

### `checkupdates` fails on a stale seed, which is not a defect

The job reads our tags and proposes the metadata it thinks is current:

```
-CurrentVersion: 0.8.8
+CurrentVersionCode: 8010
```

It exits non-zero when the committed metadata is behind. Because the seed is deliberately ungated
(F-Droid owns those fields once the app is in), it goes stale with every release while a merge
request is open. Bump it to the current tag when the reviewer next looks; do not add a gate that
would redden master on every release.

### Recipe conventions the reviewer asked for

Both raised on [MR 49342](https://gitlab.com/fdroid/fdroiddata/-/merge_requests/49342), both now
gated by `check:fdroid` — a recipe that breaks either still *builds*, it just stops being
reviewable, which is exactly the kind of thing no local check would otherwise catch.

- **One command per list entry; never `&&` or `;` inside one.** Verified against fdroidserver
  rather than taken on faith: `sudo:` and `prebuild:` are each `'; '.join(…)`-ed and run under
  `bash -e -u -o pipefail`, so separate entries already abort on failure, and a bare `cd` already
  persists into the entries after it. Chaining buys nothing and costs a readable diff.
- **`commit:` is a full 40-character hash, never a tag.** A tag can be moved or deleted after the
  build is reviewed, so it does not identify what was audited. Our `AutoUpdateMode: Version` seed
  therefore carries a hash; F-Droid fills later entries in itself.

### What the recipe has to do that a normal Android app does not

- **Install bun.** Pinned to the same version `deploy.yml` builds with, downloaded from its GitHub
  release and **sha256-verified** — an unverified binary download is the thing the inclusion policy
  is most pointed about. `check:fdroid` fails if the pin drifts from `BUN_VERSION` or the checksum
  step disappears. The bun-free npm path above is the fallback if a reviewer objects; offer it
  rather than arguing.
- **Run `cap sync android` before gradle.** Not optional: the *tracked*
  `capacitor.settings.gradle` hardcodes bun's store layout, so gradle in a fresh checkout resolves
  plugin paths that do not exist. Also gated.
- **Nothing for the version.** `build.gradle` reads the monorepo `package.json` itself, so a
  checkout builds the right `versionCode` with no environment at all. It did not use to — the
  fallback was `versionCode 1`, and an APK that lies about its version cannot be updated by any
  store.

### Two things a reviewer will raise

- **`REQUEST_INSTALL_PACKAGES`.** The single build declares it, and F-Droid will never use it. The
  control that needs it hides itself on a store-managed install (above), but the *permission* is
  still in the manifest, and the store listing now says so in as many words rather than claiming the
  permission was removed. If the reviewer wants it gone, that means a manifest-stripping build step —
  possible, but it re-introduces a variant, which is what #1168 deleted.
- **Signing — decided once, and it cannot be revisited.** The App Inclusion template is explicit:
  "if you don't enable reproducible build then the apk will be signed with our key so you can't
  enable it later." So **reproducible builds are enabled** (owner's call, 2026-09-18, after an
  earlier note here wrongly said this could be deferred). F-Droid verifies its build byte-matches
  ours and publishes **our** signature, which means a GitHub sideloader upgrades in place instead of
  uninstalling and losing app data, and users can move between channels.

  Two fields carry it: `Binaries:` (the release asset URL, `%v`-templated) and
  `AllowedAPKSigningKeys:` (the release keystore's SHA-256 cert digest,
  `5bf701a0…557d6bea`, read off the published `NicotinD-0.8.3.apk` with `apksigner verify
  --print-certs`). If the build is not byte-identical, F-Droid reports it rather than silently
  publishing its own signature — that is the point of the field.

## Auto-update needs a version F-Droid can read

`UpdateCheckMode: Tags` + `AutoUpdateMode: Version` means fdroidserver watches our tags and adds
build entries itself. To do that it **greps `build.gradle`** (`common.py`'s `vcsearch_g`/`vnsearch_g`)
— it never runs gradle. Our file used to compute the version from `package.json` in Groovy, which
those regexes read as *no version*, so F-Droid would have stopped seeing releases with nothing going
red on our side.

So the file carries literals, written by `bun run release`. Two consequences worth knowing:

- **A match inside a comment counts.** fdroidserver greps; it cannot tell code from prose. A stray
  `versionCode 1` in an example would decide our published version. `applyAndroidVersion` and
  `build-gradle.test.ts` both refuse more than one match, comments included.
- **A stale literal is invisible.** The build succeeds and the APK installs; it just claims the
  wrong version. The drift test against `package.json` is the only thing that notices.

## Reproducible builds

Enabling the fields above was a promise the build could not keep. Measured, not assumed.

### What F-Droid actually checks

`fdroid verify` runs `apksigcopier.do_copy(ours, theirs, exclude=exclude_meta)` — grafting our
signature onto their own rebuild — then `apksigner verify`. That passes only when the two archives
are byte-identical apart from the signature. `apksigcopier` is vendored inside fdroidserver with no
CLI, so the exact check is runnable locally:

```bash
~/.local/share/pipx/venvs/fdroidserver/bin/python -c \
  "from fdroidserver import apksigcopier as a; a.do_copy('published.apk','rebuilt-unsigned.apk','out.apk', exclude=a.exclude_meta)"
apksigner verify --verbose out.apk
```

It answers *whether*, never *where*, so `bun run packages/mobile/scripts/apk-diff.ts <published>
<rebuilt>` exists to name the entry — it hashes every zip entry, ignores exactly the files
apksigcopier ignores, and prints the denominator ("658 entries: 658 compared, 0 signature entries
ignored") so a pass cannot be an empty comparison.

Our APKs carry **no** JAR signature files: minSdk 26 means AGP signs with v2/v3 only, so `0 ignored`
is the honest count rather than a bug.

### The one thing that was not deterministic

Measured on `v0.8.5`, published APK vs a clean-clone rebuild: **of 658 entries, exactly one
differed** — `assets/public/ngsw.json`. Angular's service-worker manifest carries
`timestamp: Date.now()`, and `cap sync` copies the whole web bundle into the APK.

`packages/web/scripts/pin-ngsw-timestamp.ts` (`pinManifestTimestamp`) rewrites it, wired as the web
package's **`postbuild`** so every consumer gets it without knowing — CI, Docker, desktop packaging,
both e2e lanes, and F-Droid's recipe, which invokes the same package script. The value comes from
`SOURCE_DATE_EPOCH` when set, else `git log -1 --format=%ct`, else the 1980 zip epoch AGP already
stamps on every entry; `deploy.yml` exports the same `git log -1 --format=%ct` that fdroidserver
uses (`common.py`), so both builds derive it identically without coordinating.

It is behaviour-neutral for the PWA: `ngsw-worker.js` reads `timestamp` only under
`applicationMaxAge`, which `ngsw-config.json` does not set.

`dependenciesInfo { includeInApk false }` is off in `build.gradle` for the same reason — AGP
otherwise embeds an encrypted, Google-readable dependency blob in the signing block, which is the
wrong thing to carry into a byte comparison. `minifyEnabled true` since F-Droid's reviewer asked
for R8 on MR 49342 (its scanner reports "APK has no R8 Marker" otherwise). R8's output is fixed by
the AGP version, so the rebuild comparison tracks it like the JDK: two clean `assembleTvRelease`
builds on JDK 21 were byte-identical (APK 4.4 MB → 2.3 MB), the `~~R8` marker is present, and an
APK on the TV emulator boots and loads the bundle. Capacitor's consumer rules keep every `Plugin`
subclass; `proguard-rules.pro` adds the one thing they omit, `@JavascriptInterface` methods (the
WebView bridge — a build is green without it and the app never reaches native code). Playback and
the media session were **not** exercised on the R8 build: they need a server. Measured on `v0.8.109`,
the first R8 release and the recipes' seed: both APKs rebuilt from the recipe (node 24.19.0,
bun 1.3.14, JDK 21) are sha256-identical to the published ones once `apksigcopier copy` carries the
signature over. `v0.8.111`, the first release with Debian's node in the recipe, passed F-Droid's own
comparison on both MRs ("compared built binary to supplied reference binary successfully").

`check:fdroid` guards all of it, because every one of these fails **silently** — the build stays
green and only F-Droid's next rebuild notices.

### A Bun bump needs an fdroiddata MR in the same release

`check:fdroid` holds the **in-repo** recipe to `BUN_VERSION`, but F-Droid never reads that copy.
`AutoUpdateMode: Version` builds each new tag from fdroiddata's **previous** build block, so a
toolchain pin changed here reaches F-Droid only through a merge request to fdroiddata.

#2086 moved the release build to Bun 1.4.5 in v0.8.141. checkupdates built 8141 with the 8140 block's
`bun@1.3.14` and failed the reference comparison (#2103). The Bun version reaches the APK, unlike
node's patch level: at the same commit, Bun 1.3.14 produces different JS chunk names and a reordered
`3rdpartylicenses.txt`, while Bun 1.4.5 reproduces the published `assets/public/` byte for byte, for
phone and TV.

So when `BUN_VERSION` changes, open an fdroiddata MR at the first release that carries it, for
**both** apps. It adds that release's build block with the new `bun@` pin and bumps
`CurrentVersion`/`CurrentVersionCode`. The bot copies the corrected block forward from then on.
Verify it before pushing by building the web bundle at the release commit under the new Bun
(`SOURCE_DATE_EPOCH=$(git log -1 --format=%ct)`, plain and `--configuration tv`) and diffing it
against `assets/public/` unzipped from each published APK.

Nothing used to say the MR was missing until F-Droid's build failed a day later. So after every
release, `pages.yml`'s `fdroiddata-drift` job runs `scripts/fdroiddata-drift.ts`. It reads the
`bun@` pin from the last build block of each app on fdroiddata master and compares it with
`BUN_VERSION`. A mismatch opens (or comments on) one issue, "fdroiddata builds with a different
Bun than the release", which closes itself after the first release once fdroiddata matches. If
fdroiddata can't be read, or the script fails, the job changes nothing. `check:fdroid` fails if the job stops running
the script.

### CI on a fdroiddata fork

The template says it outright: "F-Droid CI runners are under GitLab's FOSS program, so there's no
need for you to pay for any CI time. If Gitlab starts asking for phone numbers or credit cards don't
submit anything, just leave a note in the MR so we know we need to trigger the CI." Our fork's first
pipeline failed instantly with **zero jobs created** — no runner, not a metadata error. Leave a note;
do not verify a payment method to make the badge green.

Still open: **screenshots**, and the **TV entry's metadata path** (above).

## Our own F-Droid repository

Shipped first, before `fdroiddata` (decided 2026-09-16). Users add:

```
https://kevinch3.github.io/NicotinD/fdroid/repo
```

It serves the release's **own** APKs — the same files attached to the GitHub Release. There is
nothing to keep apart: the self-updater that would otherwise fight the F-Droid client for the same
install hides itself at runtime on a store-managed install (see the policy table above).

### How it is built

`scripts/build-fdroid-repo.ts` assembles a directory `fdroid update` (fdroidserver) can sign, from
the release's F-Droid APKs; `.github/workflows/pages.yml` publishes it. `config.yml` and each
`metadata/<applicationId>.yml` are **generated** (`fdroid-repo.ts`) rather than committed — the repo
URL, app ids and current version all come from things the repo already knows.

**A failed publish opens an issue.** The site is left as it was, so clients stay on the previous
release with nothing visible to them, and a red run on a `workflow_run` trigger notifies nobody. The
`notify` job opens one "F-Droid repository publish failed" issue (or comments on the open one) and
closes it on the next successful publish. It is a separate job, so `issues: write` is never held next
to the signing key. A transient failure (on 2026-11-11, the artifact service answered HTML for
10 minutes) is fixed with `gh workflow run pages.yml --ref master`.

It publishes **only the current release**, which is what keeps it stateless: an F-Droid repository is
valid with one version per app, so there is no history to carry between runs and re-running a release
reproduces the same repository. The trade-off is no downgrades.

### Four things that cost time, so they are written down

- **`fdroid update --create-metadata` breaks the two entries.** It invents a metadata file whose
  `Name` — the APK's own label, `NicotinD` for both — **outranks** the fastlane `title.txt`. Verified:
  the TV entry came out named "NicotinD", with `Categories: [fdtest]` taken from the working
  directory's name. Generating the `.yml` ourselves is what keeps the entries distinguishable.
- **`repo_icon` is a path relative to fdroid's working directory**, and fdroid copies it into
  `repo/icons/` itself. The warning misleads: it says `repo_icon "repo/icons/icon.png" does not
  exist` while the check is on the *source* (`update.py`'s `if os.path.exists(repo_icon)`). Putting
  a PNG in `repo/` instead gets it published as an app file with no metadata.
- **Per-version changelogs do not appear in a binary-only repo.** `whatsNew` is attached to a
  `Builds` entry (`update.py` matches `build["versionCode"] == versionCode`), and only apps
  fdroidserver builds from source have those. The `<versionCode>.txt` files stay correct for the
  fdroiddata submission; do not chase this in our own repo.
- **`fdroid update` exits 0 after skipping an APK it could not read.** The builder therefore parses
  the generated `index-v2.json` and fails unless *both* application ids are present — the index is
  the only honest confirmation that both entries published.

### The signing key

A **dedicated** keystore, not the app release key, so app-signing identity and repository identity
stay independent: `FDROID_REPO_KEYSTORE_BASE64`, `FDROID_REPO_KEYSTORE_PASSWORD`,
`FDROID_REPO_KEY_ALIAS`. RSA 4096, PKCS12, generated 2026-09-16.

**Losing it changes the repository's identity**, and every user who added the repo has to remove and
re-add it — so it belongs in durable backup, not only in Actions secrets. The workflow decodes it to
`$RUNNER_TEMP`, `chmod 600`, and `shred -u`s it afterwards; the builder deletes both the keystore
copy and the password-bearing `config.yml` from its output directory before anything is published.

Absent the secret the F-Droid half is **skipped, not failed** — the catalog still publishes, the same
shape as deploy.yml's keystore handling. The landing page then omits the repository section rather
than advertising one that is not there.

### Two guards the publishing lane needs, and why

That "skip, not fail" degradation is right while bootstrapping and **destructive once a repository is
live**, because one Pages deployment replaces the *entire* site. A `site/` built without
`fdroid/repo` does not leave the published repository alone — it removes it, and every client that
added the repository then gets 404s on the index and silently stops seeing updates. Nothing fails to
say so.

So the lane distinguishes the two cases by asking the live site, which is the only thing that knows:

- **`Refuse to publish a site that would remove a live repository`** — if this run built no
  repository but one answers 200, the job fails instead of deploying. Verified against the real site
  in all three states: built (passes), none built with one live (fails), neither (passes, bootstrap).
- **Only published releases are read.** The APKs come from
  `gh release list --exclude-drafts`, and `publish-release` publishes only once both APKs are on the
  draft. So a run that failed *before* attaching them leaves a draft this lane cannot see. The
  trigger runs on **every** completed Build & Deploy: a run that failed only in a desktop job has
  published its APKs. The old `conclusion == 'success'` guard predates drafts (#1184 vs #1454),
  added nothing to them, and froze the repository on v0.8.122 (#1631).

`check:fdroid` asserts both, and fails if the `success` guard comes back.

## Migration note

An F-Droid TV install is package `…nicotind.tv` and lands *alongside* a sideloaded TV APK rather
than upgrading it. That is correct for two distribution channels — the sideload APK keeps the bare
id, so no existing install is disturbed — but it needs saying in the release notes.
