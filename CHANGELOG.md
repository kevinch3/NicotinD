# Changelog

All notable changes to this project will be documented in this file. See [commit-and-tag-version](https://github.com/absolute-version/commit-and-tag-version) for commit guidelines.

## [0.8.149](https://github.com/kevinch3/NicotinD/compare/v0.8.148...v0.8.149) (2026-12-23)

### Bug Fixes

* **deps:** bump Lidarr to 3.1.6 and refresh the container base images ([#2144](https://github.com/kevinch3/NicotinD/issues/2144)) ([5bc2c17](https://github.com/kevinch3/NicotinD/commit/5bc2c1714c7456158990eedc638c3272d03f490e))
* **deps:** bump music-metadata to 13.6.2 ([#2143](https://github.com/kevinch3/NicotinD/issues/2143)) ([f6d9e43](https://github.com/kevinch3/NicotinD/commit/f6d9e439a591d2cdbede1378f94abeb3d3c08ddd))
* **deps:** bump Sentry, jose and the Hono OpenAPI packages ([#2141](https://github.com/kevinch3/NicotinD/issues/2141)) ([7c1d46c](https://github.com/kevinch3/NicotinD/commit/7c1d46caebedc17c1fdf419414d594017f0cbbd5))
* **deps:** move Angular to 22.3.4 in lockstep ([#2138](https://github.com/kevinch3/NicotinD/issues/2138)) ([a8f31a5](https://github.com/kevinch3/NicotinD/commit/a8f31a5b3d040825adfe6b1d6177d9508ec2f7ab))
* **deps:** move Hono to 5 ([#2147](https://github.com/kevinch3/NicotinD/issues/2147)) ([b6a84e1](https://github.com/kevinch3/NicotinD/commit/b6a84e19d3fd40954512cfe2b026361da4f0cd60))
* **deps:** take the Bun adapter from @hono/bun ([#2145](https://github.com/kevinch3/NicotinD/issues/2145)) ([b19663b](https://github.com/kevinch3/NicotinD/commit/b19663b7eb8039434adb54cba10f8d0d59671998))

## [0.8.148](https://github.com/kevinch3/NicotinD/compare/v0.8.147...v0.8.148) (2026-12-21)

### Bug Fixes

* **desktop:** ship a semver without the range-parsing ReDoS ([#2132](https://github.com/kevinch3/NicotinD/issues/2132)) ([6f6a749](https://github.com/kevinch3/NicotinD/commit/6f6a74915efb42ddd0dc580d15e51ac1d6a3289a))

## [0.8.147](https://github.com/kevinch3/NicotinD/compare/v0.8.146...v0.8.147) (2026-12-09)

### Bug Fixes

* **library:** one download lands as one album when a track credits a collaborator ([#2118](https://github.com/kevinch3/NicotinD/issues/2118)) ([7fefb01](https://github.com/kevinch3/NicotinD/commit/7fefb012d8c31aa7963fa9f11473cf016255fe3b)), references [#1866](https://github.com/kevinch3/NicotinD/issues/1866)

## [0.8.146](https://github.com/kevinch3/NicotinD/compare/v0.8.145...v0.8.146) (2026-12-08)

### Features

* **get:** discover new artists from your taste ([#2122](https://github.com/kevinch3/NicotinD/issues/2122)) ([c654bdf](https://github.com/kevinch3/NicotinD/commit/c654bdf124c493e0b92f84a4c2dd69263767b4ac)), references [#2117](https://github.com/kevinch3/NicotinD/issues/2117)

### Bug Fixes

* **ci:** name the Pages artifact per run attempt so a re-run can deploy ([#2116](https://github.com/kevinch3/NicotinD/issues/2116)) ([307818b](https://github.com/kevinch3/NicotinD/commit/307818b0a783873a5896711ff40f4660fd9bc08e))

## [0.8.145](https://github.com/kevinch3/NicotinD/compare/v0.8.144...v0.8.145) (2026-12-06)

### Bug Fixes

* **ci:** recover a release from runner and download hiccups unattended ([#2112](https://github.com/kevinch3/NicotinD/issues/2112)) ([9cd6dcd](https://github.com/kevinch3/NicotinD/commit/9cd6dcd8239711e30a02bee5c8c7cc5ebe1b2f97))
* **web:** put each control's visible text in its accessible name ([#2113](https://github.com/kevinch3/NicotinD/issues/2113)) ([981174f](https://github.com/kevinch3/NicotinD/commit/981174fcdf32895e82f1e03628ae69a3df5045aa))

## [0.8.144](https://github.com/kevinch3/NicotinD/compare/v0.8.143...v0.8.144) (2026-12-05)

### Bug Fixes

* **web:** lowering the offline storage limit trims auto-saved tracks to it ([#2079](https://github.com/kevinch3/NicotinD/issues/2079)) ([0aefe91](https://github.com/kevinch3/NicotinD/commit/0aefe913026b6d0c2ce59150d4b7d6ca63945aad)), closes [#2078](https://github.com/kevinch3/NicotinD/issues/2078)

## [0.8.143](https://github.com/kevinch3/NicotinD/compare/v0.8.142...v0.8.143) (2026-12-03)

### Bug Fixes

* **deps:** move to music-metadata 13 and migrate every renamed tag read ([#2110](https://github.com/kevinch3/NicotinD/issues/2110)) ([bc1d3c5](https://github.com/kevinch3/NicotinD/commit/bc1d3c5fbd09dcb1eee2292f99309672df39da9d))
* **fdroid:** open an issue when fdroiddata builds with a different Bun than the release ([#2107](https://github.com/kevinch3/NicotinD/issues/2107)) ([b41ee8d](https://github.com/kevinch3/NicotinD/commit/b41ee8d528fe44db1d734d2b90d74e4926309a11))

## [0.8.142](https://github.com/kevinch3/NicotinD/compare/v0.8.141...v0.8.142) (2026-12-02)

### Features

* **deploy:** install from docker-compose.yml alone, with no clone ([#2100](https://github.com/kevinch3/NicotinD/issues/2100)) ([dc3b42e](https://github.com/kevinch3/NicotinD/commit/dc3b42e295a09d40eadcec411bc63452b2d8393a))

### Bug Fixes

* **deploy:** a fresh install's slskd starts, instead of crash-looping ([#2102](https://github.com/kevinch3/NicotinD/issues/2102)) ([e04fead](https://github.com/kevinch3/NicotinD/commit/e04feada30c1cbed9f54563ee966c989cc843ad1)), references [#1019](https://github.com/kevinch3/NicotinD/issues/1019)
* **deploy:** make slskd's wait on slskd-init optional, so the prod host deploys again ([#2105](https://github.com/kevinch3/NicotinD/issues/2105)) ([2b800d7](https://github.com/kevinch3/NicotinD/commit/2b800d71771fbc1a2c6206c40b94d7dad8fd5377))

## [0.8.141](https://github.com/kevinch3/NicotinD/compare/v0.8.140...v0.8.141) (2026-12-01)

### Features

* **backup:** verify every snapshot, keep artist overrides, and restore with one command ([#2095](https://github.com/kevinch3/NicotinD/issues/2095)) ([caac1e0](https://github.com/kevinch3/NicotinD/commit/caac1e0c50b5ae9aea17296eb8aea3b1ccacedc4))
* **deploy:** hold each addon image by tag, defaulting to :edge ([#2093](https://github.com/kevinch3/NicotinD/issues/2093)) ([b6fdc65](https://github.com/kevinch3/NicotinD/commit/b6fdc6504646e62fb171e8abae3e2a3dfc4a3e65))
* **monitoring:** report free disk on /api/health/signals, and page on it from the probe ([#2096](https://github.com/kevinch3/NicotinD/issues/2096)) ([4c9291e](https://github.com/kevinch3/NicotinD/commit/4c9291e8b0921d41716b3d1d7ebe39f7532b9f55)), references [#1021](https://github.com/kevinch3/NicotinD/issues/1021)

### Bug Fixes

* **build:** run Bun 1.4.5 everywhere, and build the web stage on the official Node image ([#2086](https://github.com/kevinch3/NicotinD/issues/2086)) ([c0372b5](https://github.com/kevinch3/NicotinD/commit/c0372b5e08b9e8cb18bdc1bc8537e4b850c184bd))
* **deps:** bump Angular to 22.3 with the web tooling, and drop the unused build-angular ([#2082](https://github.com/kevinch3/NicotinD/issues/2082)) ([3b4b6df](https://github.com/kevinch3/NicotinD/commit/3b4b6df2a17b412b12c966bfee94402f25105ad4))
* **deps:** bump the API runtime and Sentry to their latest in-range releases ([#2081](https://github.com/kevinch3/NicotinD/issues/2081)) ([4da03f9](https://github.com/kevinch3/NicotinD/commit/4da03f9417ec0f5e050ebdcbbbfe83a9618126a2))
* **security:** stop promising the addons refuse change-me from 0.4.0 ([#2101](https://github.com/kevinch3/NicotinD/issues/2101)) ([5d27de6](https://github.com/kevinch3/NicotinD/commit/5d27de6741dd5b3de8eaa085f0b3777daf1cdd7b)), references [#1015](https://github.com/kevinch3/NicotinD/issues/1015)

## [0.8.140](https://github.com/kevinch3/NicotinD/compare/v0.8.139...v0.8.140) (2026-11-27)

### Bug Fixes

* **web:** a reopened iOS app silences the instance it replaces ([#2075](https://github.com/kevinch3/NicotinD/issues/2075)) ([b77524f](https://github.com/kevinch3/NicotinD/commit/b77524fff3d66315b639b5a9be2ae46106de0449)), closes [#2074](https://github.com/kevinch3/NicotinD/issues/2074)
* **web:** deleting auto-saved tracks finishes on a large offline store ([#2077](https://github.com/kevinch3/NicotinD/issues/2077)) ([1477cd9](https://github.com/kevinch3/NicotinD/commit/1477cd9123eeb1327a0e533d30778ac434f70224)), closes [#2076](https://github.com/kevinch3/NicotinD/issues/2076)
* **web:** going offline no longer freezes the app on a phone with many saved tracks ([#2073](https://github.com/kevinch3/NicotinD/issues/2073)) ([28f24fd](https://github.com/kevinch3/NicotinD/commit/28f24fde1ed5ebf9f7c46f48f0e6caffc6e3048a)), closes [#2072](https://github.com/kevinch3/NicotinD/issues/2072)
## [0.8.139](https://github.com/kevinch3/NicotinD/compare/v0.8.138...v0.8.139) (2026-11-25)

### Bug Fixes

* **library:** the folder reconcile keeps a copy of another length ([#2059](https://github.com/kevinch3/NicotinD/issues/2059)) ([#2071](https://github.com/kevinch3/NicotinD/issues/2071)) ([35eff57](https://github.com/kevinch3/NicotinD/commit/35eff57f8359a735e8290def5187ab31a52bd1a8)), references [#2032](https://github.com/kevinch3/NicotinD/issues/2032)
## [0.8.138](https://github.com/kevinch3/NicotinD/compare/v0.8.137...v0.8.138) (2026-11-24)

### Features

* **plugins:** a multiline config field renders a textarea ([#2069](https://github.com/kevinch3/NicotinD/issues/2069)) ([3437490](https://github.com/kevinch3/NicotinD/commit/3437490253b61aeb650c07468d8cc81f15a17e8f)), references [#2068](https://github.com/kevinch3/NicotinD/issues/2068)
## [0.8.137](https://github.com/kevinch3/NicotinD/compare/v0.8.136...v0.8.137) (2026-11-22)

### Features

* **library:** get a better copy of a song, keeping its history ([#2062](https://github.com/kevinch3/NicotinD/issues/2062)) ([36665c0](https://github.com/kevinch3/NicotinD/commit/36665c06ba035ca6bd292ad2d9f4d06c9469a68c)), closes [#2032](https://github.com/kevinch3/NicotinD/issues/2032)
* **library:** measure the two replacement paths still waiting on numbers ([#2067](https://github.com/kevinch3/NicotinD/issues/2067)) ([95369ae](https://github.com/kevinch3/NicotinD/commit/95369ae6826da6a3ab333d6cb0adb4d563803f6d)), references [#2061](https://github.com/kevinch3/NicotinD/issues/2061) [#2059](https://github.com/kevinch3/NicotinD/issues/2059) [#2061](https://github.com/kevinch3/NicotinD/issues/2061)
* **web:** a song page at /library/songs/:id, and a share link to it ([#2058](https://github.com/kevinch3/NicotinD/issues/2058)) ([425fa4a](https://github.com/kevinch3/NicotinD/commit/425fa4ac24424fdd3bb3ca4c5833e1038b0a2168)), closes [#2004](https://github.com/kevinch3/NicotinD/issues/2004), references [#2004](https://github.com/kevinch3/NicotinD/issues/2004)

### Bug Fixes

* **covers:** a cover cache write lands before the response, so a purge sticks ([#2064](https://github.com/kevinch3/NicotinD/issues/2064)) ([9492fc3](https://github.com/kevinch3/NicotinD/commit/9492fc353eb49d0bf5064d9afc5afbd9afce97a7)), closes [#2063](https://github.com/kevinch3/NicotinD/issues/2063), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666)
* **library:** the import and URL lanes carry a replaced song's history too ([#2065](https://github.com/kevinch3/NicotinD/issues/2065)) ([ac9dcae](https://github.com/kevinch3/NicotinD/commit/ac9dcaea515e9c11a72d75a68b15c08d0b41fc3d)), references [#2032](https://github.com/kevinch3/NicotinD/issues/2032) [#2061](https://github.com/kevinch3/NicotinD/issues/2061) [#2061](https://github.com/kevinch3/NicotinD/issues/2061)
* **mosaic:** returning home picks up the song that is playing ([#2056](https://github.com/kevinch3/NicotinD/issues/2056)) ([#2057](https://github.com/kevinch3/NicotinD/issues/2057)) ([46567d4](https://github.com/kevinch3/NicotinD/commit/46567d445331b70632eac535a333edb2327cd91d))
## [0.8.136](https://github.com/kevinch3/NicotinD/compare/v0.8.135...v0.8.136) (2026-11-20)

### Features

* **mosaic:** the next song takes a tile a knight's move away, and the ring follows ([#2053](https://github.com/kevinch3/NicotinD/issues/2053)) ([38d0c3d](https://github.com/kevinch3/NicotinD/commit/38d0c3dda4026ab639b02901a04264c51bede40f))

### Bug Fixes

* **mosaic:** the Now playing chip brings back the song that is playing ([#2055](https://github.com/kevinch3/NicotinD/issues/2055)) ([34d8b7e](https://github.com/kevinch3/NicotinD/commit/34d8b7e07ed75ded2fd37a8aab630db08c397775)), closes [#2054](https://github.com/kevinch3/NicotinD/issues/2054)
## [0.8.135](https://github.com/kevinch3/NicotinD/compare/v0.8.134...v0.8.135) (2026-11-19)

### Bug Fixes

* **downloads:** close a card whose copy the scan dropped for a same-titled song ([#2052](https://github.com/kevinch3/NicotinD/issues/2052)) ([fea6ae7](https://github.com/kevinch3/NicotinD/commit/fea6ae792564e3199e9e9f3ed89b38791166d0f1)), closes [#2051](https://github.com/kevinch3/NicotinD/issues/2051)
## [0.8.134](https://github.com/kevinch3/NicotinD/compare/v0.8.133...v0.8.134) (2026-11-18)

### Features

* **downloads:** a stalled download asks another peer by itself ([#2049](https://github.com/kevinch3/NicotinD/issues/2049)) ([b95def9](https://github.com/kevinch3/NicotinD/commit/b95def963dc829406e455e170568a61b23079158)), references [#2048](https://github.com/kevinch3/NicotinD/issues/2048)

### Bug Fixes

* **downloads:** fetch a re-sourced card's finished files from the job that owns them ([#2043](https://github.com/kevinch3/NicotinD/issues/2043)) ([e4adcd0](https://github.com/kevinch3/NicotinD/commit/e4adcd0b492c15be90d89958514b4c873d073980))
* **library:** remove the "New album added" banner ([#2046](https://github.com/kevinch3/NicotinD/issues/2046)) ([8b185d3](https://github.com/kevinch3/NicotinD/commit/8b185d3bed125a1ca662447ec62bc3ced099aef8))
* **mosaic:** a tile never comes forward smaller, and lets go softly ([#2044](https://github.com/kevinch3/NicotinD/issues/2044)) ([#2045](https://github.com/kevinch3/NicotinD/issues/2045)) ([0797570](https://github.com/kevinch3/NicotinD/commit/0797570e3859b3b247d25d0d663139a22f948ecf))
* **web:** lift a menu flyout clear of the player bar ([#2047](https://github.com/kevinch3/NicotinD/issues/2047)) ([246dc06](https://github.com/kevinch3/NicotinD/commit/246dc0601f13e5c3997555fbf807e33726c5087f))
## [0.8.133](https://github.com/kevinch3/NicotinD/compare/v0.8.132...v0.8.133) (2026-11-17)

### Features

* **desktop:** embed update information and publish a .zsync for the AppImage ([#2040](https://github.com/kevinch3/NicotinD/issues/2040)) ([a602d62](https://github.com/kevinch3/NicotinD/commit/a602d62c3938f8b1945b6981cc33acb4bc6772d8)), references [AppImage/appimage.github.io#12099](https://github.com/kevinch3/NicotinD/issues/12099)
* **mosaic:** zoom the field by wheel and pinch, with text sizes held ([#2035](https://github.com/kevinch3/NicotinD/issues/2035)) ([9dd9f23](https://github.com/kevinch3/NicotinD/commit/9dd9f230b8c21e54bd2b6a1e49d77dbe862c81c3)), closes [#2020](https://github.com/kevinch3/NicotinD/issues/2020)
* **web:** get the full album from a song's menu when its album is incomplete ([#2036](https://github.com/kevinch3/NicotinD/issues/2036)) ([4652dc0](https://github.com/kevinch3/NicotinD/commit/4652dc0e59038136acd88b0938bce0338ce1eba8)), closes [#2014](https://github.com/kevinch3/NicotinD/issues/2014)

### Bug Fixes

* **web:** follow the OS colour scheme until the user picks a theme ([#2039](https://github.com/kevinch3/NicotinD/issues/2039)) ([66e2a6f](https://github.com/kevinch3/NicotinD/commit/66e2a6f6b0e17d818110a19f2c580a54d3b46d9f)), references [AppImage/appimage.github.io#12099](https://github.com/kevinch3/NicotinD/issues/12099)
## [0.8.132](https://github.com/kevinch3/NicotinD/compare/v0.8.131...v0.8.132) (2026-11-16)

### Features

* **acquisition:** one hunt scheduler with priority lanes in front of the source ([#1978](https://github.com/kevinch3/NicotinD/issues/1978)) ([654ba1a](https://github.com/kevinch3/NicotinD/commit/654ba1a28a9d32c84ee4e23c7fccf3ff9a54d6b7)), references [#1945](https://github.com/kevinch3/NicotinD/issues/1945)
* **agents:** an unattended token writes genres by itself only once its proposals are accepted ([#1987](https://github.com/kevinch3/NicotinD/issues/1987)) ([18fca3b](https://github.com/kevinch3/NicotinD/commit/18fca3bbd796bc8bf43b11709c50032c62d4e789)), references [#1516](https://github.com/kevinch3/NicotinD/issues/1516)
* **artists:** list related artists that are not in the library, with a way to look for them ([#1982](https://github.com/kevinch3/NicotinD/issues/1982)) ([19d9a57](https://github.com/kevinch3/NicotinD/commit/19d9a5759e4aa6b5fe9ab482b07396eccdf87cd2)), references [#1486](https://github.com/kevinch3/NicotinD/issues/1486)
* **artists:** store band, member and collaboration links, and show them first in Related artists ([#1984](https://github.com/kevinch3/NicotinD/issues/1984)) ([0df2ec6](https://github.com/kevinch3/NicotinD/commit/0df2ec65f3d615aa9d1330f07109f9f3461f7b2e)), references [#1486](https://github.com/kevinch3/NicotinD/issues/1486)
* **audit:** flag albums whose track artists look like composers ([#1980](https://github.com/kevinch3/NicotinD/issues/1980)) ([d63475f](https://github.com/kevinch3/NicotinD/commit/d63475ff8e4236e812eddb69ef0ea0d51d033011)), references [#1369](https://github.com/kevinch3/NicotinD/issues/1369)
* **curator-runner:** optional web search evidence from a self-hosted SearXNG ([#1985](https://github.com/kevinch3/NicotinD/issues/1985)) ([b4928fc](https://github.com/kevinch3/NicotinD/commit/b4928fca2b4970a17e820e66e3beccc35d39f905)), references [#1516](https://github.com/kevinch3/NicotinD/issues/1516)
* **health:** count the artist tags a scan-path sanitizer would change ([#1993](https://github.com/kevinch3/NicotinD/issues/1993)) ([4c11294](https://github.com/kevinch3/NicotinD/commit/4c112948c464bbc2056f019d05eda6a504301a09)), references [#864](https://github.com/kevinch3/NicotinD/issues/864)
* **health:** count the genre-less songs a no-model lane could tag ([#1983](https://github.com/kevinch3/NicotinD/issues/1983)) ([f4430ee](https://github.com/kevinch3/NicotinD/commit/f4430ee385d363dd0ea4ec36ab4201e3fb8d3548)), references [#1516](https://github.com/kevinch3/NicotinD/issues/1516)
* **health:** measure the genre lanes on umbrella-only songs too ([#1988](https://github.com/kevinch3/NicotinD/issues/1988)) ([5cb3ca0](https://github.com/kevinch3/NicotinD/commit/5cb3ca0c3395e743f10329b2ac10d5f6b63430de)), references [#1516](https://github.com/kevinch3/NicotinD/issues/1516)
* **health:** measure umbrella-only genres and what an artist's catalogue could resolve ([#1996](https://github.com/kevinch3/NicotinD/issues/1996)) ([5bd37cf](https://github.com/kevinch3/NicotinD/commit/5bd37cf5444193f727a2629a069c1ebad59e8e07)), references [#1123](https://github.com/kevinch3/NicotinD/issues/1123)
* **library:** cultural artist relations from ListenBrainz, stored locally ([#1971](https://github.com/kevinch3/NicotinD/issues/1971)) ([7495f64](https://github.com/kevinch3/NicotinD/commit/7495f644e2805798894fd79bf1804b081e743c3c)), references [#1486](https://github.com/kevinch3/NicotinD/issues/1486)
* **lyrics:** a timing editor that stamps each line at the playhead ([#1959](https://github.com/kevinch3/NicotinD/issues/1959)) ([b11b2e7](https://github.com/kevinch3/NicotinD/commit/b11b2e7f9fd39cda563a8113b624698b9cc30b1e)), references [#1675](https://github.com/kevinch3/NicotinD/issues/1675)
* **lyrics:** try another source walks the ranked candidates and says which one applied ([#1957](https://github.com/kevinch3/NicotinD/issues/1957)) ([064bfba](https://github.com/kevinch3/NicotinD/commit/064bfbab18e4cd324ffa1f7b5a81869cf3963fb6)), references [#1674](https://github.com/kevinch3/NicotinD/issues/1674)
* **lyrics:** undo the last change, and record what kind of edit a row carries ([#1962](https://github.com/kevinch3/NicotinD/issues/1962)) ([328f926](https://github.com/kevinch3/NicotinD/commit/328f9269ce8e327e6cf7ea65a85e6046ddfa3578)), references [#1960](https://github.com/kevinch3/NicotinD/issues/1960)
* **mcp:** an unattended token's writes are logged as a run that can be reverted ([#1970](https://github.com/kevinch3/NicotinD/issues/1970)) ([91da8c9](https://github.com/kevinch3/NicotinD/commit/91da8c9b2e9cd2ea19d79e5d69c8ade47723a52c)), references [#1516](https://github.com/kevinch3/NicotinD/issues/1516)
* **mosaic:** a tap centres a tile, and only the centred tile plays ([#2022](https://github.com/kevinch3/NicotinD/issues/2022)) ([04e23a0](https://github.com/kevinch3/NicotinD/commit/04e23a0010e13591e7d0ebda724e833bedfc1334)), references [#2019](https://github.com/kevinch3/NicotinD/issues/2019) [#2020](https://github.com/kevinch3/NicotinD/issues/2020)
* **radio:** a shared-listeners axis, off by default ([#1997](https://github.com/kevinch3/NicotinD/issues/1997)) ([536eee6](https://github.com/kevinch3/NicotinD/commit/536eee6963dbcdf67b5641dc688cc439e9f4948a)), references [#1486](https://github.com/kevinch3/NicotinD/issues/1486)
* **radio:** weigh shared listeners, calibrated on the production library ([#2001](https://github.com/kevinch3/NicotinD/issues/2001)) ([562b4dc](https://github.com/kevinch3/NicotinD/commit/562b4dcbd6bcccfae09a841494d63ad9ca2fa85d)), closes [#1486](https://github.com/kevinch3/NicotinD/issues/1486)
* **stats:** top songs, artists and albums link, show artwork and play ([#1979](https://github.com/kevinch3/NicotinD/issues/1979)) ([ada7171](https://github.com/kevinch3/NicotinD/commit/ada7171ccc45c95c16761f80e653baae3b8ec64f)), closes [#1669](https://github.com/kevinch3/NicotinD/issues/1669)
* **web:** a cover-derived wash on Now Playing and the album and artist headers ([#1974](https://github.com/kevinch3/NicotinD/issues/1974)) ([84d5817](https://github.com/kevinch3/NicotinD/commit/84d581768425968991acc9b6f5c339b870aeda88)), references [#1687](https://github.com/kevinch3/NicotinD/issues/1687)
* **web:** a curate submenu puts a curator's song actions one tap in ([#2030](https://github.com/kevinch3/NicotinD/issues/2030)) ([afa39a1](https://github.com/kevinch3/NicotinD/commit/afa39a1c92eda1b2cd4ea9130b2ae75876794790)), closes [#2017](https://github.com/kevinch3/NicotinD/issues/2017)
* **web:** a get-more submenu leads from a song to its artist's discography ([#2029](https://github.com/kevinch3/NicotinD/issues/2029)) ([7191a65](https://github.com/kevinch3/NicotinD/commit/7191a65559d3e804606c578eed4fc8580efd839f)), closes [#2013](https://github.com/kevinch3/NicotinD/issues/2013)
* **web:** a phone menu sheet names its song and leads with quick actions ([#2031](https://github.com/kevinch3/NicotinD/issues/2031)) ([2182455](https://github.com/kevinch3/NicotinD/commit/2182455396d8a754160fa6c8e9351d55d14f3dfc)), closes [#2007](https://github.com/kevinch3/NicotinD/issues/2007) [#2008](https://github.com/kevinch3/NicotinD/issues/2008)
* **web:** a raised control hovers to surface-3 ([#1972](https://github.com/kevinch3/NicotinD/issues/1972)) ([fb6d1c6](https://github.com/kevinch3/NicotinD/commit/fb6d1c6f11fdc802f1df76e121f95b38ddef5853)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
* **web:** a shared icon tab bar, with the Library as its first consumer ([#1958](https://github.com/kevinch3/NicotinD/issues/1958)) ([1815fec](https://github.com/kevinch3/NicotinD/commit/1815fece3d9cbae57473f5f4f57fda3430e298be)), references [#1668](https://github.com/kevinch3/NicotinD/issues/1668)
* **web:** controls take the control radius ([#1977](https://github.com/kevinch3/NicotinD/issues/1977)) ([eb37eee](https://github.com/kevinch3/NicotinD/commit/eb37eeeef445059578b76accb018e8e9d8caf9ec)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
* **web:** coverless artwork and genre tiles take one of the eight theme hues ([#1965](https://github.com/kevinch3/NicotinD/issues/1965)) ([3d8adc2](https://github.com/kevinch3/NicotinD/commit/3d8adc23f5becfc777cb5e26b7466c59ae69662d)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
* **web:** dividers between groups in the song menu ([#2025](https://github.com/kevinch3/NicotinD/issues/2025)) ([f49bc3a](https://github.com/kevinch3/NicotinD/commit/f49bc3a04e9eb48469a3adbae9eb5a9bc20b1ab6)), closes [#2006](https://github.com/kevinch3/NicotinD/issues/2006)
* **web:** genre chips wear their genre's hue, not the accent ([#1973](https://github.com/kevinch3/NicotinD/issues/1973)) ([7242952](https://github.com/kevinch3/NicotinD/commit/7242952c014a135be24dad2e486f8e82448a0225)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
* **web:** icons in every action menu, drawn by one shared menu row ([#2024](https://github.com/kevinch3/NicotinD/issues/2024)) ([3d2dbbc](https://github.com/kevinch3/NicotinD/commit/3d2dbbc2dc91ec7d8864b866884334371d9c0ae6)), closes [#2005](https://github.com/kevinch3/NicotinD/issues/2005)
* **web:** now playing and live wear the second hue ([#1975](https://github.com/kevinch3/NicotinD/issues/1975)) ([342b9c8](https://github.com/kevinch3/NicotinD/commit/342b9c80d52308033f585a7dcedc267d055431d3)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
* **web:** similar artists the library lacks, from a song's get-more menu ([#2033](https://github.com/kevinch3/NicotinD/issues/2033)) ([5627325](https://github.com/kevinch3/NicotinD/commit/562732510149fd1eee2793e77f9036e2520fdd69)), closes [#2015](https://github.com/kevinch3/NicotinD/issues/2015)
* **web:** submenus in action menus, and Add to playlist as one ([#2027](https://github.com/kevinch3/NicotinD/issues/2027)) ([03aa7d0](https://github.com/kevinch3/NicotinD/commit/03aa7d0cd13ac42d0112d1f4250fa54b56990688)), closes [#2009](https://github.com/kevinch3/NicotinD/issues/2009)
* **web:** the artist tabs use the shared icon tab bar ([#1964](https://github.com/kevinch3/NicotinD/issues/1964)) ([3f956d1](https://github.com/kevinch3/NicotinD/commit/3f956d1f1afa59a48d492d147993d226f114f658)), references [#1668](https://github.com/kevinch3/NicotinD/issues/1668)
* **web:** the Get tabs use the shared icon tab bar ([#1961](https://github.com/kevinch3/NicotinD/issues/1961)) ([e597dde](https://github.com/kevinch3/NicotinD/commit/e597dde6740598c73d5dcd9a98291ffe0b666dc4)), references [#1668](https://github.com/kevinch3/NicotinD/issues/1668)
* **web:** the go-to-artist menu item lists every credited artist ([#2028](https://github.com/kevinch3/NicotinD/issues/2028)) ([519daed](https://github.com/kevinch3/NicotinD/commit/519daed7ea6a585386674478a74254b1dde9b617)), closes [#2010](https://github.com/kevinch3/NicotinD/issues/2010)
* **web:** the Now Playing panel tabs use the shared icon tab bar ([#1963](https://github.com/kevinch3/NicotinD/issues/1963)) ([dcf4137](https://github.com/kevinch3/NicotinD/commit/dcf4137ed73abe65615fc96d5ffc2567fa7eaf0f)), references [#1668](https://github.com/kevinch3/NicotinD/issues/1668)
* **web:** the palette proposal lands on every preset, with surface-3 and eight hue tokens ([#1956](https://github.com/kevinch3/NicotinD/issues/1956)) ([9cb609f](https://github.com/kevinch3/NicotinD/commit/9cb609fe727f68a963234ea86db4d4593223670f)), references [#1684](https://github.com/kevinch3/NicotinD/issues/1684)
* **web:** the song menu acts on the whole selection ([#2034](https://github.com/kevinch3/NicotinD/issues/2034)) ([85d4a1d](https://github.com/kevinch3/NicotinD/commit/85d4a1d4ae97d8d93258697265b49eaab05c1d95)), closes [#2012](https://github.com/kevinch3/NicotinD/issues/2012)
* **web:** track rows give the title more room on a phone, and offline is a cover badge ([#1955](https://github.com/kevinch3/NicotinD/issues/1955)) ([6f748c3](https://github.com/kevinch3/NicotinD/commit/6f748c3051c6ad37b95d198ec87311cd44ab53f0)), references [#1654](https://github.com/kevinch3/NicotinD/issues/1654)

### Bug Fixes

* **artists:** relationship captions that fit under the portrait ([#2000](https://github.com/kevinch3/NicotinD/issues/2000)) ([248ec8b](https://github.com/kevinch3/NicotinD/commit/248ec8b234446e57dd4404b7fcfb92e92a771e27))
* **library:** keep an artist name that starts with & or + ([#1995](https://github.com/kevinch3/NicotinD/issues/1995)) ([e881bd5](https://github.com/kevinch3/NicotinD/commit/e881bd5999ebd216c746fad17ea1afb223c46cb1)), closes [#1994](https://github.com/kevinch3/NicotinD/issues/1994)
* **library:** strip a bracketed track index from an artist tag ([#1992](https://github.com/kevinch3/NicotinD/issues/1992)) ([07466ca](https://github.com/kevinch3/NicotinD/commit/07466cab64f725155014bc10f53680a2042f90eb)), closes [#866](https://github.com/kevinch3/NicotinD/issues/866)
* **mcp:** run at most three metadata lookups at once and queue the rest ([#2002](https://github.com/kevinch3/NicotinD/issues/2002)) ([16e7098](https://github.com/kevinch3/NicotinD/commit/16e7098522712a65eccfdbaea8979c5fcdc0e6b8)), closes [#757](https://github.com/kevinch3/NicotinD/issues/757)
* **stats:** a long name no longer widens the Stats tab on a phone ([#2023](https://github.com/kevinch3/NicotinD/issues/2023)) ([6ab60d7](https://github.com/kevinch3/NicotinD/commit/6ab60d7d532d3ba54dbadc063a74acc604a7e2d9)), closes [#2021](https://github.com/kevinch3/NicotinD/issues/2021)
* **web:** a navigation blurs the focused field, so the iOS keyboard closes normally ([#1953](https://github.com/kevinch3/NicotinD/issues/1953)) ([8d6766d](https://github.com/kevinch3/NicotinD/commit/8d6766df7cb309f5f50af93b2d7db480ca503331)), references [#1635](https://github.com/kevinch3/NicotinD/issues/1635)
* **web:** a tab's tap target is 44px tall ([#1968](https://github.com/kevinch3/NicotinD/issues/1968)) ([84d9f52](https://github.com/kevinch3/NicotinD/commit/84d9f524f4a15aa31a2ffea9ed57e60b35c8c760)), references [#1668](https://github.com/kevinch3/NicotinD/issues/1668)
* **web:** error text keeps its contrast on light presets, and stories are scanned on Daylight too ([#1976](https://github.com/kevinch3/NicotinD/issues/1976)) ([a69183a](https://github.com/kevinch3/NicotinD/commit/a69183aeaf14e928a1e55f300f07331d7dc5fd43)), references [#1686](https://github.com/kevinch3/NicotinD/issues/1686)
## [0.8.131](https://github.com/kevinch3/NicotinD/compare/v0.8.130...v0.8.131) (2026-11-15)

### Features

* **about:** list third-party licences from a release-generated manifest ([#1925](https://github.com/kevinch3/NicotinD/issues/1925)) ([e535853](https://github.com/kevinch3/NicotinD/commit/e535853908684cec78b9e8fa517bbad0b294fd09)), references [#1810](https://github.com/kevinch3/NicotinD/issues/1810)
* **admin:** assign an email to an existing user ([#1902](https://github.com/kevinch3/NicotinD/issues/1902)) ([3d122a5](https://github.com/kevinch3/NicotinD/commit/3d122a599b107dda447e50f25b540e2d2761ecd8))
* **catalog:** mark each catalog album with what the library holds ([#1903](https://github.com/kevinch3/NicotinD/issues/1903)) ([c742bfd](https://github.com/kevinch3/NicotinD/commit/c742bfd8f1edaa0e1d7b46514f2e7678aa8f4188)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **downloads:** a partial album completes itself from another peer ([#1886](https://github.com/kevinch3/NicotinD/issues/1886)) ([957189a](https://github.com/kevinch3/NicotinD/commit/957189acdbafa8a39d616f9453ac2ed315d9fbed)), closes [#1879](https://github.com/kevinch3/NicotinD/issues/1879)
* **downloads:** a track Get is a server job that finds its own copy ([#1911](https://github.com/kevinch3/NicotinD/issues/1911)) ([81359c0](https://github.com/kevinch3/NicotinD/commit/81359c02e05fe71e284790b028374fc3f057ee2f)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **downloads:** a waiting Get says how many searches are ahead and roughly how long ([#1948](https://github.com/kevinch3/NicotinD/issues/1948)) ([ce9d188](https://github.com/kevinch3/NicotinD/commit/ce9d188ff35906c364c4bc39a1bc41abc1050419)), closes [#1938](https://github.com/kevinch3/NicotinD/issues/1938)
* **library:** record which provider an artist portrait came from ([#1918](https://github.com/kevinch3/NicotinD/issues/1918)) ([6b49043](https://github.com/kevinch3/NicotinD/commit/6b490430d7d7dd065655d2ae49a1358d7b010037)), closes [#1860](https://github.com/kevinch3/NicotinD/issues/1860)
* **mail:** add a Resend SMTP preset ([#1896](https://github.com/kevinch3/NicotinD/issues/1896)) ([6829361](https://github.com/kevinch3/NicotinD/commit/682936158e2a60202966d670fc1c631aa73239e3))
* **mail:** branded emails in the recipient's language ([#1898](https://github.com/kevinch3/NicotinD/issues/1898)) ([28cd4cb](https://github.com/kevinch3/NicotinD/commit/28cd4cbf619d9f05852023e1a101a98174386f59))
* **mcp:** split_album splits one album row holding several releases ([#1924](https://github.com/kevinch3/NicotinD/issues/1924)) ([7fc4092](https://github.com/kevinch3/NicotinD/commit/7fc40927e9ce2865976c79e5d361d42e1cadcf10)), closes [#1866](https://github.com/kevinch3/NicotinD/issues/1866)
* **player:** karaoke is the Lyrics tab at full height ([#1932](https://github.com/kevinch3/NicotinD/issues/1932)) ([ff08d64](https://github.com/kevinch3/NicotinD/commit/ff08d64c22e2aa8e22f2ca70acc059a889a2b5bd)), references [#1679](https://github.com/kevinch3/NicotinD/issues/1679)
* **player:** the Now Playing panel snaps between rest and full height ([#1931](https://github.com/kevinch3/NicotinD/issues/1931)) ([9f7a5ca](https://github.com/kevinch3/NicotinD/commit/9f7a5ca4d8a3eeb8d95ab3b686568f4502e05b11)), references [#1678](https://github.com/kevinch3/NicotinD/issues/1678)
* **player:** the Now Playing panel's tabs are registered data ([#1933](https://github.com/kevinch3/NicotinD/issues/1933)) ([22ec2b5](https://github.com/kevinch3/NicotinD/commit/22ec2b5607b30bdf9a701d12e4880086e5e19643))
* **web:** a Top result, fixed sections and scope chips on the Get page ([#1901](https://github.com/kevinch3/NicotinD/issues/1901)) ([bb80477](https://github.com/kevinch3/NicotinD/commit/bb80477acef9b72ac84ab338fc2af5f5240f8082)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** ask every metadata source in one request on the Get page ([#1909](https://github.com/kevinch3/NicotinD/issues/1909)) ([64af593](https://github.com/kevinch3/NicotinD/commit/64af5930a90e19446427d32e4be6dbef723d92ef)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** choose a copy of an album in one picker ([#1897](https://github.com/kevinch3/NicotinD/issues/1897)) ([ea8ed57](https://github.com/kevinch3/NicotinD/commit/ea8ed57f6065094c1216c52935618eac3cf2ee27)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** every network copy behind one All copies row, and no query rewrite ([#1900](https://github.com/kevinch3/NicotinD/issues/1900)) ([7078cf0](https://github.com/kevinch3/NicotinD/commit/7078cf0ebdebcd3816039deed7c9bb78181f2340)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** one album card on the Get page, with an explicit Get and an in-library state ([#1888](https://github.com/kevinch3/NicotinD/issues/1888)) ([b87fa27](https://github.com/kevinch3/NicotinD/commit/b87fa272a4c991bb634d234622a6e6e3380a741c)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** one notice column on the Get page, in theme colours ([#1889](https://github.com/kevinch3/NicotinD/issues/1889)) ([420d416](https://github.com/kevinch3/NicotinD/commit/420d4167bcdbbcc9f2b29ca11e7e17727645834d)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** one track row on the Get page, cancellable from the row ([#1890](https://github.com/kevinch3/NicotinD/issues/1890)) ([37a2def](https://github.com/kevinch3/NicotinD/commit/37a2def733ed15449eeaead53591d05fccb6af79)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)
* **web:** score an album's copies in the picker, and mark a failed Get ([#1899](https://github.com/kevinch3/NicotinD/issues/1899)) ([6fd4caf](https://github.com/kevinch3/NicotinD/commit/6fd4cafc272a11afe847ee36ca764db737415527)), references [#1885](https://github.com/kevinch3/NicotinD/issues/1885)

### Bug Fixes

* **acquisition:** a script gives recent album jobs the standard edition's tracklist ([#1946](https://github.com/kevinch3/NicotinD/issues/1946)) ([655ac7c](https://github.com/kevinch3/NicotinD/commit/655ac7c74d88671402f2479bf23772052d7b7b0f)), references [#1936](https://github.com/kevinch3/NicotinD/issues/1936) [#1936](https://github.com/kevinch3/NicotinD/issues/1936)
* **acquisition:** the standard edition is the album, not Lidarr's monitored box set ([#1941](https://github.com/kevinch3/NicotinD/issues/1941)) ([6cb7720](https://github.com/kevinch3/NicotinD/commit/6cb77201d78e855c502d9e65d7799734e7ae410a)), closes [#1936](https://github.com/kevinch3/NicotinD/issues/1936)
* **build:** check shard file counts in the runner, not a second process ([#1910](https://github.com/kevinch3/NicotinD/issues/1910)) ([38534cc](https://github.com/kevinch3/NicotinD/commit/38534cc6f893509ce224ec32a8eaa699501289a8)), references [#1906](https://github.com/kevinch3/NicotinD/issues/1906)
* **build:** fit verify inside a 3 GB memory budget ([#1907](https://github.com/kevinch3/NicotinD/issues/1907)) ([fd95d2a](https://github.com/kevinch3/NicotinD/commit/fd95d2abd12cfcd1001400493425328f5bdf01ca)), references [#1906](https://github.com/kevinch3/NicotinD/issues/1906)
* **downloads:** a download that closes with tracks missing reads Partial, not Done ([#1949](https://github.com/kevinch3/NicotinD/issues/1949)) ([fa189d0](https://github.com/kevinch3/NicotinD/commit/fa189d0bd3b1ac18268b294a1f92f865f1cada72)), closes [#1939](https://github.com/kevinch3/NicotinD/issues/1939), references [#1936](https://github.com/kevinch3/NicotinD/issues/1936)
* **downloads:** a resolving card no longer prints its whole tracklist as not offered ([#1940](https://github.com/kevinch3/NicotinD/issues/1940)) ([e17317a](https://github.com/kevinch3/NicotinD/commit/e17317a9caf5ea884af93282652c20faa057a55c)), closes [#1937](https://github.com/kevinch3/NicotinD/issues/1937)
* **downloads:** an archive.org card shows each file as it downloads ([#1894](https://github.com/kevinch3/NicotinD/issues/1894)) ([4bd10d1](https://github.com/kevinch3/NicotinD/commit/4bd10d138c7cdf26e9da93584151b80826f29216)), closes [#1892](https://github.com/kevinch3/NicotinD/issues/1892)
* **downloads:** an archive.org job lost to a restart fails instead of staying queued ([#1893](https://github.com/kevinch3/NicotinD/issues/1893)) ([8c695f0](https://github.com/kevinch3/NicotinD/commit/8c695f09539cfec9fd8eedeea1a06f331371e60c)), references [#1891](https://github.com/kevinch3/NicotinD/issues/1891)
* **downloads:** every active job stays in the Activity feed ([#1943](https://github.com/kevinch3/NicotinD/issues/1943)) ([7ef9c82](https://github.com/kevinch3/NicotinD/commit/7ef9c82f452573c62ae3c6b29903dd3ec85f4cef)), closes [#1942](https://github.com/kevinch3/NicotinD/issues/1942)
* **downloads:** re-source cancels the live replacement peer, not the long-gone first job ([#1880](https://github.com/kevinch3/NicotinD/issues/1880)) ([72a8d2d](https://github.com/kevinch3/NicotinD/commit/72a8d2dde8bcdbd9675401418a22780ed11747b4)), references [#1878](https://github.com/kevinch3/NicotinD/issues/1878)
* **downloads:** waiting cards sort in run order, and every badge counts what the header counts ([#1944](https://github.com/kevinch3/NicotinD/issues/1944)) ([36bdc7c](https://github.com/kevinch3/NicotinD/commit/36bdc7c4d394396a7bcfe7a17b2a0844364bc1d6)), references [#1938](https://github.com/kevinch3/NicotinD/issues/1938)
* **e2e:** start only the servers the selected projects use ([#1908](https://github.com/kevinch3/NicotinD/issues/1908)) ([f5107de](https://github.com/kevinch3/NicotinD/commit/f5107defc10c19ad3987c29fbe1b813c1178c023)), closes [#1906](https://github.com/kevinch3/NicotinD/issues/1906)
* **hunt:** keep a tracklist title's leading number when matching peer files ([#1926](https://github.com/kevinch3/NicotinD/issues/1926)) ([fd9bbcd](https://github.com/kevinch3/NicotinD/commit/fd9bbcdf0af04dfe829dc58d8d88280d8989ff9c)), references [kevinch3/nicotind-slskd-addon#33](https://github.com/kevinch3/NicotinD/issues/33)
* **hunt:** match a file that omits the title's bracketed subtitle ([#1927](https://github.com/kevinch3/NicotinD/issues/1927)) ([269e2f2](https://github.com/kevinch3/NicotinD/commit/269e2f2438867a99b46076460b701ac22a6be191)), references [kevinch3/nicotind-slskd-addon#34](https://github.com/kevinch3/NicotinD/issues/34)
* **library:** count distinct track positions, so a duplicate never hides a missing track ([#1929](https://github.com/kevinch3/NicotinD/issues/1929)) ([88dd0eb](https://github.com/kevinch3/NicotinD/commit/88dd0eb950f0be2caa4f9dc0d69549d22315f424)), references [#758](https://github.com/kevinch3/NicotinD/issues/758)
* **library:** keep a title's leading number when it is not the track ([#1921](https://github.com/kevinch3/NicotinD/issues/1921)) ([f1f3d50](https://github.com/kevinch3/NicotinD/commit/f1f3d50a4afe8a4b2cbb630f65a54f67d74eeed4)), references [#1876](https://github.com/kevinch3/NicotinD/issues/1876)
* **mail:** Gmail-safe logo and server name, and preset switch replaces the username ([#1905](https://github.com/kevinch3/NicotinD/issues/1905)) ([accc6e9](https://github.com/kevinch3/NicotinD/commit/accc6e96be856ce203a86f9c4b146cce27659c9f))
* **mcp:** the curator view lists credited albums and hides resolved compounds ([#1913](https://github.com/kevinch3/NicotinD/issues/1913)) ([ad7f433](https://github.com/kevinch3/NicotinD/commit/ad7f4339bd3dd583f712d00dc61c07629c51aa4d))
* **search:** hide resolved compound and fragment artists from library search ([#1912](https://github.com/kevinch3/NicotinD/issues/1912)) ([cbd9e6a](https://github.com/kevinch3/NicotinD/commit/cbd9e6a3977e93b188dcbb8e5dd7ce7bfabffb7a))
* **subsonic:** getTopSongs ranks as the artist page's Popular block ([#1917](https://github.com/kevinch3/NicotinD/issues/1917)) ([c5d88d2](https://github.com/kevinch3/NicotinD/commit/c5d88d2f1e4c924174b7bbf728e1005a47eef766)), closes [#1867](https://github.com/kevinch3/NicotinD/issues/1867)
* **web:** a catalog card resolves on its own, and its watch star is a real button ([#1884](https://github.com/kevinch3/NicotinD/issues/1884)) ([528baca](https://github.com/kevinch3/NicotinD/commit/528bacaaf845fb51534c3ec16ac3777d81f92284)), references [#1883](https://github.com/kevinch3/NicotinD/issues/1883)
* **web:** a menu focuses its first action once the panel is visible ([#1916](https://github.com/kevinch3/NicotinD/issues/1916)) ([41bc0d4](https://github.com/kevinch3/NicotinD/commit/41bc0d4ae18e47dc6ba2b5ac0f0b3d809f36b69f)), closes [#1862](https://github.com/kevinch3/NicotinD/issues/1862)
* **web:** catalog album tiles fill their grid column ([#1882](https://github.com/kevinch3/NicotinD/issues/1882)) ([53cdc05](https://github.com/kevinch3/NicotinD/commit/53cdc05fa6296c07c1e0dacc1a72bb63ad2935f7)), references [#1847](https://github.com/kevinch3/NicotinD/issues/1847) [#1881](https://github.com/kevinch3/NicotinD/issues/1881)
* **web:** the / shortcut's find-box poll stops when the service is destroyed ([#1915](https://github.com/kevinch3/NicotinD/issues/1915)) ([adce42a](https://github.com/kevinch3/NicotinD/commit/adce42aa7bd011055adf70f07950b00e6450533b)), closes [#1863](https://github.com/kevinch3/NicotinD/issues/1863)
## [0.8.130](https://github.com/kevinch3/NicotinD/compare/v0.8.129...v0.8.130) (2026-11-13)

### Features

* **demo:** a static demo on GitHub Pages over real CC music ([#1877](https://github.com/kevinch3/NicotinD/issues/1877)) ([1ea5010](https://github.com/kevinch3/NicotinD/commit/1ea501006438a1e6cc0be41f97c5c0cb3c19f1a4))
* **library:** popular songs on the artist page ([#1869](https://github.com/kevinch3/NicotinD/issues/1869)) ([74ca9df](https://github.com/kevinch3/NicotinD/commit/74ca9df54ec7fc57477dbe498928c64b8ab9e0b1))
* **web:** compact album header and expandable genre share ([#1865](https://github.com/kevinch3/NicotinD/issues/1865)) ([339d8bc](https://github.com/kevinch3/NicotinD/commit/339d8bc9ac7cd76a33a01bf7a1a39ff2c01819c8))

### Bug Fixes

* **deps:** bump hono to 4.13.18 for five advisories ([#1868](https://github.com/kevinch3/NicotinD/issues/1868)) ([193fa36](https://github.com/kevinch3/NicotinD/commit/193fa36894a8f5dafbbbabce4232716dac2ae63d))
* **hunt:** retry a hunt with wildcarded words, not literal variations ([#1871](https://github.com/kevinch3/NicotinD/issues/1871)) ([36306e4](https://github.com/kevinch3/NicotinD/commit/36306e4b0a12f0039c7a875b86bb8349e10ef5e9)), references [#1870](https://github.com/kevinch3/NicotinD/issues/1870)
## [0.8.129](https://github.com/kevinch3/NicotinD/compare/v0.8.128...v0.8.129) (2026-11-12)

### Features

* **acquisition:** run a one-click album Get on the server ([#1832](https://github.com/kevinch3/NicotinD/issues/1832)) ([2d5d81f](https://github.com/kevinch3/NicotinD/commit/2d5d81f9f814b77bcadc778c59896bd484af3cb7))
* **library:** fill an artist's missing bio, origin and portrait on visit ([#1858](https://github.com/kevinch3/NicotinD/issues/1858)) ([4e14d9e](https://github.com/kevinch3/NicotinD/commit/4e14d9ef85ad61e4c4e8436ac1ffd47713267f0c)), references [#1855](https://github.com/kevinch3/NicotinD/issues/1855)
* **library:** show where an artist's bio, country and photo came from ([#1861](https://github.com/kevinch3/NicotinD/issues/1861)) ([470338c](https://github.com/kevinch3/NicotinD/commit/470338cac6876350885cd80f178bfc28ece71a07)), references [#1855](https://github.com/kevinch3/NicotinD/issues/1855)
* **web:** a one-click Get is one request, and failures share a toast ([#1833](https://github.com/kevinch3/NicotinD/issues/1833)) ([281aac4](https://github.com/kevinch3/NicotinD/commit/281aac476dff3808872a6fd007fa893aa974bf63))
* **web:** cancel a Get from search cards and admin Incomplete Albums rows ([#1847](https://github.com/kevinch3/NicotinD/issues/1847)) ([b7d17fd](https://github.com/kevinch3/NicotinD/commit/b7d17fd518141a9ce3531b90a14dbdabe115bbf6)), closes [#1841](https://github.com/kevinch3/NicotinD/issues/1841)
* **web:** cancel a Get from the album tile that started it ([#1839](https://github.com/kevinch3/NicotinD/issues/1839)) ([c586adc](https://github.com/kevinch3/NicotinD/commit/c586adc4aaded8920d99d88306f52c1c4bb1705f))
* **web:** the player panel's snap-point machine as pure, table-tested functions ([#1849](https://github.com/kevinch3/NicotinD/issues/1849)) ([6022c39](https://github.com/kevinch3/NicotinD/commit/6022c39fbe9943ba7632a867f9fc8b714943e2c1)), closes [#1678](https://github.com/kevinch3/NicotinD/issues/1678), references [#1679](https://github.com/kevinch3/NicotinD/issues/1679)

### Bug Fixes

* **library:** an artist tile never offers a Get the server refuses ([#1835](https://github.com/kevinch3/NicotinD/issues/1835)) ([b4276f1](https://github.com/kevinch3/NicotinD/commit/b4276f1999c6d8eb4f0c6a0b5b3d5945183c98b1))
* **library:** list same-titled releases once on the artist page ([#1837](https://github.com/kevinch3/NicotinD/issues/1837)) ([741c549](https://github.com/kevinch3/NicotinD/commit/741c549348e75febc5ed8ec75a6602b71ca45cea))
* **mobile:** show a "WebView too old" message instead of a black screen ([#1829](https://github.com/kevinch3/NicotinD/issues/1829)) ([0156ec3](https://github.com/kevinch3/NicotinD/commit/0156ec3e6582930638b7666389ce8b45b32471b8))
* **web:** hover:text-theme-primary and hover/focus:border-theme emit CSS ([#1850](https://github.com/kevinch3/NicotinD/issues/1850)) ([adec963](https://github.com/kevinch3/NicotinD/commit/adec9638723c63672f63166a49281c3b25317353)), closes [#1846](https://github.com/kevinch3/NicotinD/issues/1846)
* **web:** keep re-reading the discography until a new artist's covers arrive ([#1856](https://github.com/kevinch3/NicotinD/issues/1856)) ([693a9ad](https://github.com/kevinch3/NicotinD/commit/693a9ad530cf5a03d85200947c6fd024966234ff)), closes [#1854](https://github.com/kevinch3/NicotinD/issues/1854)
* **web:** move Search and the last shared holdouts off hardcoded zinc, with a gate ([#1851](https://github.com/kevinch3/NicotinD/issues/1851)) ([05ad57a](https://github.com/kevinch3/NicotinD/commit/05ad57a67ed70fb9f5c8c70bd472ca7d4508edfc)), closes [#1685](https://github.com/kevinch3/NicotinD/issues/1685)
* **web:** never start Sentry in an automated browser or on a loopback host ([#1853](https://github.com/kevinch3/NicotinD/issues/1853)) ([e3719e6](https://github.com/kevinch3/NicotinD/commit/e3719e63b7879557579953aaa91437745ef05e0a)), references [#1852](https://github.com/kevinch3/NicotinD/issues/1852)
* **web:** translate the one-click Get toasts ([#1845](https://github.com/kevinch3/NicotinD/issues/1845)) ([0bc5cdb](https://github.com/kevinch3/NicotinD/commit/0bc5cdb5335083a5766d424d459b2d4b9356a45a)), closes [#1840](https://github.com/kevinch3/NicotinD/issues/1840)

### Performance

* **discography:** reuse each album's Lidarr tracklist for 10 minutes ([#1859](https://github.com/kevinch3/NicotinD/issues/1859)) ([8813717](https://github.com/kevinch3/NicotinD/commit/88137170a4d2a85e9510b3545c73b25d9398cfbd)), references [#1855](https://github.com/kevinch3/NicotinD/issues/1855)
* **musicbrainz:** one artist request answers both origin and the Discogs link ([#1857](https://github.com/kevinch3/NicotinD/issues/1857)) ([187e0c7](https://github.com/kevinch3/NicotinD/commit/187e0c76f107605a25946ca7d45e5b332746ca34)), references [#1855](https://github.com/kevinch3/NicotinD/issues/1855)
## [0.8.128](https://github.com/kevinch3/NicotinD/compare/v0.8.127...v0.8.128) (2026-11-11)

### Bug Fixes

* **acquisition:** a Get whose pick lacks the missing tracks tries the next peer ([#1826](https://github.com/kevinch3/NicotinD/issues/1826)) ([de49024](https://github.com/kevinch3/NicotinD/commit/de49024b16c1d6f344891ea5b869d4a856fe68c1)), references [#1823](https://github.com/kevinch3/NicotinD/issues/1823)
* **acquisition:** one-click Get picks a folder that has the missing tracks ([#1827](https://github.com/kevinch3/NicotinD/issues/1827)) ([d4c9c98](https://github.com/kevinch3/NicotinD/commit/d4c9c981f941eaa983a298f87262bac897a4423f)), references [#1823](https://github.com/kevinch3/NicotinD/issues/1823)
## [0.8.127](https://github.com/kevinch3/NicotinD/compare/v0.8.126...v0.8.127) (2026-11-10)

### Features

* **acquisition:** an attempt ledger for every hunt and enqueue, and a report over it ([#1790](https://github.com/kevinch3/NicotinD/issues/1790)) ([263071c](https://github.com/kevinch3/NicotinD/commit/263071c0cd3d8b5ea39f753bdaa71bb536517a9d)), closes [#1626](https://github.com/kevinch3/NicotinD/issues/1626)
* **auth:** friend invitations, provider-agnostic email and password recovery ([#1821](https://github.com/kevinch3/NicotinD/issues/1821)) ([4f8c2c1](https://github.com/kevinch3/NicotinD/commit/4f8c2c142a6206fc1d869d1a881540e02af056ea))
* **downloads:** complete from another peer picks the best peer by itself ([#1825](https://github.com/kevinch3/NicotinD/issues/1825)) ([cf05512](https://github.com/kevinch3/NicotinD/commit/cf05512dcee5a3af8aa45a5e4d926bad37d1b1ed)), references [#1065](https://github.com/kevinch3/NicotinD/issues/1065)
* **lyrics:** the sync tool moves into a lyrics options sheet, with fixed geometry and words ([#1809](https://github.com/kevinch3/NicotinD/issues/1809)) ([3d5fb1a](https://github.com/kevinch3/NicotinD/commit/3d5fb1a7e063cc185745ea5552438ddf9bbb2bf1)), closes [#1656](https://github.com/kevinch3/NicotinD/issues/1656)
* **release:** publish a prebuilt server tarball for non-Docker installs ([#1742](https://github.com/kevinch3/NicotinD/issues/1742)) ([#1776](https://github.com/kevinch3/NicotinD/issues/1776)) ([d97f28e](https://github.com/kevinch3/NicotinD/commit/d97f28e61cc91cd4676b201be09e789baef0dbc0))
* **web:** a second hue token and a contrast table every preset must pass ([#1818](https://github.com/kevinch3/NicotinD/issues/1818)) ([5fced1c](https://github.com/kevinch3/NicotinD/commit/5fced1c86c121dc610a37cef9d98b136897b37ed)), references [#1684](https://github.com/kevinch3/NicotinD/issues/1684)
* **web:** empty-library first run with a scan, and only the vibes the library can play ([#1739](https://github.com/kevinch3/NicotinD/issues/1739)) ([#1775](https://github.com/kevinch3/NicotinD/issues/1775)) ([fbcc462](https://github.com/kevinch3/NicotinD/commit/fbcc462469a6de62d7ff2bd74cf55e7ca9a0bffa))

### Bug Fixes

* **acquisition:** say which lane hunted which album, and how it ended ([#1788](https://github.com/kevinch3/NicotinD/issues/1788)) ([216189f](https://github.com/kevinch3/NicotinD/commit/216189ff42d4a27e029c74ebf9a8718a0e4f7797)), references [#1626](https://github.com/kevinch3/NicotinD/issues/1626)
* **ci:** edge reaches registry-retry.sh from its digests directory ([#1815](https://github.com/kevinch3/NicotinD/issues/1815)) ([6961364](https://github.com/kevinch3/NicotinD/commit/69613641d60d3e37a3bca9f050827594d3554b43)), references [#1782](https://github.com/kevinch3/NicotinD/issues/1782)
* **library:** a glued album artist reads as its credited names ([#1803](https://github.com/kevinch3/NicotinD/issues/1803)) ([475b257](https://github.com/kevinch3/NicotinD/commit/475b2577684d3f18840a202c8251539ce984ec71)), references [#860](https://github.com/kevinch3/NicotinD/issues/860)
* **library:** a list-credited album is owned by its first known member ([#1813](https://github.com/kevinch3/NicotinD/issues/1813)) ([e90e61f](https://github.com/kevinch3/NicotinD/commit/e90e61fef353bc544697ac10f30d0a8e5a141af1)), references [#1804](https://github.com/kevinch3/NicotinD/issues/1804)
* **library:** the duplicate finder pre-arms only copies on the same release ([#1793](https://github.com/kevinch3/NicotinD/issues/1793)) ([2db2050](https://github.com/kevinch3/NicotinD/commit/2db2050d57bbafa31553da7a8215b4255655df60)), closes [#1791](https://github.com/kevinch3/NicotinD/issues/1791), references [#951](https://github.com/kevinch3/NicotinD/issues/951)
* **logging:** print JSON logs in the Docker image, pretty only locally ([#1783](https://github.com/kevinch3/NicotinD/issues/1783)) ([fd0207c](https://github.com/kevinch3/NicotinD/commit/fd0207ccc1e1ac0230f426e9db872e943cd81a2b)), references [#1626](https://github.com/kevinch3/NicotinD/issues/1626)
* **lyrics:** a first play no longer rewrites the file it is streaming ([#1820](https://github.com/kevinch3/NicotinD/issues/1820)) ([550bb30](https://github.com/kevinch3/NicotinD/commit/550bb30f04810b7971d01beff055e79caa5b326e))
* **lyrics:** a re-fetch asks before it replaces lyrics someone edited ([#1799](https://github.com/kevinch3/NicotinD/issues/1799)) ([cd83136](https://github.com/kevinch3/NicotinD/commit/cd831363c65748ad8bf7b2f98236c94c7f080746)), closes [#1786](https://github.com/kevinch3/NicotinD/issues/1786)
* **lyrics:** a re-fetch that returns the same timed text keeps the sync offset ([#1798](https://github.com/kevinch3/NicotinD/issues/1798)) ([db3c3ea](https://github.com/kevinch3/NicotinD/commit/db3c3ea94f12e19c39b49314563a8fbbd93f236d)), closes [#1785](https://github.com/kevinch3/NicotinD/issues/1785)
* **mail:** name the server by its public address, and warn about Brevo click tracking ([#1822](https://github.com/kevinch3/NicotinD/issues/1822)) ([e43333d](https://github.com/kevinch3/NicotinD/commit/e43333dd50c4825760e082580e07b6c0c9f0065a))
* **tv:** a dark pill behind the status line over the player backdrop ([#1802](https://github.com/kevinch3/NicotinD/issues/1802)) ([f75355c](https://github.com/kevinch3/NicotinD/commit/f75355cf16f1848e15d01458a297b2e097f63741)), references [#1796](https://github.com/kevinch3/NicotinD/issues/1796)
* **watchlist:** keep the reason a retry waits on, and drop dead retry config ([#1787](https://github.com/kevinch3/NicotinD/issues/1787)) ([a1e86e4](https://github.com/kevinch3/NicotinD/commit/a1e86e4b244dcd55875a672784b8bcea50e56d2d)), references [#507](https://github.com/kevinch3/NicotinD/issues/507) [#1626](https://github.com/kevinch3/NicotinD/issues/1626)
* **web:** an installed app reopened offline keeps its translations ([#1779](https://github.com/kevinch3/NicotinD/issues/1779)) ([f22147e](https://github.com/kevinch3/NicotinD/commit/f22147ec9413be0fa140beba05aab3bf69d980b5)), closes [#1777](https://github.com/kevinch3/NicotinD/issues/1777)
* **web:** nothing on a page is wider than a phone: sweep, guard and rules ([#1812](https://github.com/kevinch3/NicotinD/issues/1812)) ([b66c61f](https://github.com/kevinch3/NicotinD/commit/b66c61f413013b9dd6d3e0654c2b257e9d12efdc)), references [#1807](https://github.com/kevinch3/NicotinD/issues/1807) [#1807](https://github.com/kevinch3/NicotinD/issues/1807) [#1749](https://github.com/kevinch3/NicotinD/issues/1749)
* **web:** rows that wrap instead of sliding the page sideways on a phone ([#1811](https://github.com/kevinch3/NicotinD/issues/1811)) ([ca16548](https://github.com/kevinch3/NicotinD/commit/ca16548e143d0c93316bd5b8bac8404ecaa8eaee)), closes [#1807](https://github.com/kevinch3/NicotinD/issues/1807), references [#1807](https://github.com/kevinch3/NicotinD/issues/1807)
* **web:** the privacy, recommendations and poll pages share the 3xl page width ([#1814](https://github.com/kevinch3/NicotinD/issues/1814)) ([0337545](https://github.com/kevinch3/NicotinD/commit/03375456a30f7b066da2d0e0b2e8af7273b0e403)), references [#420](https://github.com/kevinch3/NicotinD/issues/420) [#1807](https://github.com/kevinch3/NicotinD/issues/1807)
* **web:** the Search empty state reads on dark themes ([#1797](https://github.com/kevinch3/NicotinD/issues/1797)) ([c336e00](https://github.com/kevinch3/NicotinD/commit/c336e00f24c8bca72099343e6b502dd1788b05d4)), references [#1796](https://github.com/kevinch3/NicotinD/issues/1796)
## [0.8.126](https://github.com/kevinch3/NicotinD/compare/v0.8.125...v0.8.126) (2026-11-08)

### Features

* **library:** pick up music dropped into the folder without a manual Sync ([#1740](https://github.com/kevinch3/NicotinD/issues/1740)) ([#1767](https://github.com/kevinch3/NicotinD/issues/1767)) ([4085830](https://github.com/kevinch3/NicotinD/commit/408583096cc8d98f66e359ad15ed3f4bda0cdc2e))
* **lyrics:** keep provenance and an exportable corrected LRC ([#1717](https://github.com/kevinch3/NicotinD/issues/1717)) ([a188121](https://github.com/kevinch3/NicotinD/commit/a188121099951a974839fc7ee94bc2945bd1c54d)), closes [#1676](https://github.com/kevinch3/NicotinD/issues/1676), references [#1676](https://github.com/kevinch3/NicotinD/issues/1676)
* **web:** a saved track keeps its lyrics, so karaoke works offline ([#1768](https://github.com/kevinch3/NicotinD/issues/1768)) ([7807c42](https://github.com/kevinch3/NicotinD/commit/7807c422f4d1f4ed5243977d2d59d9b66650690c))
* **web:** a semantic haptic vocabulary wired to the primary interactions ([#1704](https://github.com/kevinch3/NicotinD/issues/1704)) ([21dc178](https://github.com/kevinch3/NicotinD/commit/21dc1787ffe432d6bd9b0f9310c8e06601d4ec5c)), closes [#1659](https://github.com/kevinch3/NicotinD/issues/1659), references [#1297](https://github.com/kevinch3/NicotinD/issues/1297) [#1659](https://github.com/kevinch3/NicotinD/issues/1659)
* **web:** a truncated name scrolls to reveal itself instead of ending in an ellipsis ([#1712](https://github.com/kevinch3/NicotinD/issues/1712)) ([0fb7128](https://github.com/kevinch3/NicotinD/commit/0fb71282705403068d5ac6fda60ca130bbcf540a)), closes [#1665](https://github.com/kevinch3/NicotinD/issues/1665), references [#1707](https://github.com/kevinch3/NicotinD/issues/1707) [#1665](https://github.com/kevinch3/NicotinD/issues/1665)
* **web:** links stay live offline, and saved covers show when the server is unreachable ([#1772](https://github.com/kevinch3/NicotinD/issues/1772)) ([657b76b](https://github.com/kevinch3/NicotinD/commit/657b76b9e55bf0614c719ce48bf85feaa960c3a3))
* **web:** neighbouring covers peek in beside Now Playing and a tap skips to them ([#1710](https://github.com/kevinch3/NicotinD/issues/1710)) ([d064b92](https://github.com/kevinch3/NicotinD/commit/d064b92fce920e31e3d372d9e314048f7579c7da)), closes [#1652](https://github.com/kevinch3/NicotinD/issues/1652), references [#1652](https://github.com/kevinch3/NicotinD/issues/1652) [#1652](https://github.com/kevinch3/NicotinD/issues/1652)
* **web:** older saved tracks get their credits, cover and lyrics the next time the app is online ([#1773](https://github.com/kevinch3/NicotinD/issues/1773)) ([24119ba](https://github.com/kevinch3/NicotinD/commit/24119ba5059395a64fb3bc17effb6ef73968c0ed))
* **web:** preserved covers show offline — one per album — and preserved tracks keep their credits ([#1755](https://github.com/kevinch3/NicotinD/issues/1755)) ([a36d8d6](https://github.com/kevinch3/NicotinD/commit/a36d8d60694a2fe73e8b3344097f7137ed227baf)), closes [#1658](https://github.com/kevinch3/NicotinD/issues/1658), references [#1658](https://github.com/kevinch3/NicotinD/issues/1658) [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1751](https://github.com/kevinch3/NicotinD/issues/1751)
* **web:** recognise a pasted link live, and make the Library find a primary field ([#1709](https://github.com/kevinch3/NicotinD/issues/1709)) ([750d807](https://github.com/kevinch3/NicotinD/commit/750d8076a51ec0ef10fbf47486f996c34a40e9cf)), closes [#1663](https://github.com/kevinch3/NicotinD/issues/1663), references [#1663](https://github.com/kevinch3/NicotinD/issues/1663) [#1663](https://github.com/kevinch3/NicotinD/issues/1663)
* **web:** slim Now Playing chrome — Like and radio in the transport, ⋯ and long-press on the art ([#1744](https://github.com/kevinch3/NicotinD/issues/1744)) ([fb64c4d](https://github.com/kevinch3/NicotinD/commit/fb64c4dea8b16dd15c7f473cc77b4ad7856dcc66)), closes [#1715](https://github.com/kevinch3/NicotinD/issues/1715) [#1716](https://github.com/kevinch3/NicotinD/issues/1716), references [#1715](https://github.com/kevinch3/NicotinD/issues/1715) [#1716](https://github.com/kevinch3/NicotinD/issues/1716) [#1714](https://github.com/kevinch3/NicotinD/issues/1714) [#1716](https://github.com/kevinch3/NicotinD/issues/1716)
* **web:** the add-on catalog card names the non-Docker path ([#1741](https://github.com/kevinch3/NicotinD/issues/1741)) ([#1769](https://github.com/kevinch3/NicotinD/issues/1769)) ([af7c002](https://github.com/kevinch3/NicotinD/commit/af7c002fcea268095a420a296f667b2622931061))
* **web:** the back arrow joins the logo in the top bar; phone pages without one drop the bar ([#1774](https://github.com/kevinch3/NicotinD/issues/1774)) ([3f6753b](https://github.com/kevinch3/NicotinD/commit/3f6753b729b38ffee9ce7956ec2f763ba48de367)), references [#1770](https://github.com/kevinch3/NicotinD/issues/1770) [#1770](https://github.com/kevinch3/NicotinD/issues/1770)

### Bug Fixes

* **addons:** adopt a link name as the album only once there are files to file ([#1735](https://github.com/kevinch3/NicotinD/issues/1735)) ([#1761](https://github.com/kevinch3/NicotinD/issues/1761)) ([e778bd1](https://github.com/kevinch3/NicotinD/commit/e778bd138d1e8bc47e0b55e1de8c5daf38c929e2)), closes [#997](https://github.com/kevinch3/NicotinD/issues/997)
* **api,web:** enabling archive.org turns on its search, not just its link resolve ([#1728](https://github.com/kevinch3/NicotinD/issues/1728)) ([#1754](https://github.com/kevinch3/NicotinD/issues/1754)) ([1247b9b](https://github.com/kevinch3/NicotinD/commit/1247b9b08334a41025e8516b93d15fdd8cfaec1c)), closes [#1663](https://github.com/kevinch3/NicotinD/issues/1663), references [#511](https://github.com/kevinch3/NicotinD/issues/511)
* **api,web:** no Lidarr requests to a guessed localhost when none is configured ([#1729](https://github.com/kevinch3/NicotinD/issues/1729)) ([#1753](https://github.com/kevinch3/NicotinD/issues/1753)) ([91d6c79](https://github.com/kevinch3/NicotinD/commit/91d6c7937044ea2750b4e1d96b0d8e8cba4e6005))
* **api:** cover identity travels with the entity ([#1697](https://github.com/kevinch3/NicotinD/issues/1697)) ([1cde7d0](https://github.com/kevinch3/NicotinD/commit/1cde7d0b05c348939fbcccf62627e2672e2010e9)), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1666](https://github.com/kevinch3/NicotinD/issues/1666)
* **api:** say "web UI not built" instead of a silent 404 at / ([#1732](https://github.com/kevinch3/NicotinD/issues/1732)) ([855a0cd](https://github.com/kevinch3/NicotinD/commit/855a0cdf940c7df979455ab360d3d66c9da30f84))
* **cover-art:** hold the previous cover while the next one loads ([#1690](https://github.com/kevinch3/NicotinD/issues/1690)) ([35d5c0d](https://github.com/kevinch3/NicotinD/commit/35d5c0dfac029b73cadf028a29c4acf96f4a3775)), closes [#1653](https://github.com/kevinch3/NicotinD/issues/1653), references [#1653](https://github.com/kevinch3/NicotinD/issues/1653)
* **covers:** a cover changed on disk bumps its album's cover_rev ([#1757](https://github.com/kevinch3/NicotinD/issues/1757)) ([7a5fbdf](https://github.com/kevinch3/NicotinD/commit/7a5fbdf61dccf24fbb000d7e05c6699e3ee19edc)), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666)
* **deps:** first-run download logs one line per 10 % when stdout is not a terminal ([#1733](https://github.com/kevinch3/NicotinD/issues/1733)) ([e777e04](https://github.com/kevinch3/NicotinD/commit/e777e04361e34388fdf82391463f30d6c28e12d3))
* **deps:** the first-run download installs under the configured data dir ([1e878ac](https://github.com/kevinch3/NicotinD/commit/1e878acd9fb9b1bad18dfb363465051e1b74c7cf))
* **lyrics:** a re-fetch never replaces timed lyrics with untimed ones ([#1689](https://github.com/kevinch3/NicotinD/issues/1689)) ([75196a2](https://github.com/kevinch3/NicotinD/commit/75196a2d736f96427d3b54ced79562c63dc78334)), closes [#1672](https://github.com/kevinch3/NicotinD/issues/1672), references [#1205](https://github.com/kevinch3/NicotinD/issues/1205) [#1672](https://github.com/kevinch3/NicotinD/issues/1672)
* **lyrics:** lyrics changes reach every device, and only LyricsService talks to the lyrics API ([#1708](https://github.com/kevinch3/NicotinD/issues/1708)) ([a4341fe](https://github.com/kevinch3/NicotinD/commit/a4341fee6d91157af9668b9a267ea72d9e29eaa1)), references [#1656](https://github.com/kevinch3/NicotinD/issues/1656) [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1666](https://github.com/kevinch3/NicotinD/issues/1666)
* **lyrics:** serialize sync-offset writes so the last tap wins ([#1705](https://github.com/kevinch3/NicotinD/issues/1705)) ([4a1b5fb](https://github.com/kevinch3/NicotinD/commit/4a1b5fb1bb6b18d1ed2d65f2e2d9e3850cc06172)), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1656](https://github.com/kevinch3/NicotinD/issues/1656)
* **now-playing:** each artist credit opens its own page ([#1688](https://github.com/kevinch3/NicotinD/issues/1688)) ([36b1d70](https://github.com/kevinch3/NicotinD/commit/36b1d70bc11814c950e7c866bab708a77bfb5254)), closes [#1655](https://github.com/kevinch3/NicotinD/issues/1655), references [#2](https://github.com/kevinch3/NicotinD/issues/2) [#3](https://github.com/kevinch3/NicotinD/issues/3)
* **player:** drop the like heart from the mini player; keep it on Now Playing ([#1701](https://github.com/kevinch3/NicotinD/issues/1701)) ([e1a4827](https://github.com/kevinch3/NicotinD/commit/e1a4827887b484dc96821b3751cd5db4909fecc5)), closes [#1650](https://github.com/kevinch3/NicotinD/issues/1650)
* **stats:** show genres as a true share of the period's plays ([#1692](https://github.com/kevinch3/NicotinD/issues/1692)) ([1de2755](https://github.com/kevinch3/NicotinD/commit/1de2755fcbbfde0d064ea691ac16d860e6e45302)), closes [#1670](https://github.com/kevinch3/NicotinD/issues/1670), references [pre-#1670](https://github.com/kevinch3/NicotinD/issues/1670) [#1670](https://github.com/kevinch3/NicotinD/issues/1670)
* **web,api:** never swap to a dead standby; log every 503 with its reason ([#1726](https://github.com/kevinch3/NicotinD/issues/1726)) ([#1750](https://github.com/kevinch3/NicotinD/issues/1750)) ([d3f097a](https://github.com/kevinch3/NicotinD/commit/d3f097a82fc98427facd42144d123be615be7efc))
* **web:** a long name on a mosaic tile scrolls to reveal itself ([#1719](https://github.com/kevinch3/NicotinD/issues/1719)) ([1af3809](https://github.com/kevinch3/NicotinD/commit/1af380993f8e383155f6bb5bab0dc448878a63a1)), closes [#1707](https://github.com/kevinch3/NicotinD/issues/1707), references [#1665](https://github.com/kevinch3/NicotinD/issues/1665)
* **web:** album and song covers through the helper; sweep guard ([#1725](https://github.com/kevinch3/NicotinD/issues/1725)) ([020c412](https://github.com/kevinch3/NicotinD/commit/020c412f764bc6c0aac8094f16343ec846d16d85)), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1652](https://github.com/kevinch3/NicotinD/issues/1652)
* **web:** anchor the toast stack above the measured mini player ([#1711](https://github.com/kevinch3/NicotinD/issues/1711)) ([819958d](https://github.com/kevinch3/NicotinD/commit/819958d4a53dadf6433072458ab1a205a8ac955c)), closes [#1699](https://github.com/kevinch3/NicotinD/issues/1699), references [#1699](https://github.com/kevinch3/NicotinD/issues/1699)
* **web:** blur only where the open sheet cannot cover it ([#1695](https://github.com/kevinch3/NicotinD/issues/1695)) ([251acfd](https://github.com/kevinch3/NicotinD/commit/251acfd85958d64c98d18bff08ad78f8f84a3b6d)), closes [#1649](https://github.com/kevinch3/NicotinD/issues/1649), references [#1646](https://github.com/kevinch3/NicotinD/issues/1646) [#1649](https://github.com/kevinch3/NicotinD/issues/1649)
* **web:** drop the bitrate line from the Now Playing sheet, keep it in Track info ([#1702](https://github.com/kevinch3/NicotinD/issues/1702)) ([47ac580](https://github.com/kevinch3/NicotinD/commit/47ac58000bc83e55b03de5bcdd53704a0cd984bb)), closes [#1661](https://github.com/kevinch3/NicotinD/issues/1661), references [#1700](https://github.com/kevinch3/NicotinD/issues/1700) [#1661](https://github.com/kevinch3/NicotinD/issues/1661)
* **web:** give the mini player room between the notch, transport and scrubber ([#1745](https://github.com/kevinch3/NicotinD/issues/1745)) ([6ac4603](https://github.com/kevinch3/NicotinD/commit/6ac4603a3d8ef5c08daaf7fbfed9146678bbe68b)), closes [#1743](https://github.com/kevinch3/NicotinD/issues/1743)
* **web:** import-from-folder is an Add-tab action, with a polished entry ([#1703](https://github.com/kevinch3/NicotinD/issues/1703)) ([d633752](https://github.com/kevinch3/NicotinD/commit/d633752cedf1700c4dd4db5a337ed986901035e4)), closes [#1664](https://github.com/kevinch3/NicotinD/issues/1664), references [#1664](https://github.com/kevinch3/NicotinD/issues/1664) [#1664](https://github.com/kevinch3/NicotinD/issues/1664)
* **web:** keep the artist tabs on one line on a phone, and translate the row ([#1720](https://github.com/kevinch3/NicotinD/issues/1720)) ([746a86e](https://github.com/kevinch3/NicotinD/commit/746a86ed651abab58f34c6c7396a7a4e13740a2d)), closes [#1636](https://github.com/kevinch3/NicotinD/issues/1636), references [#1636](https://github.com/kevinch3/NicotinD/issues/1636)
* **web:** make Extensions reachable from where an admin looks for it ([#1734](https://github.com/kevinch3/NicotinD/issues/1734)) ([#1756](https://github.com/kevinch3/NicotinD/issues/1756)) ([be8569a](https://github.com/kevinch3/NicotinD/commit/be8569a796c800eac31bb417e17a7fba06e9203c))
* **web:** on a phone every menu is a bottom sheet the thumb reaches ([#1721](https://github.com/kevinch3/NicotinD/issues/1721)) ([8e6f1e2](https://github.com/kevinch3/NicotinD/commit/8e6f1e2416041bb0bc109b5ba29eb13a684c7694)), closes [#1714](https://github.com/kevinch3/NicotinD/issues/1714), references [#1714](https://github.com/kevinch3/NicotinD/issues/1714)
* **web:** one anchor for the Shelves | Mosaic switch, icon tabs with active-only label ([#1693](https://github.com/kevinch3/NicotinD/issues/1693)) ([0821f13](https://github.com/kevinch3/NicotinD/commit/0821f138f1f6e0f937858c5cf5d389d94149ad7e)), closes [#1667](https://github.com/kevinch3/NicotinD/issues/1667), references [#1667](https://github.com/kevinch3/NicotinD/issues/1667)
* **web:** one completeness rule for the artist header and its tiles, re-read when a job lands ([#1723](https://github.com/kevinch3/NicotinD/issues/1723)) ([eebda90](https://github.com/kevinch3/NicotinD/commit/eebda9018166e833156a6e073c100bf2322680d0)), closes [#1627](https://github.com/kevinch3/NicotinD/issues/1627), references [#1627](https://github.com/kevinch3/NicotinD/issues/1627) [#1636](https://github.com/kevinch3/NicotinD/issues/1636) [#1636](https://github.com/kevinch3/NicotinD/issues/1636) [#1627](https://github.com/kevinch3/NicotinD/issues/1627)
* **web:** one cover URL helper with a live revision overlay ([#1706](https://github.com/kevinch3/NicotinD/issues/1706)) ([a2e53e3](https://github.com/kevinch3/NicotinD/commit/a2e53e36d13283f2ff4d1cf16a1a34dc03b366f3)), references [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#1666](https://github.com/kevinch3/NicotinD/issues/1666) [#237](https://github.com/kevinch3/NicotinD/issues/237)
* **web:** one randomUuid() door that works on plain-HTTP origins ([#1724](https://github.com/kevinch3/NicotinD/issues/1724)) ([#1747](https://github.com/kevinch3/NicotinD/issues/1747)) ([ae53c5e](https://github.com/kevinch3/NicotinD/commit/ae53c5e7ec4ea8974399cd9060d2cc7b75b356ad))
* **web:** radio variety is a Close·Medium·Far dial; Far applies the different strategy ([#1691](https://github.com/kevinch3/NicotinD/issues/1691)) ([3ed395f](https://github.com/kevinch3/NicotinD/commit/3ed395f97459c62806ec59c2d23af7cc4595710b)), closes [#1660](https://github.com/kevinch3/NicotinD/issues/1660), references [#1660](https://github.com/kevinch3/NicotinD/issues/1660)
* **web:** reserve the mini player's measured height at the end of every scrolled view ([#1698](https://github.com/kevinch3/NicotinD/issues/1698)) ([04221d9](https://github.com/kevinch3/NicotinD/commit/04221d98b86844b656f621256b62022ba9132824)), closes [#1694](https://github.com/kevinch3/NicotinD/issues/1694), references [#1694](https://github.com/kevinch3/NicotinD/issues/1694) [#1694](https://github.com/kevinch3/NicotinD/issues/1694)
* **web:** the Now Playing cover column clips its neighbours instead of scrolling to them ([#1766](https://github.com/kevinch3/NicotinD/issues/1766)) ([43002b2](https://github.com/kevinch3/NicotinD/commit/43002b25917ec2a52ddbd8bcad61366b68652700)), references [#1749](https://github.com/kevinch3/NicotinD/issues/1749)
* **web:** the Now Playing neighbour covers bleed to the screen edge and fade as the cover shrinks ([#1765](https://github.com/kevinch3/NicotinD/issues/1765)) ([103dbfe](https://github.com/kevinch3/NicotinD/commit/103dbfe495b37674e20b29e30964e9aa21c4492e))
* **web:** the setup submit shows it is working and cannot run twice ([#1736](https://github.com/kevinch3/NicotinD/issues/1736)) ([8699be8](https://github.com/kevinch3/NicotinD/commit/8699be806f4161b6884f9ca22cca576e1c85f376))
* **web:** the track-info sheet reads and writes lyrics through LyricsService ([#1696](https://github.com/kevinch3/NicotinD/issues/1696)) ([e8590ec](https://github.com/kevinch3/NicotinD/commit/e8590eca47df658e21fbe0a7ad53f77c4158131a)), references [#1656](https://github.com/kevinch3/NicotinD/issues/1656) [#1666](https://github.com/kevinch3/NicotinD/issues/1666)

### Performance

* **covers:** a versioned cover URL is cached for a year, immutable ([#1764](https://github.com/kevinch3/NicotinD/issues/1764)) ([ef2ebf4](https://github.com/kevinch3/NicotinD/commit/ef2ebf456e589aee46933935b695dd11684dcd88)), references [#1752](https://github.com/kevinch3/NicotinD/issues/1752)
## [0.8.125](https://github.com/kevinch3/NicotinD/compare/v0.8.124...v0.8.125) (2026-11-07)

### Bug Fixes

* **web:** anchor bottom chrome to the real screen bottom on iOS standalone ([#1648](https://github.com/kevinch3/NicotinD/issues/1648)) ([5e4955a](https://github.com/kevinch3/NicotinD/commit/5e4955a73c8cc679fbf908b3eb4db0f73342f0fe)), closes [#1646](https://github.com/kevinch3/NicotinD/issues/1646), references [#1645](https://github.com/kevinch3/NicotinD/issues/1645)
* **web:** scroll <main>, not the document, so the player stays pinned on iOS PWA ([#1646](https://github.com/kevinch3/NicotinD/issues/1646)) ([fcf5554](https://github.com/kevinch3/NicotinD/commit/fcf5554d963d4f8406d1c419a075b4191d72fb69)), references [#1645](https://github.com/kevinch3/NicotinD/issues/1645)
## [0.8.124](https://github.com/kevinch3/NicotinD/compare/v0.8.123...v0.8.124) (2026-11-06)

### Features

* **web:** compact the library tab bar and toolbar into one line each ([#1637](https://github.com/kevinch3/NicotinD/issues/1637)) ([fd2b449](https://github.com/kevinch3/NicotinD/commit/fd2b44952413a076520a628eaf4346c93ada8e5d))
* **web:** lift the mini player off the page and slim its scrubber ([#1644](https://github.com/kevinch3/NicotinD/issues/1644)) ([1df2083](https://github.com/kevinch3/NicotinD/commit/1df208341df8bcb107e71b9e8b0afe7f30fb6c95)), references [#1635](https://github.com/kevinch3/NicotinD/issues/1635) [#1638](https://github.com/kevinch3/NicotinD/issues/1638)
* **web:** mosaic depth and fisheye — tile shadows, glass menu, tap to centre ([#1639](https://github.com/kevinch3/NicotinD/issues/1639)) ([3185b45](https://github.com/kevinch3/NicotinD/commit/3185b458888a36fe92bf47f8ada3fc7c9d43cd9c)), references [#1638](https://github.com/kevinch3/NicotinD/issues/1638) [#1638](https://github.com/kevinch3/NicotinD/issues/1638)

### Bug Fixes

* **acquisition:** queue interactive hunts in core so a burst of Get clicks stops timing out ([#1628](https://github.com/kevinch3/NicotinD/issues/1628)) ([8d32365](https://github.com/kevinch3/NicotinD/commit/8d323657c85e947beba8dbfcc2cb26276df696a3))
* **release:** publish once the APKs are up, even if a desktop job failed ([#1634](https://github.com/kevinch3/NicotinD/issues/1634)) ([eadbb88](https://github.com/kevinch3/NicotinD/commit/eadbb884fae1567ac425a1cd546ba33657a60000)), closes [#1631](https://github.com/kevinch3/NicotinD/issues/1631), references [#1629](https://github.com/kevinch3/NicotinD/issues/1629)
* **web:** a tap on a mosaic tile plays it on touch, and tiles size sub-linearly with the screen ([#1643](https://github.com/kevinch3/NicotinD/issues/1643)) ([9bfdb92](https://github.com/kevinch3/NicotinD/commit/9bfdb9236123fcc3849e0023d20dd8d06ea8a35f)), closes [#1642](https://github.com/kevinch3/NicotinD/issues/1642)
* **web:** register theme-surface-2, theme-base and theme-hover so /NN modifiers emit ([#1641](https://github.com/kevinch3/NicotinD/issues/1641)) ([e5f1517](https://github.com/kevinch3/NicotinD/commit/e5f15170bd0dd361a0376b896dc0b9124c5833c9)), closes [#1640](https://github.com/kevinch3/NicotinD/issues/1640)
## [0.8.123](https://github.com/kevinch3/NicotinD/compare/v0.8.122...v0.8.123) (2026-11-06)

### Bug Fixes

* **slskd:** run slskd 0.26.2, which retries and resumes transient download failures ([#1630](https://github.com/kevinch3/NicotinD/issues/1630)) ([524c7cc](https://github.com/kevinch3/NicotinD/commit/524c7cce810f014633e6678a3a410272016b7bd7)), references [#1021](https://github.com/kevinch3/NicotinD/issues/1021)
## [0.8.122](https://github.com/kevinch3/NicotinD/compare/v0.8.121...v0.8.122) (2026-11-05)

### Features

* **downloads:** retry a failed album, group failure toasts, trust a file's own album tag ([#1618](https://github.com/kevinch3/NicotinD/issues/1618)) ([83a512d](https://github.com/kevinch3/NicotinD/commit/83a512d6f2587abce7c7c0a332ada256bc2aa816)), closes [#1511](https://github.com/kevinch3/NicotinD/issues/1511) [#1509](https://github.com/kevinch3/NicotinD/issues/1509) [#1540](https://github.com/kevinch3/NicotinD/issues/1540) [#1437](https://github.com/kevinch3/NicotinD/issues/1437), references [#1511](https://github.com/kevinch3/NicotinD/issues/1511) [#1509](https://github.com/kevinch3/NicotinD/issues/1509)

### Bug Fixes

* **ci:** rebuild a reused analysis image when a fix lands after its release ([#1617](https://github.com/kevinch3/NicotinD/issues/1617)) ([09db16f](https://github.com/kevinch3/NicotinD/commit/09db16f89e1ebf5751d13585fdfece97dfc59bb7)), closes [#1477](https://github.com/kevinch3/NicotinD/issues/1477)
* **library:** a joint-credit card offers no split it cannot stand behind ([#1621](https://github.com/kevinch3/NicotinD/issues/1621)) ([ff53527](https://github.com/kevinch3/NicotinD/commit/ff535275533809ca3309e05cf9aaa06ea695902c)), closes [#1613](https://github.com/kevinch3/NicotinD/issues/1613)
* **library:** carry song-level review flags across an id change ([#1614](https://github.com/kevinch3/NicotinD/issues/1614)) ([79d0a4d](https://github.com/kevinch3/NicotinD/commit/79d0a4d1f0f73512aab67470e1ef93e8a6dd6914)), closes [#1475](https://github.com/kevinch3/NicotinD/issues/1475)
* **library:** place a URL rip by fingerprint, and stop an unlinked match disabling it ([#1622](https://github.com/kevinch3/NicotinD/issues/1622)) ([bbf9748](https://github.com/kevinch3/NicotinD/commit/bbf974802087f2bb1a00a8db8dfe02c5932c83a3)), closes [#1583](https://github.com/kevinch3/NicotinD/issues/1583), references [#951](https://github.com/kevinch3/NicotinD/issues/951) [#1583](https://github.com/kevinch3/NicotinD/issues/1583)
* **library:** the Opus cover cap is a size budget now, not a reader limit ([#1620](https://github.com/kevinch3/NicotinD/issues/1620)) ([0c3ecd4](https://github.com/kevinch3/NicotinD/commit/0c3ecd47474d3f685617067f969cbd388193d9c1)), closes [#1496](https://github.com/kevinch3/NicotinD/issues/1496)
* **lidarr:** an outage is not an absence, and boot provisioning waits for Lidarr ([#1615](https://github.com/kevinch3/NicotinD/issues/1615)) ([dc95ffa](https://github.com/kevinch3/NicotinD/commit/dc95ffae5df8f43196f6d036a5f12acfb31821db)), closes [#1582](https://github.com/kevinch3/NicotinD/issues/1582) [#1591](https://github.com/kevinch3/NicotinD/issues/1591)
* **web:** one tap on the update strip, and it says which build it loads ([#1619](https://github.com/kevinch3/NicotinD/issues/1619)) ([71d33ea](https://github.com/kevinch3/NicotinD/commit/71d33eaae9d3b1e7849377d25daeb49715d44655)), closes [#1596](https://github.com/kevinch3/NicotinD/issues/1596)
## [0.8.121](https://github.com/kevinch3/NicotinD/compare/v0.8.120...v0.8.121) (2026-11-04)

### Features

* **curation:** detect joint artist credits and resolve them in one tap ([#1604](https://github.com/kevinch3/NicotinD/issues/1604)) ([6402947](https://github.com/kevinch3/NicotinD/commit/6402947df64329db337cc5a03d8e03dc3bb469cc)), closes [#1600](https://github.com/kevinch3/NicotinD/issues/1600), references [#864](https://github.com/kevinch3/NicotinD/issues/864) [#1526](https://github.com/kevinch3/NicotinD/issues/1526)
* **library:** artist page names its main genres, with the split behind an About block ([#1605](https://github.com/kevinch3/NicotinD/issues/1605)) ([090dcfc](https://github.com/kevinch3/NicotinD/commit/090dcfcbc78c506d0202d41ef95a3e3b86235dbd)), references [#1572](https://github.com/kevinch3/NicotinD/issues/1572)

### Bug Fixes

* **library:** a full scan replaces a changed album credit set ([#1603](https://github.com/kevinch3/NicotinD/issues/1603)) ([a370552](https://github.com/kevinch3/NicotinD/commit/a370552e4b1b5c563de2cc3e2c15c7770f4b7a3f)), closes [#1598](https://github.com/kevinch3/NicotinD/issues/1598)
* **library:** a Lidarr re-check keeps a decision, and a resolved card closes itself ([#1611](https://github.com/kevinch3/NicotinD/issues/1611)) ([9ff1abd](https://github.com/kevinch3/NicotinD/commit/9ff1abd03c8b938c93d1999d31de5781faff62ad)), closes [#1607](https://github.com/kevinch3/NicotinD/issues/1607) [#1610](https://github.com/kevinch3/NicotinD/issues/1610)
* **library:** read the artist list a file already carries ([#1612](https://github.com/kevinch3/NicotinD/issues/1612)) ([b22149f](https://github.com/kevinch3/NicotinD/commit/b22149f4baf4f29bc10e554642677dd8d279ce10)), closes [#1601](https://github.com/kevinch3/NicotinD/issues/1601)
* **library:** split a joint credit on one known name, and list artists with albums ([#1608](https://github.com/kevinch3/NicotinD/issues/1608)) ([0608296](https://github.com/kevinch3/NicotinD/commit/0608296380f3d4801f987d6fad37305635a56c7f)), closes [#1600](https://github.com/kevinch3/NicotinD/issues/1600) [#1526](https://github.com/kevinch3/NicotinD/issues/1526), references [#864](https://github.com/kevinch3/NicotinD/issues/864) [#1526](https://github.com/kevinch3/NicotinD/issues/1526)
* **radio:** radio and recent plays send every credited artist to the player ([#1602](https://github.com/kevinch3/NicotinD/issues/1602)) ([4280748](https://github.com/kevinch3/NicotinD/commit/42807487162744b2ef214fc5a6be942541070163)), closes [#1597](https://github.com/kevinch3/NicotinD/issues/1597)
* **web:** make the PWA update check compare builds and verify the reload ([#1595](https://github.com/kevinch3/NicotinD/issues/1595)) ([82b9a78](https://github.com/kevinch3/NicotinD/commit/82b9a78d21e3f5251e98acbebceade9c53b0faea))
## [0.8.120](https://github.com/kevinch3/NicotinD/compare/v0.8.119...v0.8.120) (2026-11-03)

### Bug Fixes

* **web:** stop the background loops that overheat the iOS PWA offline ([#1593](https://github.com/kevinch3/NicotinD/issues/1593)) ([6e49c77](https://github.com/kevinch3/NicotinD/commit/6e49c77dd96d4f3992ec1e8286da46dfed2f588d))
## [0.8.119](https://github.com/kevinch3/NicotinD/compare/v0.8.118...v0.8.119) (2026-10-28)

### Bug Fixes

* **lidarr:** file artists under an empty metadata root, never the music library ([#1588](https://github.com/kevinch3/NicotinD/issues/1588)) ([d3aff33](https://github.com/kevinch3/NicotinD/commit/d3aff331440f607b6bb73fca712147e228fa3651)), closes [#1580](https://github.com/kevinch3/NicotinD/issues/1580)
* **lidarr:** stop re-asking Lidarr for unresolvable portraits and back off while it fails ([#1589](https://github.com/kevinch3/NicotinD/issues/1589)) ([c9e8bf4](https://github.com/kevinch3/NicotinD/commit/c9e8bf487205b3dd9cdb430454aa545bd736c2cc)), closes [#1581](https://github.com/kevinch3/NicotinD/issues/1581)
## [0.8.118](https://github.com/kevinch3/NicotinD/compare/v0.8.117...v0.8.118) (2026-10-26)

### Bug Fixes

* **web:** swipe-to-skip works across the full player and leaves the mini bar ([#1574](https://github.com/kevinch3/NicotinD/issues/1574)) ([a4619dd](https://github.com/kevinch3/NicotinD/commit/a4619dde0630c0efb10b043ef2f086bfae1a74ef)), closes [#1573](https://github.com/kevinch3/NicotinD/issues/1573)
## [0.8.117](https://github.com/kevinch3/NicotinD/compare/v0.8.116...v0.8.117) (2026-10-24)

### Features

* **demo:** product tour GIF, generated demo catalog, and source names from addon manifests ([#1559](https://github.com/kevinch3/NicotinD/issues/1559)) ([77a30fa](https://github.com/kevinch3/NicotinD/commit/77a30fa21142ccc409fa3bb3cf6e923063309bd4))

### Bug Fixes

* **acquisition:** hold an album across the addon call, so two Gets cannot both pass the guard ([#1571](https://github.com/kevinch3/NicotinD/issues/1571)) ([fcd54db](https://github.com/kevinch3/NicotinD/commit/fcd54db1dfae5b57127c1633f82dff1d00335e97))
* **catalog:** an artist Lidarr already has shows its own discography on the Add page ([#1569](https://github.com/kevinch3/NicotinD/issues/1569)) ([c517a05](https://github.com/kevinch3/NicotinD/commit/c517a056294e4b94348bd5d6eb59b8d5189b8458)), closes [#1566](https://github.com/kevinch3/NicotinD/issues/1566)
* **deps:** bump zod to 4.6.6 for the oversized-collection memory advisory ([#1570](https://github.com/kevinch3/NicotinD/issues/1570)) ([d7efe1a](https://github.com/kevinch3/NicotinD/commit/d7efe1a686314eb550940abe6ab8c7761c1014cc))
* **downloads:** a folder grab lists each file once, by its own name ([#1557](https://github.com/kevinch3/NicotinD/issues/1557)) ([e20ecbc](https://github.com/kevinch3/NicotinD/commit/e20ecbc2136d4c0ee504100462fe1a2e244bee8d)), references [#1540](https://github.com/kevinch3/NicotinD/issues/1540)
* **library:** an owned album's track count ignores featuring credits, and never reads 0/N ([#1567](https://github.com/kevinch3/NicotinD/issues/1567)) ([8ce827b](https://github.com/kevinch3/NicotinD/commit/8ce827bc8df389262a924a3f17a134e0c3d3dcca)), closes [#1565](https://github.com/kevinch3/NicotinD/issues/1565)
* **web:** a failed one-click Get stays on screen, and the countdown names its pick ([#1560](https://github.com/kevinch3/NicotinD/issues/1560)) ([485ef61](https://github.com/kevinch3/NicotinD/commit/485ef6186d9e9c766e3e7fe0243504e538b5cdcf)), closes [#1543](https://github.com/kevinch3/NicotinD/issues/1543)
* **web:** a genre grab-bag folder ranks below the albums, whatever its slots ([#1562](https://github.com/kevinch3/NicotinD/issues/1562)) ([56c033f](https://github.com/kevinch3/NicotinD/commit/56c033feff6834c4f2d642930bcb5abbcc7d977b)), closes [#1541](https://github.com/kevinch3/NicotinD/issues/1541)
* **web:** confirm "Download all", name the cancel dialog's choices, one "Get" verb ([#1558](https://github.com/kevinch3/NicotinD/issues/1558)) ([0b7a239](https://github.com/kevinch3/NicotinD/commit/0b7a2395b6fdcfd3a4c06cd041bffb6e331f4cff)), closes [#1542](https://github.com/kevinch3/NicotinD/issues/1542)
* **web:** result rows merge an artist-prefixed copy, name an untagged artist, and highlight less ([#1568](https://github.com/kevinch3/NicotinD/issues/1568)) ([ac5f68f](https://github.com/kevinch3/NicotinD/commit/ac5f68f9d3dd2ea480968873a5999b70de864e55)), closes [#1537](https://github.com/kevinch3/NicotinD/issues/1537), references [#1537](https://github.com/kevinch3/NicotinD/issues/1537)
* **web:** the Add tab restores its album cards, and a search keeps the history ([#1564](https://github.com/kevinch3/NicotinD/issues/1564)) ([0b67259](https://github.com/kevinch3/NicotinD/commit/0b6725958a4710ba8051f55b4a01079a1fd35d21)), closes [#1544](https://github.com/kevinch3/NicotinD/issues/1544) [#1563](https://github.com/kevinch3/NicotinD/issues/1563), references [#1563](https://github.com/kevinch3/NicotinD/issues/1563)
## [0.8.116](https://github.com/kevinch3/NicotinD/compare/v0.8.115...v0.8.116) (2026-10-23)

### Features

* **web:** album cards show what the provider holds, and albums only it has ([#1554](https://github.com/kevinch3/NicotinD/issues/1554)) ([70b3d4b](https://github.com/kevinch3/NicotinD/commit/70b3d4b371ebc1d3f2a19483534645c2f68577bc)), closes [#1538](https://github.com/kevinch3/NicotinD/issues/1538), references [#1541](https://github.com/kevinch3/NicotinD/issues/1541) [#1542](https://github.com/kevinch3/NicotinD/issues/1542)
## [0.8.115](https://github.com/kevinch3/NicotinD/compare/v0.8.114...v0.8.115) (2026-10-23)

### Features

* **acquisition:** one album identity and one duplicate guard for every Get ([#1549](https://github.com/kevinch3/NicotinD/issues/1549)) ([dc4a6da](https://github.com/kevinch3/NicotinD/commit/dc4a6da6afa39734f9ff125b78a9b1403e240d67)), references [#1539](https://github.com/kevinch3/NicotinD/issues/1539) [#1540](https://github.com/kevinch3/NicotinD/issues/1540)
* **web:** show an album's download on every Get surface, whichever lane started it ([#1552](https://github.com/kevinch3/NicotinD/issues/1552)) ([337c1c7](https://github.com/kevinch3/NicotinD/commit/337c1c7140a4cbbcd46bdf9933f717551165ddb8)), closes [#1539](https://github.com/kevinch3/NicotinD/issues/1539)

### Bug Fixes

* **acquisition:** a replayed key naming a deleted job no longer 500s hunt-download ([#1510](https://github.com/kevinch3/NicotinD/issues/1510)) ([0011fb7](https://github.com/kevinch3/NicotinD/commit/0011fb7fdf8d53485a3cfeb7c1307c59da8281cd))
* **api:** apply a curator's artist split even when no delimiter separates the names ([#1523](https://github.com/kevinch3/NicotinD/issues/1523)) ([d74bcbe](https://github.com/kevinch3/NicotinD/commit/d74bcbea3876fdcf5387578a0de7ad66da748929))
* **web:** confirm "Cancel all" and give it a slot "Clear finished" can't slide into ([#1512](https://github.com/kevinch3/NicotinD/issues/1512)) ([b2b0166](https://github.com/kevinch3/NicotinD/commit/b2b0166b40362d525c2aa37bc7f8713a701e5b94)), references [#1511](https://github.com/kevinch3/NicotinD/issues/1511)
* **web:** keep modal close buttons and actions on screen on phones, and hide the artist genre editor ([#1524](https://github.com/kevinch3/NicotinD/issues/1524)) ([060efac](https://github.com/kevinch3/NicotinD/commit/060efacec7c225ed9b4e55631745b118432c8d9f))
* **web:** rank acquire results by relevance to the query ([#1548](https://github.com/kevinch3/NicotinD/issues/1548)) ([17eb028](https://github.com/kevinch3/NicotinD/commit/17eb028c19b939af5f6bf2a6f50f9a747a07021b)), references [#1537](https://github.com/kevinch3/NicotinD/issues/1537)
* **web:** send the media token with catalog covers ([#1546](https://github.com/kevinch3/NicotinD/issues/1546)) ([fd19287](https://github.com/kevinch3/NicotinD/commit/fd1928738192a6700606342e868a98795f1c3b32)), closes [#1536](https://github.com/kevinch3/NicotinD/issues/1536)

### Performance

* **api:** curation fixes re-bucket only what they touch instead of rescanning the whole library ([#1527](https://github.com/kevinch3/NicotinD/issues/1527)) ([26d9e37](https://github.com/kevinch3/NicotinD/commit/26d9e3761bb66f71328a89dbb5f1e7e7983b9549)), closes [#1521](https://github.com/kevinch3/NicotinD/issues/1521) [#1521](https://github.com/kevinch3/NicotinD/issues/1521), references [#1520](https://github.com/kevinch3/NicotinD/issues/1520) [#1521](https://github.com/kevinch3/NicotinD/issues/1521) [#1521](https://github.com/kevinch3/NicotinD/issues/1521) [#1521](https://github.com/kevinch3/NicotinD/issues/1521)
## [0.8.114](https://github.com/kevinch3/NicotinD/compare/v0.8.113...v0.8.114) (2026-10-22)

### Bug Fixes

* **deps:** bump hono to 4.13.13 for GHSA-5r4p-p66f-jhc7 ([#1529](https://github.com/kevinch3/NicotinD/issues/1529)) ([f5978d3](https://github.com/kevinch3/NicotinD/commit/f5978d32ccdb359d1461f2b4b1b11db5ea897b31))
* **web:** keep the iOS queue advancing in the background and recover a stalled far seek ([#1528](https://github.com/kevinch3/NicotinD/issues/1528)) ([707bcb6](https://github.com/kevinch3/NicotinD/commit/707bcb6ef2232901f85ca7a4eafa204b3c6aa5f7))
## [0.8.113](https://github.com/kevinch3/NicotinD/compare/v0.8.112...v0.8.113) (2026-10-18)

### Features

* **api:** add a refiner:auto agent token the server polices for unattended curation ([#1517](https://github.com/kevinch3/NicotinD/issues/1517)) ([8705978](https://github.com/kevinch3/NicotinD/commit/87059783c1d51a5ac28bb3f1703c3cef75d63cd1))
* **curation:** add a song-genre card effect, so a genre proposal applies in one tap ([#1518](https://github.com/kevinch3/NicotinD/issues/1518)) ([3585523](https://github.com/kevinch3/NicotinD/commit/3585523a9143813babf6c65b712b2b3ecf34b3e0))
* **curation:** add the curator runner for scheduled genre curation with any model ([#1519](https://github.com/kevinch3/NicotinD/issues/1519)) ([9a2fd70](https://github.com/kevinch3/NicotinD/commit/9a2fd70e193cef6d8ca2b1b31c5ca1e87a05c9cb))

### Bug Fixes

* **api:** label genre worklist rows with the artist, and let agents narrow the health report ([#1515](https://github.com/kevinch3/NicotinD/issues/1515)) ([a15a9b1](https://github.com/kevinch3/NicotinD/commit/a15a9b15b9dfc3659fa10e81ecb695074a094250))
## [0.8.112](https://github.com/kevinch3/NicotinD/compare/v0.8.111...v0.8.112) (2026-10-16)

### Features

* **api:** serve an OpenSubsonic API at /rest for Music Assistant and Subsonic apps ([#1513](https://github.com/kevinch3/NicotinD/issues/1513)) ([89dd3a0](https://github.com/kevinch3/NicotinD/commit/89dd3a0ac032077a04b9d67e9416d2e3ae4eb890))
## [0.8.111](https://github.com/kevinch3/NicotinD/compare/v0.8.110...v0.8.111) (2026-10-11)

### Bug Fixes

* **mobile:** contact no server before the user picks one ([#1501](https://github.com/kevinch3/NicotinD/issues/1501)) ([9a5b1e2](https://github.com/kevinch3/NicotinD/commit/9a5b1e2ebd7ac28d2bb3952ab61514e5358726a3))
* **mobile:** load no Sentry in the Capacitor apps, which sent a session per launch ([#1504](https://github.com/kevinch3/NicotinD/issues/1504)) ([7260836](https://github.com/kevinch3/NicotinD/commit/7260836129cd9dc1e8d3dc8924d3944e34c8024a))
* **mobile:** show the in-app updater only for a sideload, not for every non-store installer ([#1505](https://github.com/kevinch3/NicotinD/issues/1505)) ([dccc07b](https://github.com/kevinch3/NicotinD/commit/dccc07b0736a4a3a5496b1de2597b0733cb7303e))
## [0.8.110](https://github.com/kevinch3/NicotinD/compare/v0.8.109...v0.8.110) (2026-10-09)

### Bug Fixes

* **deps:** bump music-metadata to 11.16.1 for three advisories that crash or hang the scanner ([#1497](https://github.com/kevinch3/NicotinD/issues/1497)) ([4eba51b](https://github.com/kevinch3/NicotinD/commit/4eba51bc73e632f8e83e5a59ee867d0dd5098841)), references [#1496](https://github.com/kevinch3/NicotinD/issues/1496)
## [0.8.109](https://github.com/kevinch3/NicotinD/compare/v0.8.108...v0.8.109) (2026-10-07)

### Bug Fixes

* **release:** bind a published release to its tag, not the draft's untagged placeholder ([#1494](https://github.com/kevinch3/NicotinD/issues/1494)) ([be3d8e2](https://github.com/kevinch3/NicotinD/commit/be3d8e21c39ac0b4c46fb712967cf360cb937aa0)), references [#1493](https://github.com/kevinch3/NicotinD/issues/1493)

### Performance

* **mobile:** enable R8 for the release APK, as F-Droid's reviewer asked ([#1492](https://github.com/kevinch3/NicotinD/issues/1492)) ([fdf9b32](https://github.com/kevinch3/NicotinD/commit/fdf9b3267df0e9d11eec77ca70c934fa2bddee1a)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.108](https://github.com/kevinch3/NicotinD/compare/v0.8.107...v0.8.108) (2026-10-06)

### Features

* **library:** related artists on the artist page from audio centroids ([#1489](https://github.com/kevinch3/NicotinD/issues/1489)) ([5513a17](https://github.com/kevinch3/NicotinD/commit/5513a17ab3a94c7b001b9fb1c27a75a715343cae)), references [#1486](https://github.com/kevinch3/NicotinD/issues/1486) [#1484](https://github.com/kevinch3/NicotinD/issues/1484)

### Bug Fixes

* **deps:** bump sharp to 0.35.5 and fast-copy to 4.1.2 for the audit advisories ([#1488](https://github.com/kevinch3/NicotinD/issues/1488)) ([0d0c65b](https://github.com/kevinch3/NicotinD/commit/0d0c65bfdc159c9d6eb6b3547d12440861da7724)), references [#1487](https://github.com/kevinch3/NicotinD/issues/1487)
* **enrichment:** re-embed songs with a missing or stale vector, keep tag writes from re-staling it ([#1490](https://github.com/kevinch3/NicotinD/issues/1490)) ([f062d7a](https://github.com/kevinch3/NicotinD/commit/f062d7ab904a0a82aba93214e29681ace3db8fc8)), references [#1485](https://github.com/kevinch3/NicotinD/issues/1485)
## [0.8.107](https://github.com/kevinch3/NicotinD/compare/v0.8.106...v0.8.107) (2026-10-02)

### Bug Fixes

* **completeness:** an owned title owns only its own track, so a neighbour is hunted ([#1473](https://github.com/kevinch3/NicotinD/issues/1473)) ([#1483](https://github.com/kevinch3/NicotinD/issues/1483)) ([8bc65a9](https://github.com/kevinch3/NicotinD/commit/8bc65a9567482842494520fe14813313a2f8c929)), references [#1468](https://github.com/kevinch3/NicotinD/issues/1468)
* **deps:** bump Angular to 22.2.1 for the router SSR advisory GHSA-ff3f-86qr-9cv3 ([#1482](https://github.com/kevinch3/NicotinD/issues/1482)) ([8c72c82](https://github.com/kevinch3/NicotinD/commit/8c72c8295002c2a2ee7f9d989a37827aa7cc2f19))
## [0.8.106](https://github.com/kevinch3/NicotinD/compare/v0.8.105...v0.8.106) (2026-09-30)

### Features

* **library:** migrate existing multi-disc files to D-NN, carrying song ids ([#1474](https://github.com/kevinch3/NicotinD/issues/1474)) ([73aa786](https://github.com/kevinch3/NicotinD/commit/73aa78609aed4ffce04028713d64f653fe2caf77)), closes [#1392](https://github.com/kevinch3/NicotinD/issues/1392), references [#1393](https://github.com/kevinch3/NicotinD/issues/1393)
* **monitoring:** page on kpc load spikes and severe event-loop blocks from the droplet probe ([#1470](https://github.com/kevinch3/NicotinD/issues/1470)) ([6b9e37c](https://github.com/kevinch3/NicotinD/commit/6b9e37ce531b82d94e0637d5ebf00e9db18981b6)), closes [#1143](https://github.com/kevinch3/NicotinD/issues/1143)

### Bug Fixes

* **acquisition:** a missing-track hunt takes the wanted title, not a longer neighbour ([#1471](https://github.com/kevinch3/NicotinD/issues/1471)) ([71037ae](https://github.com/kevinch3/NicotinD/commit/71037aea2dd36a5dc8c54522c1b4a92281dd315c)), closes [#1468](https://github.com/kevinch3/NicotinD/issues/1468), references [#1468](https://github.com/kevinch3/NicotinD/issues/1468) [#1468](https://github.com/kevinch3/NicotinD/issues/1468)
* **ci:** refresh the apt layer in the edge image build too ([#1476](https://github.com/kevinch3/NicotinD/issues/1476)) ([08df709](https://github.com/kevinch3/NicotinD/commit/08df7090d53aba4ba1ce35a2d0219b800edf014d)), references [#1462](https://github.com/kevinch3/NicotinD/issues/1462) [#1470](https://github.com/kevinch3/NicotinD/issues/1470) [#1471](https://github.com/kevinch3/NicotinD/issues/1471) [#1474](https://github.com/kevinch3/NicotinD/issues/1474) [#730](https://github.com/kevinch3/NicotinD/issues/730) [#730](https://github.com/kevinch3/NicotinD/issues/730)
* **ci:** upgrade Debian packages in the analysis image, refreshed per run ([#1478](https://github.com/kevinch3/NicotinD/issues/1478)) ([daeb61e](https://github.com/kevinch3/NicotinD/commit/daeb61e8524836ba29edffeaddba80731a248a2a)), references [#1477](https://github.com/kevinch3/NicotinD/issues/1477)
* **library:** count unindexed files as a level, not prune-stamped cache rows ([#1480](https://github.com/kevinch3/NicotinD/issues/1480)) ([03c0164](https://github.com/kevinch3/NicotinD/commit/03c0164eb085caf1d45f395ddd7f2b0c6e4181dd)), closes [#1479](https://github.com/kevinch3/NicotinD/issues/1479)
## [0.8.105](https://github.com/kevinch3/NicotinD/compare/v0.8.104...v0.8.105) (2026-09-29)

### Features

* **release:** batch public releases; deploy every green master commit as edge ([#1456](https://github.com/kevinch3/NicotinD/issues/1456)) ([aeadf56](https://github.com/kevinch3/NicotinD/commit/aeadf5686e08138c35d3e8a20d7c08bd1db6c651))
* **web:** list confirmed-incomplete albums once, in Incomplete Albums ([#1466](https://github.com/kevinch3/NicotinD/issues/1466)) ([638bb13](https://github.com/kevinch3/NicotinD/commit/638bb13dbe5fadddbb7c749fe5ab9513e264ef56))

### Bug Fixes

* **acquisition:** pick a candidate folder that covers a wanted track ([#1467](https://github.com/kevinch3/NicotinD/issues/1467)) ([cfa00b4](https://github.com/kevinch3/NicotinD/commit/cfa00b4a3845c9ed357e8e9f9995a9c1e4817d9b))
* **admin:** say a queued library rescan has started, not completed ([#1463](https://github.com/kevinch3/NicotinD/issues/1463)) ([1fb6327](https://github.com/kevinch3/NicotinD/commit/1fb632703ff25bcfd343bdb1d83a8febc5cabdfe)), references [#622](https://github.com/kevinch3/NicotinD/issues/622)
* **admin:** source Incomplete Albums from the health report's confirmed worklist ([#1453](https://github.com/kevinch3/NicotinD/issues/1453)) ([08de45e](https://github.com/kevinch3/NicotinD/commit/08de45e39191183c2b7bb0ca4ef6d9f2e5be9aab)), references [#1080](https://github.com/kevinch3/NicotinD/issues/1080)
* **api:** allow PATCH in native-app CORS so the home view switch persists ([#1464](https://github.com/kevinch3/NicotinD/issues/1464)) ([8ca7b07](https://github.com/kevinch3/NicotinD/commit/8ca7b07c9fa0aa8072becd827050630bff6a9118))
* **ci:** seed the analysis edge image from a release that has one ([#1457](https://github.com/kevinch3/NicotinD/issues/1457)) ([b78e7ef](https://github.com/kevinch3/NicotinD/commit/b78e7ef2fa42b83020b306fcd9bcc14716a5d8b0))
## [0.8.104](https://github.com/kevinch3/NicotinD/compare/v0.8.103...v0.8.104) (2026-09-28)

### Features

* **deploy:** one host-deploy workflow with rollback, hold and a pre-deploy snapshot ([#1455](https://github.com/kevinch3/NicotinD/issues/1455)) ([99cecfa](https://github.com/kevinch3/NicotinD/commit/99cecfa468cea9cfe7eda622533a2542b9321964)), references [#457](https://github.com/kevinch3/NicotinD/issues/457)
## [0.8.103](https://github.com/kevinch3/NicotinD/compare/v0.8.102...v0.8.103) (2026-09-28)

### Bug Fixes

* **release:** publish a GitHub Release only once its artifacts are attached ([#1454](https://github.com/kevinch3/NicotinD/issues/1454)) ([70c4e7f](https://github.com/kevinch3/NicotinD/commit/70c4e7f410225057717aa5d8cd94682f44543556))
## [0.8.102](https://github.com/kevinch3/NicotinD/compare/v0.8.101...v0.8.102) (2026-09-28)

### Bug Fixes

* **release:** check the release commit before pushing it, and stop re-running CI on it ([#1449](https://github.com/kevinch3/NicotinD/issues/1449)) ([b292a9b](https://github.com/kevinch3/NicotinD/commit/b292a9b1cc9dd9efe95b256949a6e205e634186f))
## [0.8.101](https://github.com/kevinch3/NicotinD/compare/v0.8.100...v0.8.101) (2026-09-28)

### Bug Fixes

* **deploy:** smoke and scan the shipped image before any floating tag moves ([#1447](https://github.com/kevinch3/NicotinD/issues/1447)) ([1a8843d](https://github.com/kevinch3/NicotinD/commit/1a8843da01beba06b1b1da007923a1fb51884c45)), references [#457](https://github.com/kevinch3/NicotinD/issues/457)
## [0.8.100](https://github.com/kevinch3/NicotinD/compare/v0.8.99...v0.8.100) (2026-09-28)

### Features

* **web:** per-album live hunt status on album cards ([#1442](https://github.com/kevinch3/NicotinD/issues/1442)) ([f4e6996](https://github.com/kevinch3/NicotinD/commit/f4e69968a5484d2bfd90cd37efbd4992e99b5258)), references [#1049](https://github.com/kevinch3/NicotinD/issues/1049)
## [0.8.99](https://github.com/kevinch3/NicotinD/compare/v0.8.98...v0.8.99) (2026-09-28)

### Features

* **monitoring:** persist event-loop block events ([#1445](https://github.com/kevinch3/NicotinD/issues/1445)) ([848c863](https://github.com/kevinch3/NicotinD/commit/848c863ccef3301ea0f9ca523d46880fd0710958)), closes [#1443](https://github.com/kevinch3/NicotinD/issues/1443), references [#1058](https://github.com/kevinch3/NicotinD/issues/1058) [#1443](https://github.com/kevinch3/NicotinD/issues/1443) [#1058](https://github.com/kevinch3/NicotinD/issues/1058)
## [0.8.98](https://github.com/kevinch3/NicotinD/compare/v0.8.97...v0.8.98) (2026-09-28)

### Bug Fixes

* **library:** judge artist-identity coverage on artist_key and store identity text NFC ([#1441](https://github.com/kevinch3/NicotinD/issues/1441)) ([5a40be1](https://github.com/kevinch3/NicotinD/commit/5a40be15135e176fac31b1ec83a0ce94bd506db8)), closes [#1440](https://github.com/kevinch3/NicotinD/issues/1440)
## [0.8.97](https://github.com/kevinch3/NicotinD/compare/v0.8.96...v0.8.97) (2026-09-28)

### Features

* **acquisition:** log each addon hunt's duration and outcome ([#1438](https://github.com/kevinch3/NicotinD/issues/1438)) ([1e11b0d](https://github.com/kevinch3/NicotinD/commit/1e11b0d7c9516b401e55c8f9628867765bb0a208)), closes [#1437](https://github.com/kevinch3/NicotinD/issues/1437)
## [0.8.96](https://github.com/kevinch3/NicotinD/compare/v0.8.95...v0.8.96) (2026-09-28)

### Features

* **mobile:** install @capacitor/haptics so swipe-to-skip ticks ([#1435](https://github.com/kevinch3/NicotinD/issues/1435)) ([632d3fa](https://github.com/kevinch3/NicotinD/commit/632d3fa773e1393afb746f7fff12b491ec38ccba)), references [#1376](https://github.com/kevinch3/NicotinD/issues/1376)
## [0.8.95](https://github.com/kevinch3/NicotinD/compare/v0.8.94...v0.8.95) (2026-09-27)

### Features

* **discography:** add artists to Lidarr as an explicit background job, not inside a read ([#1436](https://github.com/kevinch3/NicotinD/issues/1436)) ([3a2bdb7](https://github.com/kevinch3/NicotinD/commit/3a2bdb79666d747e203709164591a672829b14fa)), closes [#644](https://github.com/kevinch3/NicotinD/issues/644)
## [0.8.94](https://github.com/kevinch3/NicotinD/compare/v0.8.93...v0.8.94) (2026-09-27)

### Bug Fixes

* **build:** run Bun 1.3.14 everywhere, not the 1.3.11 that crashes starting a Worker ([#1432](https://github.com/kevinch3/NicotinD/issues/1432)) ([9a50443](https://github.com/kevinch3/NicotinD/commit/9a50443d468573779024fbda7fe74725acecd85c)), references [#1395](https://github.com/kevinch3/NicotinD/issues/1395)
## [0.8.93](https://github.com/kevinch3/NicotinD/compare/v0.8.92...v0.8.93) (2026-09-27)

### Bug Fixes

* **mobile:** update the lock-screen cover while the Android app is backgrounded ([#1431](https://github.com/kevinch3/NicotinD/issues/1431)) ([bb2a877](https://github.com/kevinch3/NicotinD/commit/bb2a8770dceb48997b2d7d51775c2db3675285c8)), references [#441](https://github.com/kevinch3/NicotinD/issues/441)
## [0.8.92](https://github.com/kevinch3/NicotinD/compare/v0.8.91...v0.8.92) (2026-09-27)

### Bug Fixes

* **library:** stop a letters-only 2-char piece covering a real artist name ([#1429](https://github.com/kevinch3/NicotinD/issues/1429)) ([de44f83](https://github.com/kevinch3/NicotinD/commit/de44f83b55c2421d63f7825cef041ad62d052d71))
## [0.8.91](https://github.com/kevinch3/NicotinD/compare/v0.8.90...v0.8.91) (2026-09-27)

### Bug Fixes

* **tv:** a profile switch's token check never logs out whoever is on screen ([#1418](https://github.com/kevinch3/NicotinD/issues/1418)) ([198680b](https://github.com/kevinch3/NicotinD/commit/198680b972039936da84f12e8e547505cab0cad3)), closes [#1410](https://github.com/kevinch3/NicotinD/issues/1410)
## [0.8.90](https://github.com/kevinch3/NicotinD/compare/v0.8.89...v0.8.90) (2026-09-27)

### Bug Fixes

* **web:** the playback socket follows the server as well as the person ([#1417](https://github.com/kevinch3/NicotinD/issues/1417)) ([eb83bb4](https://github.com/kevinch3/NicotinD/commit/eb83bb4bf63bdcfb852d0291aa42c27ed7671622)), closes [#1414](https://github.com/kevinch3/NicotinD/issues/1414)
## [0.8.89](https://github.com/kevinch3/NicotinD/compare/v0.8.88...v0.8.89) (2026-09-26)

### Features

* **tv:** a cast from any stored person switches the tv to them ([#1416](https://github.com/kevinch3/NicotinD/issues/1416)) ([2fe307a](https://github.com/kevinch3/NicotinD/commit/2fe307a43f17b394bfa4910a8cd3324b8a4bed34)), references [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406)

### Bug Fixes

* **tv:** the playback socket follows the signed-in person after a profile switch ([#1406](https://github.com/kevinch3/NicotinD/issues/1406)) ([#1415](https://github.com/kevinch3/NicotinD/issues/1415)) ([eaa2a81](https://github.com/kevinch3/NicotinD/commit/eaa2a81afb0505eaaf2f75a1c993e676e812f2c9))
## [0.8.88](https://github.com/kevinch3/NicotinD/compare/v0.8.87...v0.8.88) (2026-09-26)

### Features

* **tv:** profiles — several people on one TV, switched from Home ([#1411](https://github.com/kevinch3/NicotinD/issues/1411)) ([7d90143](https://github.com/kevinch3/NicotinD/commit/7d901431f09fcbc9e571f5a54a55bf58f3cd42ba)), references [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406) [#1406](https://github.com/kevinch3/NicotinD/issues/1406)

### Bug Fixes

* **fdroid:** sync the recipe seed version to what's actually on the merge requests ([#1412](https://github.com/kevinch3/NicotinD/issues/1412)) ([44275ab](https://github.com/kevinch3/NicotinD/commit/44275ab8f26a4fa227064cf7dfd967f3c8348596))
## [0.8.87](https://github.com/kevinch3/NicotinD/compare/v0.8.86...v0.8.87) (2026-09-25)

### Bug Fixes

* **web:** disable zoom app-wide so stray taps, pinches and field focus stop zooming ([#1408](https://github.com/kevinch3/NicotinD/issues/1408)) ([ef39bc6](https://github.com/kevinch3/NicotinD/commit/ef39bc6fbb39b0c42ec67509b8e379c1a9f7afe7)), references [#1407](https://github.com/kevinch3/NicotinD/issues/1407)
## [0.8.86](https://github.com/kevinch3/NicotinD/compare/v0.8.85...v0.8.86) (2026-09-25)

### Features

* **tv:** two-column player with a feature rail, a time readout and a user/version status line ([#1405](https://github.com/kevinch3/NicotinD/issues/1405)) ([7fd0cae](https://github.com/kevinch3/NicotinD/commit/7fd0cae3bcde3591f7b164d9a5c415cceebaa064)), closes [#1404](https://github.com/kevinch3/NicotinD/issues/1404), references [#438](https://github.com/kevinch3/NicotinD/issues/438)
## [0.8.85](https://github.com/kevinch3/NicotinD/compare/v0.8.84...v0.8.85) (2026-09-25)

### Performance

* **analysis:** stop buffering a stderr line per 100 ms of audio in the loudness pass ([#1403](https://github.com/kevinch3/NicotinD/issues/1403)) ([930acee](https://github.com/kevinch3/NicotinD/commit/930acee2d4ed8260eb93955d8bcdb52f39e348fe)), references [#1312](https://github.com/kevinch3/NicotinD/issues/1312)
* **transcode:** carry the cover in the Opus encode instead of a remux after it ([#1402](https://github.com/kevinch3/NicotinD/issues/1402)) ([ee2cfe6](https://github.com/kevinch3/NicotinD/commit/ee2cfe6cc5a93b772fa90369d9461f5b368a170a)), closes [#1305](https://github.com/kevinch3/NicotinD/issues/1305)
## [0.8.84](https://github.com/kevinch3/NicotinD/compare/v0.8.83...v0.8.84) (2026-09-25)

### Performance

* **scanner:** give the event loop a turn between the sync cycle's steps ([#1400](https://github.com/kevinch3/NicotinD/issues/1400)) ([25e1632](https://github.com/kevinch3/NicotinD/commit/25e1632634e539ccbc253f1df302fa96bb50356e)), references [#1399](https://github.com/kevinch3/NicotinD/issues/1399) [#1313](https://github.com/kevinch3/NicotinD/issues/1313)
## [0.8.83](https://github.com/kevinch3/NicotinD/compare/v0.8.82...v0.8.83) (2026-09-25)

### Performance

* **scanner:** build a full scan's library on a worker thread ([#1399](https://github.com/kevinch3/NicotinD/issues/1399)) ([797f612](https://github.com/kevinch3/NicotinD/commit/797f61214bd9ad2caac43a7d074707b6b3b830dc)), references [#1313](https://github.com/kevinch3/NicotinD/issues/1313)
## [0.8.82](https://github.com/kevinch3/NicotinD/compare/v0.8.81...v0.8.82) (2026-09-25)

### Features

* **organizer:** file multi-disc tracks as D-NN in one album folder ([#1393](https://github.com/kevinch3/NicotinD/issues/1393)) ([a25b99e](https://github.com/kevinch3/NicotinD/commit/a25b99efa629b906863277d1bce9625f306c3691)), references [#747](https://github.com/kevinch3/NicotinD/issues/747) [#1392](https://github.com/kevinch3/NicotinD/issues/1392) [#747](https://github.com/kevinch3/NicotinD/issues/747)
* **remote-playback:** the controller's queue is the session's queue ([#1396](https://github.com/kevinch3/NicotinD/issues/1396)) ([6066faf](https://github.com/kevinch3/NicotinD/commit/6066faf0b728e45b1d057c30b82c1b24bb6317e2)), references [#1295](https://github.com/kevinch3/NicotinD/issues/1295)

### Performance

* **analysis:** run local key and tempo estimation on a worker thread ([#1395](https://github.com/kevinch3/NicotinD/issues/1395)) ([d364883](https://github.com/kevinch3/NicotinD/commit/d364883ca2b7b35022f18f547fce4362bc57810e)), closes [#1394](https://github.com/kevinch3/NicotinD/issues/1394)
## [0.8.81](https://github.com/kevinch3/NicotinD/compare/v0.8.80...v0.8.81) (2026-09-25)

### Features

* **mcp:** list songs by genre, with every song's full genre set ([#1388](https://github.com/kevinch3/NicotinD/issues/1388)) ([5f10e5e](https://github.com/kevinch3/NicotinD/commit/5f10e5e6b480026c34c3710dd47ced690f91bb81)), references [#1129](https://github.com/kevinch3/NicotinD/issues/1129)

### Performance

* **backup:** bound the snapshot worker and measure the loop it frees ([#1389](https://github.com/kevinch3/NicotinD/issues/1389)) ([16710af](https://github.com/kevinch3/NicotinD/commit/16710af6c3067298b3c27117c33b0a8f0e0f5687)), references [#1342](https://github.com/kevinch3/NicotinD/issues/1342) [#1313](https://github.com/kevinch3/NicotinD/issues/1313) [#1313](https://github.com/kevinch3/NicotinD/issues/1313)
* **scanner:** derive the genre alias canonicals once per alias table, not per call ([#1387](https://github.com/kevinch3/NicotinD/issues/1387)) ([749c185](https://github.com/kevinch3/NicotinD/commit/749c1858d7854e490cc673b02d1cb8a0ecac3eb9)), closes [#1386](https://github.com/kevinch3/NicotinD/issues/1386), references [#1386](https://github.com/kevinch3/NicotinD/issues/1386)
## [0.8.80](https://github.com/kevinch3/NicotinD/compare/v0.8.79...v0.8.80) (2026-09-25)

### Features

* **library:** work and movement fields, readable and retaggable ([#1385](https://github.com/kevinch3/NicotinD/issues/1385)) ([5ec416f](https://github.com/kevinch3/NicotinD/commit/5ec416f0c4dc5f87341a1bf23553ed3af80af0bf)), references [#1369](https://github.com/kevinch3/NicotinD/issues/1369)

### Bug Fixes

* **addons:** carry the addon's own error text, not just its status ([#1384](https://github.com/kevinch3/NicotinD/issues/1384)) ([367140f](https://github.com/kevinch3/NicotinD/commit/367140f6501d7ae5655f19bd49af8769b58d3f86)), references [#1209](https://github.com/kevinch3/NicotinD/issues/1209)
## [0.8.79](https://github.com/kevinch3/NicotinD/compare/v0.8.78...v0.8.79) (2026-09-25)

### Features

* **web:** a track got from search joins the queue when it lands ([#1383](https://github.com/kevinch3/NicotinD/issues/1383)) ([05948c0](https://github.com/kevinch3/NicotinD/commit/05948c02da1de4834a8c6f9a322b5dbb4830e720)), references [#1294](https://github.com/kevinch3/NicotinD/issues/1294) [#1299](https://github.com/kevinch3/NicotinD/issues/1299) [#1294](https://github.com/kevinch3/NicotinD/issues/1294)
## [0.8.78](https://github.com/kevinch3/NicotinD/compare/v0.8.77...v0.8.78) (2026-09-25)

### Features

* **library:** the bitrate ladder is an operator setting, behind "advanced" ([#1382](https://github.com/kevinch3/NicotinD/issues/1382)) ([8c397bf](https://github.com/kevinch3/NicotinD/commit/8c397bfae69cd725b9944ee059f40ff87144e57c)), closes [#1255](https://github.com/kevinch3/NicotinD/issues/1255)
## [0.8.77](https://github.com/kevinch3/NicotinD/compare/v0.8.76...v0.8.77) (2026-09-25)

### Features

* **health:** count song-level duplicate candidates in the health report ([#1381](https://github.com/kevinch3/NicotinD/issues/1381)) ([5374a75](https://github.com/kevinch3/NicotinD/commit/5374a75e95a433f5ab0595ce3765433549c26a5d)), references [#951](https://github.com/kevinch3/NicotinD/issues/951) [#951](https://github.com/kevinch3/NicotinD/issues/951)
## [0.8.76](https://github.com/kevinch3/NicotinD/compare/v0.8.75...v0.8.76) (2026-09-25)

### Features

* **audit:** report duplicate files that share one album track slot ([#1380](https://github.com/kevinch3/NicotinD/issues/1380)) ([d80eac0](https://github.com/kevinch3/NicotinD/commit/d80eac039c3c42e1e71b97c5eeb10e97a3b3e18f)), references [#951](https://github.com/kevinch3/NicotinD/issues/951)
## [0.8.75](https://github.com/kevinch3/NicotinD/compare/v0.8.74...v0.8.75) (2026-09-24)

### Features

* **admin:** see the kept originals, and prune them only by name ([#1379](https://github.com/kevinch3/NicotinD/issues/1379)) ([3e58db5](https://github.com/kevinch3/NicotinD/commit/3e58db567e97645cca27747d70845d1619db0719)), references [#1255](https://github.com/kevinch3/NicotinD/issues/1255)
* **library:** an incomplete badge and a curator Complete action on album pages ([#1378](https://github.com/kevinch3/NicotinD/issues/1378)) ([9bf56e1](https://github.com/kevinch3/NicotinD/commit/9bf56e120e0fef5158bc47b792d3cab148ef1d29)), references [#737](https://github.com/kevinch3/NicotinD/issues/737)
## [0.8.74](https://github.com/kevinch3/NicotinD/compare/v0.8.73...v0.8.74) (2026-09-24)

### Features

* **library:** the loudness target is an operator setting ([#1375](https://github.com/kevinch3/NicotinD/issues/1375)) ([082966b](https://github.com/kevinch3/NicotinD/commit/082966baa67c4bb992c4e681bdd41e7d646b5e58)), references [#1255](https://github.com/kevinch3/NicotinD/issues/1255)
* **web:** swipe the cover or mini bar sideways to skip ([#1377](https://github.com/kevinch3/NicotinD/issues/1377)) ([42d066b](https://github.com/kevinch3/NicotinD/commit/42d066bd707a0fbd86747ec98c39aaabc1097657)), references [#1376](https://github.com/kevinch3/NicotinD/issues/1376) [#1298](https://github.com/kevinch3/NicotinD/issues/1298)
## [0.8.73](https://github.com/kevinch3/NicotinD/compare/v0.8.72...v0.8.73) (2026-09-24)

### Features

* **streaming:** convert Ogg for clients that cannot open it, and say so ([#1374](https://github.com/kevinch3/NicotinD/issues/1374)) ([e3de039](https://github.com/kevinch3/NicotinD/commit/e3de039882c34cb9a67320dd565a079220935c65))
## [0.8.72](https://github.com/kevinch3/NicotinD/compare/v0.8.71...v0.8.72) (2026-09-24)

### Features

* **acquisition:** re-source a job's not-offered titles to another peer ([#1372](https://github.com/kevinch3/NicotinD/issues/1372)) ([93e261e](https://github.com/kevinch3/NicotinD/commit/93e261e6438721796c0511b14e92162ea428daac)), closes [#1146](https://github.com/kevinch3/NicotinD/issues/1146), references [#1065](https://github.com/kevinch3/NicotinD/issues/1065)
* **web:** an Admin Library health panel over the health report ([#1373](https://github.com/kevinch3/NicotinD/issues/1373)) ([139fbf3](https://github.com/kevinch3/NicotinD/commit/139fbf3a009f0d1e17e2e199a77079df83984c1e)), references [#736](https://github.com/kevinch3/NicotinD/issues/736)
* **web:** reorder and remove queue rows by touch ([#1371](https://github.com/kevinch3/NicotinD/issues/1371)) ([dc61f3b](https://github.com/kevinch3/NicotinD/commit/dc61f3b50cf79929852b7c42065436f0d63b63af)), references [#1295](https://github.com/kevinch3/NicotinD/issues/1295)
## [0.8.71](https://github.com/kevinch3/NicotinD/compare/v0.8.70...v0.8.71) (2026-09-24)

### Features

* **library:** composer and conductor fields, readable and retaggable ([#1370](https://github.com/kevinch3/NicotinD/issues/1370)) ([6db710e](https://github.com/kevinch3/NicotinD/commit/6db710eec1ff9c216234732f2f7c30f5e12a22f4))
## [0.8.70](https://github.com/kevinch3/NicotinD/compare/v0.8.69...v0.8.70) (2026-09-24)

### Features

* **web:** keyboard shortcuts for the player, with a ? help sheet ([#1368](https://github.com/kevinch3/NicotinD/issues/1368)) ([c678d0b](https://github.com/kevinch3/NicotinD/commit/c678d0b1a90d5a39a4b61858b4cff60953af281f)), references [#438](https://github.com/kevinch3/NicotinD/issues/438) [#1296](https://github.com/kevinch3/NicotinD/issues/1296)
## [0.8.69](https://github.com/kevinch3/NicotinD/compare/v0.8.68...v0.8.69) (2026-09-24)

### Performance

* **transcode:** an aac encode writes its own tags; the carry is an in-place patch ([#1367](https://github.com/kevinch3/NicotinD/issues/1367)) ([a0878f4](https://github.com/kevinch3/NicotinD/commit/a0878f45bf14c3d91857fa4599815da70f47544a))
## [0.8.68](https://github.com/kevinch3/NicotinD/compare/v0.8.67...v0.8.68) (2026-09-24)

### Features

* **mcp:** refetch_song_lyrics, and a forced fetch no longer replays the file tag ([#1366](https://github.com/kevinch3/NicotinD/issues/1366)) ([a303821](https://github.com/kevinch3/NicotinD/commit/a3038218c2099358e289e592b082bee6e635251b))
## [0.8.67](https://github.com/kevinch3/NicotinD/compare/v0.8.66...v0.8.67) (2026-09-24)

### Bug Fixes

* **transcode:** a conversion never prunes an earlier run's quarantine ([#1365](https://github.com/kevinch3/NicotinD/issues/1365)) ([6fd95b0](https://github.com/kevinch3/NicotinD/commit/6fd95b033a09a36886d5783edd817d9e6bc41c9a))
## [0.8.66](https://github.com/kevinch3/NicotinD/compare/v0.8.65...v0.8.66) (2026-09-24)

### Bug Fixes

* **transcode:** warn on every failed post-encode tag carry ([#1364](https://github.com/kevinch3/NicotinD/issues/1364)) ([7dd08ae](https://github.com/kevinch3/NicotinD/commit/7dd08aeafafa436347da98655dfb5b72cac1bd81))
## [0.8.65](https://github.com/kevinch3/NicotinD/compare/v0.8.64...v0.8.65) (2026-09-24)

### Bug Fixes

* **downloads:** land new downloads in the operator's library format ([#1363](https://github.com/kevinch3/NicotinD/issues/1363)) ([68def17](https://github.com/kevinch3/NicotinD/commit/68def17ea18c5e7f08f198ddbfea04fdd44d8789))
## [0.8.64](https://github.com/kevinch3/NicotinD/compare/v0.8.63...v0.8.64) (2026-09-24)

### Features

* **auth:** a stable per-user media key for cover URLs, surviving token refreshes ([#1359](https://github.com/kevinch3/NicotinD/issues/1359)) ([71cafd2](https://github.com/kevinch3/NicotinD/commit/71cafd2aaab48836959bb18cd691b02cab20a839)), closes [#1329](https://github.com/kevinch3/NicotinD/issues/1329)
## [0.8.63](https://github.com/kevinch3/NicotinD/compare/v0.8.62...v0.8.63) (2026-09-24)

### Performance

* **processing:** count each task's pending work once per batch, not once per status emit ([#1357](https://github.com/kevinch3/NicotinD/issues/1357)) ([2ad1c82](https://github.com/kevinch3/NicotinD/commit/2ad1c82926f47e6e96f0327da6834e3d59a5e5ae)), closes [#1356](https://github.com/kevinch3/NicotinD/issues/1356)
## [0.8.62](https://github.com/kevinch3/NicotinD/compare/v0.8.61...v0.8.62) (2026-09-24)

### Features

* **web:** one tile interaction standard — hover ⋯, right-click and hold open one entity menu ([#1345](https://github.com/kevinch3/NicotinD/issues/1345)) ([8c5b0f3](https://github.com/kevinch3/NicotinD/commit/8c5b0f37a8a0fc28197794583ce86b91912329c3)), references [#1300](https://github.com/kevinch3/NicotinD/issues/1300) [#1298](https://github.com/kevinch3/NicotinD/issues/1298)
## [0.8.61](https://github.com/kevinch3/NicotinD/compare/v0.8.60...v0.8.61) (2026-09-24)

### Bug Fixes

* **covers:** a new folder cover replaces the old one and reaches every song id ([#1347](https://github.com/kevinch3/NicotinD/issues/1347)) ([3952f26](https://github.com/kevinch3/NicotinD/commit/3952f2697c4dc7917cf72dcace03935976055820)), closes [#1336](https://github.com/kevinch3/NicotinD/issues/1336), references [#978](https://github.com/kevinch3/NicotinD/issues/978)

### Performance

* **acquire:** read the download card's bitrate from the scan, not an ffprobe per staged file ([#1348](https://github.com/kevinch3/NicotinD/issues/1348)) ([b240f53](https://github.com/kevinch3/NicotinD/commit/b240f53716efd71da72035bd9207c620c9e1f214)), closes [#1304](https://github.com/kevinch3/NicotinD/issues/1304)
* **scanner:** an album reconcile loads only its own batch's cache rows and paths ([#1350](https://github.com/kevinch3/NicotinD/issues/1350)) ([f692a75](https://github.com/kevinch3/NicotinD/commit/f692a75b8939e3d3dcd03299f4102b63edf964e5)), closes [#1309](https://github.com/kevinch3/NicotinD/issues/1309)
* **streaming:** read the cached waveform and check the source without blocking the event loop ([#1346](https://github.com/kevinch3/NicotinD/issues/1346)) ([49d2aab](https://github.com/kevinch3/NicotinD/commit/49d2aab6f4f54eb6a7ef97b6b3351fbfc77d2929)), closes [#1328](https://github.com/kevinch3/NicotinD/issues/1328)
* **transcode:** one process-wide ffmpeg slot pool, with streams and waveforms ahead of batch work ([#1352](https://github.com/kevinch3/NicotinD/issues/1352)) ([ae10c3c](https://github.com/kevinch3/NicotinD/commit/ae10c3ca0063e7513558bb193ccedc53893ed566)), references [#1312](https://github.com/kevinch3/NicotinD/issues/1312)
* **transcode:** read an Opus encode's duration from its last Ogg page instead of ffprobe ([#1353](https://github.com/kevinch3/NicotinD/issues/1353)) ([635db97](https://github.com/kevinch3/NicotinD/commit/635db97b4e6559a5700c7d55d35de86b886235a0)), references [#1305](https://github.com/kevinch3/NicotinD/issues/1305)
## [0.8.60](https://github.com/kevinch3/NicotinD/compare/v0.8.59...v0.8.60) (2026-09-23)

### Features

* **home:** a Shelves | Mosaic switch on the home, remembered per user ([#1337](https://github.com/kevinch3/NicotinD/issues/1337)) ([9d79635](https://github.com/kevinch3/NicotinD/commit/9d79635309630259c167c9a43c0376c52dd0be87)), references [#1321](https://github.com/kevinch3/NicotinD/issues/1321) [#1300](https://github.com/kevinch3/NicotinD/issues/1300)

### Performance

* **backup:** take the daily database snapshot in a worker, not on the server's connection ([#1342](https://github.com/kevinch3/NicotinD/issues/1342)) ([871864f](https://github.com/kevinch3/NicotinD/commit/871864f19e870a3352415da7ba104ec2812db1f4)), references [#1313](https://github.com/kevinch3/NicotinD/issues/1313)
* **covers:** cache on-disk cover art by source, not once per song ([#1340](https://github.com/kevinch3/NicotinD/issues/1340)) ([dde86b7](https://github.com/kevinch3/NicotinD/commit/dde86b7eb90e09728ba3deacc3ecb00370ddddc2)), closes [#1310](https://github.com/kevinch3/NicotinD/issues/1310)
* **enrichment:** coalesce enrichment file-tag writes into one write per song ([#1341](https://github.com/kevinch3/NicotinD/issues/1341)) ([e155428](https://github.com/kevinch3/NicotinD/commit/e1554284594e8f68026b4a490b116e250e49d22d)), references [#690](https://github.com/kevinch3/NicotinD/issues/690)
* **scanner:** a full scan writes only the song rows and links that changed ([#1343](https://github.com/kevinch3/NicotinD/issues/1343)) ([3956447](https://github.com/kevinch3/NicotinD/commit/3956447c92b8938fb87f82d31214da449e46278b)), references [#1309](https://github.com/kevinch3/NicotinD/issues/1309)
## [0.8.59](https://github.com/kevinch3/NicotinD/compare/v0.8.58...v0.8.59) (2026-09-23)

### Features

* **prefs:** per-user preferences endpoint, and theme + language follow the user ([#1321](https://github.com/kevinch3/NicotinD/issues/1321)) ([437dcae](https://github.com/kevinch3/NicotinD/commit/437dcae9449baab30ef05295024007a3f5421ca9)), references [#1299](https://github.com/kevinch3/NicotinD/issues/1299)
## [0.8.58](https://github.com/kevinch3/NicotinD/compare/v0.8.57...v0.8.58) (2026-09-23)

### Performance

* **analysis:** reuse the genre prediction audio-features already got instead of re-analyzing ([#1334](https://github.com/kevinch3/NicotinD/issues/1334)) ([3ba60c4](https://github.com/kevinch3/NicotinD/commit/3ba60c4dd0f4248577dbac677609568984a4026e)), references [#1312](https://github.com/kevinch3/NicotinD/issues/1312)
* **covers:** content-hash ETag on covers, and a bodiless 304 when the browser already has them ([#1333](https://github.com/kevinch3/NicotinD/issues/1333)) ([5a3e13a](https://github.com/kevinch3/NicotinD/commit/5a3e13a58394a73a2bcf80940735f31de6b859fd)), references [#1329](https://github.com/kevinch3/NicotinD/issues/1329)
## [0.8.57](https://github.com/kevinch3/NicotinD/compare/v0.8.56...v0.8.57) (2026-09-23)

### Performance

* **player:** fetch the Now Playing waveform only once the track's audio is flowing ([#1332](https://github.com/kevinch3/NicotinD/issues/1332)) ([82a87c6](https://github.com/kevinch3/NicotinD/commit/82a87c6608d1d8289b82e84806bd079aabc447a8)), references [#1328](https://github.com/kevinch3/NicotinD/issues/1328)
## [0.8.56](https://github.com/kevinch3/NicotinD/compare/v0.8.55...v0.8.56) (2026-09-23)

### Performance

* **remote-playback:** send compact progress instead of rebroadcasting full state every 2 s ([#1330](https://github.com/kevinch3/NicotinD/issues/1330)) ([5ef7459](https://github.com/kevinch3/NicotinD/commit/5ef74592186fb5bc115acb838cf1de3117c9d90e)), references [#1308](https://github.com/kevinch3/NicotinD/issues/1308)
* **transcode-cache:** evict least-recently-used entries, not the oldest-created ([#1331](https://github.com/kevinch3/NicotinD/issues/1331)) ([c06dce6](https://github.com/kevinch3/NicotinD/commit/c06dce60580a07b4b8090761a24271ce719937ee)), closes [#1327](https://github.com/kevinch3/NicotinD/issues/1327)
* **transcode:** write the organizer's settled tags in the lossless encode, not a remux after it ([#1326](https://github.com/kevinch3/NicotinD/issues/1326)) ([62534e7](https://github.com/kevinch3/NicotinD/commit/62534e75236918d1da10c5f38b338fe164e03f31)), references [#1305](https://github.com/kevinch3/NicotinD/issues/1305)
## [0.8.55](https://github.com/kevinch3/NicotinD/compare/v0.8.54...v0.8.55) (2026-09-23)

### Performance

* **library:** a song delete reclassifies its album instead of rescanning the whole library ([#1325](https://github.com/kevinch3/NicotinD/issues/1325)) ([d8129de](https://github.com/kevinch3/NicotinD/commit/d8129de2518b4492a42e630b81875e2c57f755bd)), closes [#1303](https://github.com/kevinch3/NicotinD/issues/1303)
## [0.8.54](https://github.com/kevinch3/NicotinD/compare/v0.8.53...v0.8.54) (2026-09-23)

### Performance

* **db:** cap the WAL with journal_size_limit and run PRAGMA optimize after full scans ([#1323](https://github.com/kevinch3/NicotinD/issues/1323)) ([1ca1ba4](https://github.com/kevinch3/NicotinD/commit/1ca1ba4c409597f30daeb088ab19a0b5f363d673)), closes [#1307](https://github.com/kevinch3/NicotinD/issues/1307)
* **transcode:** run ingest-path ffmpeg/ffprobe calls without blocking the event loop ([#1324](https://github.com/kevinch3/NicotinD/issues/1324)) ([b6332f6](https://github.com/kevinch3/NicotinD/commit/b6332f64a8e1827ef53abe3d3ae21311218f0c02)), references [#1304](https://github.com/kevinch3/NicotinD/issues/1304)
## [0.8.53](https://github.com/kevinch3/NicotinD/compare/v0.8.52...v0.8.53) (2026-09-23)

### Performance

* **db:** drop six redundant or dead indexes that every full scan pays for ([#1322](https://github.com/kevinch3/NicotinD/issues/1322)) ([717cba0](https://github.com/kevinch3/NicotinD/commit/717cba03f4e6a6d2e04ae95cc82f80b5fa2e5798)), closes [#1306](https://github.com/kevinch3/NicotinD/issues/1306), references [#683](https://github.com/kevinch3/NicotinD/issues/683)
## [0.8.52](https://github.com/kevinch3/NicotinD/compare/v0.8.51...v0.8.52) (2026-09-23)

### Performance

* **covers:** check the cached [@size](https://github.com/size) thumbnail before reading the full-size original ([#1318](https://github.com/kevinch3/NicotinD/issues/1318)) ([2d41ad7](https://github.com/kevinch3/NicotinD/commit/2d41ad7bcb298ae9c6f74b78dc04ba10831222e7)), references [#1302](https://github.com/kevinch3/NicotinD/issues/1302)
* **library:** coalesce full rescans so a burst of deletes runs one scan, not N ([#1317](https://github.com/kevinch3/NicotinD/issues/1317)) ([03fc856](https://github.com/kevinch3/NicotinD/commit/03fc8568e45ab8e56624a787668f5c519a0643f8)), references [#1303](https://github.com/kevinch3/NicotinD/issues/1303)
* **player:** a manual Next swaps to the pre-buffered standby instead of cold-loading ([#1319](https://github.com/kevinch3/NicotinD/issues/1319)) ([5b5e5b5](https://github.com/kevinch3/NicotinD/commit/5b5e5b5d3044489fae965968f931c1090af75d62)), references [#1301](https://github.com/kevinch3/NicotinD/issues/1301)
## [0.8.51](https://github.com/kevinch3/NicotinD/compare/v0.8.50...v0.8.51) (2026-09-23)

### Features

* **web:** swipe the player from anywhere, and a desktop side-panel splitter ([#1293](https://github.com/kevinch3/NicotinD/issues/1293)) ([948420f](https://github.com/kevinch3/NicotinD/commit/948420fd356515b82942d713992edc257ed03e41)), references [#993](https://github.com/kevinch3/NicotinD/issues/993) [#1292](https://github.com/kevinch3/NicotinD/issues/1292)

### Bug Fixes

* **transcode:** stop the aac library target from skipping ALAC .m4a files ([#1291](https://github.com/kevinch3/NicotinD/issues/1291)) ([5efbb99](https://github.com/kevinch3/NicotinD/commit/5efbb993a7452ea7b64d7973e1576f0129b65da0)), closes [#1286](https://github.com/kevinch3/NicotinD/issues/1286)
## [0.8.50](https://github.com/kevinch3/NicotinD/compare/v0.8.49...v0.8.50) (2026-09-23)

### Bug Fixes

* **worktree:** catch packages bun install never pruned, not just drifted ones ([#1276](https://github.com/kevinch3/NicotinD/issues/1276)) ([393eb04](https://github.com/kevinch3/NicotinD/commit/393eb04efd9bc36e64934510d66b6e5f53b6788c)), closes [#1266](https://github.com/kevinch3/NicotinD/issues/1266), references [#1259](https://github.com/kevinch3/NicotinD/issues/1259) [#1259](https://github.com/kevinch3/NicotinD/issues/1259) [#1268](https://github.com/kevinch3/NicotinD/issues/1268)
## [0.8.49](https://github.com/kevinch3/NicotinD/compare/v0.8.48...v0.8.49) (2026-09-22)

### Features

* **transcode:** make AAC (.m4a) a valid library format ([#1285](https://github.com/kevinch3/NicotinD/issues/1285)) ([b895444](https://github.com/kevinch3/NicotinD/commit/b89544417e292b925335214aa291d90bbea5d5a4)), closes [#1279](https://github.com/kevinch3/NicotinD/issues/1279), references [#1177](https://github.com/kevinch3/NicotinD/issues/1177) [#1274](https://github.com/kevinch3/NicotinD/issues/1274)
## [0.8.48](https://github.com/kevinch3/NicotinD/compare/v0.8.47...v0.8.48) (2026-09-22)

### Bug Fixes

* **tags:** stop mapping edition labels as release types, and let curation settle disagreeing Vorbis pairs ([#1284](https://github.com/kevinch3/NicotinD/issues/1284)) ([504be46](https://github.com/kevinch3/NicotinD/commit/504be467bc8388a939d2192d1abb757f283c844a)), closes [#1283](https://github.com/kevinch3/NicotinD/issues/1283)
## [0.8.47](https://github.com/kevinch3/NicotinD/compare/v0.8.46...v0.8.47) (2026-09-22)

### Bug Fixes

* **tags:** write the eleven fields the mp4 muxer drops, and stop a retag deleting the rest ([#1278](https://github.com/kevinch3/NicotinD/issues/1278)) ([3892c4b](https://github.com/kevinch3/NicotinD/commit/3892c4bb46e642ab1f289569b9a377a95b48280e)), closes [#1274](https://github.com/kevinch3/NicotinD/issues/1274)
## [0.8.46](https://github.com/kevinch3/NicotinD/compare/v0.8.45...v0.8.46) (2026-09-22)

### Bug Fixes

* **radio:** anchor a song radio on its seed instead of the playing track ([#1281](https://github.com/kevinch3/NicotinD/issues/1281)) ([cf76c0e](https://github.com/kevinch3/NicotinD/commit/cf76c0e167d66297afa002c15304b39b5b8af2f1)), references [#1262](https://github.com/kevinch3/NicotinD/issues/1262) [#1277](https://github.com/kevinch3/NicotinD/issues/1277)
## [0.8.45](https://github.com/kevinch3/NicotinD/compare/v0.8.44...v0.8.45) (2026-09-22)

### Bug Fixes

* **tags:** keep the Ogg cover on every tag write, and heal spaced Vorbis names ([#1282](https://github.com/kevinch3/NicotinD/issues/1282)) ([6b0c162](https://github.com/kevinch3/NicotinD/commit/6b0c16286317ecfb89d6e735d8f34a8dec61fdcc)), closes [#1250](https://github.com/kevinch3/NicotinD/issues/1250) [#1231](https://github.com/kevinch3/NicotinD/issues/1231) [#1280](https://github.com/kevinch3/NicotinD/issues/1280)
## [0.8.44](https://github.com/kevinch3/NicotinD/compare/v0.8.43...v0.8.44) (2026-09-22)

### Features

* **settings:** let the operator choose the library's format, and say what it costs ([#1275](https://github.com/kevinch3/NicotinD/issues/1275)) ([c7a1d75](https://github.com/kevinch3/NicotinD/commit/c7a1d75c8f8b240e16cebbaa2003b3e0e7905e8e)), references [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#1255](https://github.com/kevinch3/NicotinD/issues/1255) [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#1255](https://github.com/kevinch3/NicotinD/issues/1255)
## [0.8.43](https://github.com/kevinch3/NicotinD/compare/v0.8.42...v0.8.43) (2026-09-22)

### Features

* **transcode:** make mp3 a valid library format, and gate what "valid" means ([#1273](https://github.com/kevinch3/NicotinD/issues/1273)) ([50a6d14](https://github.com/kevinch3/NicotinD/commit/50a6d14820cf46b0183e7826d24788049a43e992)), references [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#1230](https://github.com/kevinch3/NicotinD/issues/1230) [#917](https://github.com/kevinch3/NicotinD/issues/917) [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#1256](https://github.com/kevinch3/NicotinD/issues/1256) [#916](https://github.com/kevinch3/NicotinD/issues/916) [#917](https://github.com/kevinch3/NicotinD/issues/917)
## [0.8.42](https://github.com/kevinch3/NicotinD/compare/v0.8.41...v0.8.42) (2026-09-22)

### Bug Fixes

* **ci:** gate the PR title, the one commit message no hook sees ([#1272](https://github.com/kevinch3/NicotinD/issues/1272)) ([0995815](https://github.com/kevinch3/NicotinD/commit/0995815c619aea363d4d4aa1aeb5684521c718ac)), references [#1263](https://github.com/kevinch3/NicotinD/issues/1263) [#1267](https://github.com/kevinch3/NicotinD/issues/1267) [#1263](https://github.com/kevinch3/NicotinD/issues/1263)
## [0.8.41](https://github.com/kevinch3/NicotinD/compare/v0.8.40...v0.8.41) (2026-09-22)

### Bug Fixes

* **tags:** write BPM to the atom the mp4 muxer actually reads ([#1267](https://github.com/kevinch3/NicotinD/issues/1267)) ([bd3fdca](https://github.com/kevinch3/NicotinD/commit/bd3fdca4b1ea827d7eca435aeb554c6e29425a5a)), closes [#1177](https://github.com/kevinch3/NicotinD/issues/1177) [#1177](https://github.com/kevinch3/NicotinD/issues/1177), references [#1151](https://github.com/kevinch3/NicotinD/issues/1151)

### Features

<!-- Added by hand. These shipped in this release but the generator could not see
     them: [#1263](https://github.com/kevinch3/NicotinD/pull/1263) squash-merged five `feat:` commits under a title
     with no conventional-commit type, so their types survive only in that commit's
     body, which `commit-and-tag-version` does not read. `check:pr-title` now stops
     a title like that from landing — see docs/releasing.md. -->

* **radio:** hold the queue at a depth instead of refilling in batches ([#1263](https://github.com/kevinch3/NicotinD/pull/1263)) ([beffb06](https://github.com/kevinch3/NicotinD/commit/beffb068da3d921fe100c13d33696170f3d12aad))
* **offline:** stop downloading without losing the downloads, and keep only the playing track ([#1263](https://github.com/kevinch3/NicotinD/pull/1263)) ([beffb06](https://github.com/kevinch3/NicotinD/commit/beffb068da3d921fe100c13d33696170f3d12aad))
* **player:** drop shuffle and repeat, and size the transport for a thumb ([#1263](https://github.com/kevinch3/NicotinD/pull/1263)) ([beffb06](https://github.com/kevinch3/NicotinD/commit/beffb068da3d921fe100c13d33696170f3d12aad))
* **remote:** hide the output picker when there is nowhere to send the audio ([#1263](https://github.com/kevinch3/NicotinD/pull/1263)) ([beffb06](https://github.com/kevinch3/NicotinD/commit/beffb068da3d921fe100c13d33696170f3d12aad))

## [0.8.40](https://github.com/kevinch3/NicotinD/compare/v0.8.39...v0.8.40) (2026-09-21)

### Bug Fixes

* **ci:** publish the desktop artifacts again, and fail when none are uploaded ([#1262](https://github.com/kevinch3/NicotinD/issues/1262)) ([1d86ee8](https://github.com/kevinch3/NicotinD/commit/1d86ee876fd26c6693761c8565faf1cb25d1bc99)), references [#1261](https://github.com/kevinch3/NicotinD/issues/1261)
## [0.8.39](https://github.com/kevinch3/NicotinD/compare/v0.8.38...v0.8.39) (2026-09-21)

### Bug Fixes

* **ci:** stop unreviewed install hooks downloading from third-party hosts ([#1259](https://github.com/kevinch3/NicotinD/issues/1259)) ([99adac6](https://github.com/kevinch3/NicotinD/commit/99adac6d1d6f0ca9f6fd6f39996a0da36cc535b7)), closes [#1183](https://github.com/kevinch3/NicotinD/issues/1183)
## [0.8.38](https://github.com/kevinch3/NicotinD/compare/v0.8.37...v0.8.38) (2026-09-21)

### Bug Fixes

* **artwork:** cap the longest edge when quality alone misses the embed cap ([#1253](https://github.com/kevinch3/NicotinD/issues/1253)) ([afc9a50](https://github.com/kevinch3/NicotinD/commit/afc9a500aa559debf28c42743009b867762d0e7f)), closes [#1252](https://github.com/kevinch3/NicotinD/issues/1252), references [#1249](https://github.com/kevinch3/NicotinD/issues/1249) [#1251](https://github.com/kevinch3/NicotinD/issues/1251)
## [0.8.37](https://github.com/kevinch3/NicotinD/compare/v0.8.36...v0.8.37) (2026-09-21)

### Bug Fixes

* **artwork:** give the cover scratch files an extension, or ffmpeg drops them ([#1251](https://github.com/kevinch3/NicotinD/issues/1251)) ([1025b41](https://github.com/kevinch3/NicotinD/commit/1025b41d95b1f31a101c6aa3a5ec5393aeec0759)), references [#723](https://github.com/kevinch3/NicotinD/issues/723) [#1226](https://github.com/kevinch3/NicotinD/issues/1226)
## [0.8.36](https://github.com/kevinch3/NicotinD/compare/v0.8.35...v0.8.36) (2026-09-21)

### Bug Fixes

* **tags:** read the MusicBrainz recording id from UFID, where it lives ([#1249](https://github.com/kevinch3/NicotinD/issues/1249)) ([0d874bd](https://github.com/kevinch3/NicotinD/commit/0d874bdd5d9f1119c8413fbd21e97f8188d202ef)), references [#1230](https://github.com/kevinch3/NicotinD/issues/1230) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.35](https://github.com/kevinch3/NicotinD/compare/v0.8.34...v0.8.35) (2026-09-21)

### Bug Fixes

* **transcode:** read six bytes, not the whole track ([#1248](https://github.com/kevinch3/NicotinD/issues/1248)) ([05f4a9e](https://github.com/kevinch3/NicotinD/commit/05f4a9ec892a7f8d1cb0fb88aa3ced1bb7645929)), references [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.34](https://github.com/kevinch3/NicotinD/compare/v0.8.33...v0.8.34) (2026-09-21)

### Bug Fixes

* **transcode:** check the disk the originals land on, not the one they leave ([#1247](https://github.com/kevinch3/NicotinD/issues/1247)) ([925ae9c](https://github.com/kevinch3/NicotinD/commit/925ae9cf14bc155f47dd366a2dc592087976e4ec)), references [#1021](https://github.com/kevinch3/NicotinD/issues/1021) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.33](https://github.com/kevinch3/NicotinD/compare/v0.8.32...v0.8.33) (2026-09-21)

### Features

* **transcode:** normalize the library's loudness, off until iOS is checked ([#1245](https://github.com/kevinch3/NicotinD/issues/1245)) ([3aacf80](https://github.com/kevinch3/NicotinD/commit/3aacf805c2d32909f6eee6236b0fa5fdf528bf79)), references [#1243](https://github.com/kevinch3/NicotinD/issues/1243) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.32](https://github.com/kevinch3/NicotinD/compare/v0.8.31...v0.8.32) (2026-09-21)

### Features

* **transcode:** convert every non-Opus file, when asked by name ([#1244](https://github.com/kevinch3/NicotinD/issues/1244)) ([d8bf958](https://github.com/kevinch3/NicotinD/commit/d8bf958173e5ec0f45923d6377d885f4c18a5f41)), references [#1242](https://github.com/kevinch3/NicotinD/issues/1242) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.31](https://github.com/kevinch3/NicotinD/compare/v0.8.30...v0.8.31) (2026-09-21)

### Features

* **transcode:** normalize loudness in the Opus header, not the audio ([#1243](https://github.com/kevinch3/NicotinD/issues/1243)) ([4ce8a91](https://github.com/kevinch3/NicotinD/commit/4ce8a917e0f26f1fd7e032cdbfebb4f465a2a8eb)), references [#1240](https://github.com/kevinch3/NicotinD/issues/1240) [#723](https://github.com/kevinch3/NicotinD/issues/723) [#1240](https://github.com/kevinch3/NicotinD/issues/1240)
## [0.8.30](https://github.com/kevinch3/NicotinD/compare/v0.8.29...v0.8.30) (2026-09-21)

### Features

* **transcode:** pick the Opus rate from each file's own bitrate ([#1242](https://github.com/kevinch3/NicotinD/issues/1242)) ([71a58aa](https://github.com/kevinch3/NicotinD/commit/71a58aabf6858a3b91fdd534e8d3b38571cfc8cb)), references [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.29](https://github.com/kevinch3/NicotinD/compare/v0.8.28...v0.8.29) (2026-09-20)

### Features

* **transcode:** a durable record of whole-library conversion runs ([#1239](https://github.com/kevinch3/NicotinD/issues/1239)) ([fa1da1f](https://github.com/kevinch3/NicotinD/commit/fa1da1f96f80ccefe26273e8f3053fb2b7614cc3)), references [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.28](https://github.com/kevinch3/NicotinD/compare/v0.8.27...v0.8.28) (2026-09-20)

### Bug Fixes

* **scripts:** normalize-library is dry-run by default like every sibling ([#1238](https://github.com/kevinch3/NicotinD/issues/1238)) ([8348859](https://github.com/kevinch3/NicotinD/commit/834885905bad72110728015d762cb2092186554c)), closes [#1237](https://github.com/kevinch3/NicotinD/issues/1237), references [#1234](https://github.com/kevinch3/NicotinD/issues/1234)
## [0.8.27](https://github.com/kevinch3/NicotinD/compare/v0.8.26...v0.8.27) (2026-09-20)

### Bug Fixes

* **transcode:** keep originals when reorganize re-encodes the library ([#1236](https://github.com/kevinch3/NicotinD/issues/1236)) ([24c1567](https://github.com/kevinch3/NicotinD/commit/24c1567761051192ef22e40f68ac8c86a78b618e)), references [#1235](https://github.com/kevinch3/NicotinD/issues/1235) [#723](https://github.com/kevinch3/NicotinD/issues/723) [#1234](https://github.com/kevinch3/NicotinD/issues/1234)
## [0.8.26](https://github.com/kevinch3/NicotinD/compare/v0.8.25...v0.8.26) (2026-09-20)

### Bug Fixes

* **transcode:** make the library pass actually keep the originals ([#1235](https://github.com/kevinch3/NicotinD/issues/1235)) ([7098146](https://github.com/kevinch3/NicotinD/commit/709814645e42b7e9c91e59a82f6b5d3ca71804ac)), references [#1228](https://github.com/kevinch3/NicotinD/issues/1228) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.25](https://github.com/kevinch3/NicotinD/compare/v0.8.24...v0.8.25) (2026-09-20)

### Features

* **artwork:** embed album art back into Opus files that lost it ([#1233](https://github.com/kevinch3/NicotinD/issues/1233)) ([d8434f9](https://github.com/kevinch3/NicotinD/commit/d8434f9eeb616199b9955afa7baccdb54bd79b47)), references [#978](https://github.com/kevinch3/NicotinD/issues/978) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.24](https://github.com/kevinch3/NicotinD/compare/v0.8.23...v0.8.24) (2026-09-20)

### Performance

* **transcode:** pool the library conversion's encodes ([#1232](https://github.com/kevinch3/NicotinD/issues/1232)) ([f236830](https://github.com/kevinch3/NicotinD/commit/f2368306a4bff8bb6abbf1e2c814bb21e0d06d28)), references [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.23](https://github.com/kevinch3/NicotinD/compare/v0.8.22...v0.8.23) (2026-09-20)

### Bug Fixes

* **transcode:** carry cover art and readable ids through the Opus encode ([#1230](https://github.com/kevinch3/NicotinD/issues/1230)) ([17b9a06](https://github.com/kevinch3/NicotinD/commit/17b9a068d8d298dbf0177ea0945573fd22c116ed)), closes [#1226](https://github.com/kevinch3/NicotinD/issues/1226), references [#1226](https://github.com/kevinch3/NicotinD/issues/1226) [#917](https://github.com/kevinch3/NicotinD/issues/917) [#723](https://github.com/kevinch3/NicotinD/issues/723)
## [0.8.22](https://github.com/kevinch3/NicotinD/compare/v0.8.21...v0.8.22) (2026-09-20)

### Features

* **artwork:** a harness for embedding cover art in Opus, and the cap it found ([#1229](https://github.com/kevinch3/NicotinD/issues/1229)) ([fe3e2dc](https://github.com/kevinch3/NicotinD/commit/fe3e2dc9c2372417e81e260abc553b67588f75ec)), references [#1226](https://github.com/kevinch3/NicotinD/issues/1226) [#1226](https://github.com/kevinch3/NicotinD/issues/1226)
## [0.8.21](https://github.com/kevinch3/NicotinD/compare/v0.8.20...v0.8.21) (2026-09-20)

### Features

* **transcode:** keep the original instead of deleting it, for the library pass ([#1228](https://github.com/kevinch3/NicotinD/issues/1228)) ([84e12de](https://github.com/kevinch3/NicotinD/commit/84e12deda2bdfd37cac174caa3771b44d5f9bdf1)), references [#826](https://github.com/kevinch3/NicotinD/issues/826) [#1226](https://github.com/kevinch3/NicotinD/issues/1226) [#1225](https://github.com/kevinch3/NicotinD/issues/1225)
## [0.8.20](https://github.com/kevinch3/NicotinD/compare/v0.8.19...v0.8.20) (2026-09-20)

### Bug Fixes

* **transcode:** verify before deleting the original, and fail closed ([#1227](https://github.com/kevinch3/NicotinD/issues/1227)) ([fa2ac7f](https://github.com/kevinch3/NicotinD/commit/fa2ac7f5d58508c7fc6542253ba23c341785ef54))
## [0.8.19](https://github.com/kevinch3/NicotinD/compare/v0.8.18...v0.8.19) (2026-09-20)

### Bug Fixes

* **transcode:** mp3 to Opus silently dropped bpm, key and lyrics ([#1225](https://github.com/kevinch3/NicotinD/issues/1225)) ([3072919](https://github.com/kevinch3/NicotinD/commit/3072919b4e9ee4fb4dfbedd85562eb8eaf0eafb1)), references [#1151](https://github.com/kevinch3/NicotinD/issues/1151) [#1177](https://github.com/kevinch3/NicotinD/issues/1177) [#1151](https://github.com/kevinch3/NicotinD/issues/1151) [#1177](https://github.com/kevinch3/NicotinD/issues/1177)
## [0.8.18](https://github.com/kevinch3/NicotinD/compare/v0.8.17...v0.8.18) (2026-09-20)

### Features

* **carry:** cover every song-keyed table, with the denominator from the schema ([#1224](https://github.com/kevinch3/NicotinD/issues/1224)) ([e2bb66c](https://github.com/kevinch3/NicotinD/commit/e2bb66cb41078ef18af431b1809a8a6950eff1ba)), references [#259](https://github.com/kevinch3/NicotinD/issues/259) [#259](https://github.com/kevinch3/NicotinD/issues/259) [#856](https://github.com/kevinch3/NicotinD/issues/856)
## [0.8.17](https://github.com/kevinch3/NicotinD/compare/v0.8.16...v0.8.17) (2026-09-20)

### Features

* **transcode:** one shared disk-headroom probe, and a preflight on the library pass ([#1222](https://github.com/kevinch3/NicotinD/issues/1222)) ([0d08bfa](https://github.com/kevinch3/NicotinD/commit/0d08bfaaab1fb7f0eb11276d4032739e534d1542)), references [#1021](https://github.com/kevinch3/NicotinD/issues/1021) [#1021](https://github.com/kevinch3/NicotinD/issues/1021)
## [0.8.16](https://github.com/kevinch3/NicotinD/compare/v0.8.15...v0.8.16) (2026-09-20)

### Bug Fixes

* **library-paths:** offline walkers used the shipped reserved set, not the configured one ([#1219](https://github.com/kevinch3/NicotinD/issues/1219)) ([eeac572](https://github.com/kevinch3/NicotinD/commit/eeac572b3b8ad9dd695df8321f9201e9185a3df2)), references [#826](https://github.com/kevinch3/NicotinD/issues/826) [#824](https://github.com/kevinch3/NicotinD/issues/824)
* **setup:** give the lossless-to-Opus toggle a store that actually governs it ([#1217](https://github.com/kevinch3/NicotinD/issues/1217)) ([914df49](https://github.com/kevinch3/NicotinD/commit/914df495ee26b80230d7b32a8bf7635d6a12fcef)), closes [#1216](https://github.com/kevinch3/NicotinD/issues/1216), references [#824](https://github.com/kevinch3/NicotinD/issues/824) [#1121](https://github.com/kevinch3/NicotinD/issues/1121) [#1177](https://github.com/kevinch3/NicotinD/issues/1177)
* **transcode:** dry-run reported the whole original size as reclaimable ([#1218](https://github.com/kevinch3/NicotinD/issues/1218)) ([72de594](https://github.com/kevinch3/NicotinD/commit/72de594bdbcc23815c33b987d9d8ce49127a1c26)), references [#723](https://github.com/kevinch3/NicotinD/issues/723)
* **web:** artwork-backfill never reached the MaintenanceStatus task union ([#1220](https://github.com/kevinch3/NicotinD/issues/1220)) ([c4b46b7](https://github.com/kevinch3/NicotinD/commit/c4b46b7f9a49ac52a18dc528412977ab4a65d04e))
## [0.8.15](https://github.com/kevinch3/NicotinD/compare/v0.8.14...v0.8.15) (2026-09-20)

### Features

* **lyrics:** correct timing with a stored offset, and flag an LRC that outlasts its file ([#1215](https://github.com/kevinch3/NicotinD/issues/1215)) ([491e00f](https://github.com/kevinch3/NicotinD/commit/491e00f65bd950c305c26893d281b38b076219b7)), references [#1212](https://github.com/kevinch3/NicotinD/issues/1212) [#1212](https://github.com/kevinch3/NicotinD/issues/1212)
## [0.8.14](https://github.com/kevinch3/NicotinD/compare/v0.8.13...v0.8.14) (2026-09-20)

### Features

* **curation:** triage cards serve closed options only; prose flags stay with the agent ([#1213](https://github.com/kevinch3/NicotinD/issues/1213)) ([3fe009a](https://github.com/kevinch3/NicotinD/commit/3fe009a613d55bccc72bb4814af563791060f059)), references [#1210](https://github.com/kevinch3/NicotinD/issues/1210) [#1211](https://github.com/kevinch3/NicotinD/issues/1211)

### Bug Fixes

* **lyrics:** rank a source match on duration, and record what it matched ([#1214](https://github.com/kevinch3/NicotinD/issues/1214)) ([47e316c](https://github.com/kevinch3/NicotinD/commit/47e316c6639c231b30f625e1d9358dd9749e4903)), references [#1212](https://github.com/kevinch3/NicotinD/issues/1212)
## [0.8.13](https://github.com/kevinch3/NicotinD/compare/v0.8.12...v0.8.13) (2026-09-20)

### Bug Fixes

* **player:** void the recovery state on a track change ([#1206](https://github.com/kevinch3/NicotinD/issues/1206)) ([#1207](https://github.com/kevinch3/NicotinD/issues/1207)) ([4904c5e](https://github.com/kevinch3/NicotinD/commit/4904c5ebeeb65604ca6c83cebf50a1fd99b5c75f))
## [0.8.12](https://github.com/kevinch3/NicotinD/compare/v0.8.11...v0.8.12) (2026-09-19)

### Bug Fixes

* **fdroid:** build the release APK on JDK 21, the one F-Droid uses ([#1204](https://github.com/kevinch3/NicotinD/issues/1204)) ([58c1e01](https://github.com/kevinch3/NicotinD/commit/58c1e014834055256eaa14a85fc6718b7080fddd)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.11](https://github.com/kevinch3/NicotinD/compare/v0.8.10...v0.8.11) (2026-09-19)

### Bug Fixes

* **fdroid:** pin node in the recipes — the buildserver's is too old for Angular ([#1202](https://github.com/kevinch3/NicotinD/issues/1202)) ([4b05a6a](https://github.com/kevinch3/NicotinD/commit/4b05a6a39af74c533db1965948438caf81642f95)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
* **fdroid:** scandelete node_modules — the source scanner rejects bun's binaries ([#1203](https://github.com/kevinch3/NicotinD/issues/1203)) ([9c55f53](https://github.com/kevinch3/NicotinD/commit/9c55f53af05ec7e3dd3120576c7f5744206a67ce)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168) [#1202](https://github.com/kevinch3/NicotinD/issues/1202)
## [0.8.10](https://github.com/kevinch3/NicotinD/compare/v0.8.9...v0.8.10) (2026-09-19)

### Bug Fixes

* **fdroid:** publish the author name as Kevin Roberts ([#1201](https://github.com/kevinch3/NicotinD/issues/1201)) ([ba420ab](https://github.com/kevinch3/NicotinD/commit/ba420abba3e9d7d6326cc53e9d1153439e6a1f7e)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.9](https://github.com/kevinch3/NicotinD/compare/v0.8.8...v0.8.9) (2026-09-19)

### Bug Fixes

* **fdroid:** one command per recipe entry, and a commit hash instead of a tag ([#1200](https://github.com/kevinch3/NicotinD/issues/1200)) ([ab22618](https://github.com/kevinch3/NicotinD/commit/ab226182171fdb3aa534a974142fa08953e68dae)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.8](https://github.com/kevinch3/NicotinD/compare/v0.8.7...v0.8.8) (2026-09-19)

### Bug Fixes

* **fdroid:** metadata-only phone/tv flavours, and the TV app entry ([#1199](https://github.com/kevinch3/NicotinD/issues/1199)) ([6fa9112](https://github.com/kevinch3/NicotinD/commit/6fa9112cd95bb5e16d75850633bbf69cb86c2a4b)), references [#1189](https://github.com/kevinch3/NicotinD/issues/1189) [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.7](https://github.com/kevinch3/NicotinD/compare/v0.8.6...v0.8.7) (2026-09-18)

### Bug Fixes

* **fdroid:** carry the Android version as literals F-Droid can read ([#1198](https://github.com/kevinch3/NicotinD/issues/1198)) ([a8c2d10](https://github.com/kevinch3/NicotinD/commit/a8c2d10abc01cdeb0c12009be0740440b8dcd47a)), references [#1196](https://github.com/kevinch3/NicotinD/issues/1196) [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.6](https://github.com/kevinch3/NicotinD/compare/v0.8.5...v0.8.6) (2026-09-18)

### Bug Fixes

* **mobile:** make the Android build reproducible for F-Droid ([#1197](https://github.com/kevinch3/NicotinD/issues/1197)) ([e45bd74](https://github.com/kevinch3/NicotinD/commit/e45bd74381d43eba69b0b4945b202751eb17215b)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.5](https://github.com/kevinch3/NicotinD/compare/v0.8.4...v0.8.5) (2026-09-18)

### Bug Fixes

* **release:** generate the F-Droid changelog inside the release commit ([#1196](https://github.com/kevinch3/NicotinD/issues/1196)) ([51e5a20](https://github.com/kevinch3/NicotinD/commit/51e5a20dbbfb5b4c470b95754d5482e34e1e1aa3)), references [#1195](https://github.com/kevinch3/NicotinD/issues/1195) [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.4](https://github.com/kevinch3/NicotinD/compare/v0.8.3...v0.8.4) (2026-09-18)

### Bug Fixes

* **fdroid:** move the fastlane tree to the repo root, where fdroidserver looks ([#1195](https://github.com/kevinch3/NicotinD/issues/1195)) ([5c1940f](https://github.com/kevinch3/NicotinD/commit/5c1940f4c070caf619766541ac2951df25017327)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168) [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.3](https://github.com/kevinch3/NicotinD/compare/v0.8.2...v0.8.3) (2026-09-18)

### Bug Fixes

* **fdroid:** point the recipe at v0.8.2, and fix two listing defects ([#1194](https://github.com/kevinch3/NicotinD/issues/1194)) ([356eb54](https://github.com/kevinch3/NicotinD/commit/356eb541a41b153649408b457b204d9999de20ee)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168) [#1179](https://github.com/kevinch3/NicotinD/issues/1179)
## [0.8.2](https://github.com/kevinch3/NicotinD/compare/v0.8.1...v0.8.2) (2026-09-18)

### Features

* **fdroid:** version a bare checkout, and land the fdroiddata build recipe ([#1193](https://github.com/kevinch3/NicotinD/issues/1193)) ([7c1aac6](https://github.com/kevinch3/NicotinD/commit/7c1aac6cbd1c7564bf34ca92fbe19ab2c7f51089)), references [#1187](https://github.com/kevinch3/NicotinD/issues/1187) [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.8.1](https://github.com/kevinch3/NicotinD/compare/v0.8.0...v0.8.1) (2026-09-18)

### Bug Fixes

* **slskd:** prune the incomplete dir slskd leaks onto the Docker data root ([#1192](https://github.com/kevinch3/NicotinD/issues/1192)) ([e7452f7](https://github.com/kevinch3/NicotinD/commit/e7452f78478be2f22032edda11139400f8ae15aa)), closes [#1145](https://github.com/kevinch3/NicotinD/issues/1145)
## [0.8.0](https://github.com/kevinch3/NicotinD/compare/v0.7.1...v0.8.0) (2026-09-17)

### ⚠ BREAKING CHANGES

* **mobile:** the TV APK's applicationId is now ar.kevinroberts.nicotind.tv
  on every channel. A TV APK sideloaded before 0.7.x carries the old shared id, so
  the new one installs alongside it rather than upgrading it — remove the stale
  copy by hand. Phone and TV are now separate apps, which also makes two F-Droid
  entries possible.

  Each release publishes two APKs instead of four: the release's own APKs are what
  our F-Droid repository serves. The self-updater is hidden at runtime when a
  store installed the app, which replaced the build flavour.

### Features

* **mobile:** one APK per form factor — collapse the F-Droid build flavour ([#1189](https://github.com/kevinch3/NicotinD/issues/1189)) ([063d8fc](https://github.com/kevinch3/NicotinD/commit/063d8fcdd29c64587d34a66f7a36296c52fa275b)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.7.1](https://github.com/kevinch3/NicotinD/compare/v0.7.0...v0.7.1) (2026-09-17)

### Bug Fixes

* **playback:** end a session on demand, and give every e2e spec a fresh one ([#1188](https://github.com/kevinch3/NicotinD/issues/1188)) ([5d86c27](https://github.com/kevinch3/NicotinD/commit/5d86c27386b734491d0acbf47a80ded1b3a58a2f)), references [#1182](https://github.com/kevinch3/NicotinD/issues/1182) [#1110](https://github.com/kevinch3/NicotinD/issues/1110) [#1116](https://github.com/kevinch3/NicotinD/issues/1116) [#1182](https://github.com/kevinch3/NicotinD/issues/1182) [#1182](https://github.com/kevinch3/NicotinD/issues/1182) [#1185](https://github.com/kevinch3/NicotinD/issues/1185)
## [0.7.0](https://github.com/kevinch3/NicotinD/compare/v0.6.60...v0.7.0) (2026-09-17)

### ⚠ BREAKING CHANGES

* **mobile:** the in-app "Scan QR" button is gone from the server picker and
  from Settings → Devices, along with the CAMERA permission and iOS's
  NSCameraUsageDescription. QR pairing is now the OS camera app path only (the
  QR's link opens the server's own /pair page); the manual pairing code remains
  the typed fallback, and was always the only option on TV.

  WHY, in the order the costs were paid:

  - Its native lib `com.github.outsystems:osbarcode-android` was served ONLY by
    OutSystems' private Azure Maven feed. That disqualifies the build from the
    official F-Droid repository outright — prebuilt binaries are trusted from
    Debian and a short list of Maven repos, and that is not one of them.
  - That feed broke the android release job three times: an extra root repo
    (v0.1.222), a minSdk floor (v0.1.222), and an HTTP 503 that failed a release
    in which nothing of ours had changed (v0.5.53).
  - It arrived with 20 MB of Google ML Kit for a scanning backend the app never
    selected (#1170/#1172).

### Features

* **mobile:** remove the QR scanner, and with it the private Maven feed ([#1187](https://github.com/kevinch3/NicotinD/issues/1187)) ([0f77024](https://github.com/kevinch3/NicotinD/commit/0f77024680c5bfd55e1649308103644ac87880d9)), references [1170/#1172](https://github.com/kevinch3/NicotinD/issues/1172) [#1168](https://github.com/kevinch3/NicotinD/issues/1168) [#1170](https://github.com/kevinch3/NicotinD/issues/1170)
## [0.6.60](https://github.com/kevinch3/NicotinD/compare/v0.6.59...v0.6.60) (2026-09-17)

### Bug Fixes

* **ci:** stop a bad Pages run from deleting the live F-Droid repository ([#1184](https://github.com/kevinch3/NicotinD/issues/1184)) ([9e0f5a7](https://github.com/kevinch3/NicotinD/commit/9e0f5a77b873a647dda8804b989f3bda10ef04e9)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.6.59](https://github.com/kevinch3/NicotinD/compare/v0.6.58...v0.6.59) (2026-09-17)

### Features

* **ci:** publish our own signed F-Droid repository alongside the catalog ([#1181](https://github.com/kevinch3/NicotinD/issues/1181)) ([f88dc44](https://github.com/kevinch3/NicotinD/commit/f88dc44db4fe7c9b6d13517219e083cc5e033a37)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
## [0.6.58](https://github.com/kevinch3/NicotinD/compare/v0.6.57...v0.6.58) (2026-09-16)

### Bug Fixes

* **radio:** make dump-radio default to the axis the server serves ([#1180](https://github.com/kevinch3/NicotinD/issues/1180)) ([c73bcfe](https://github.com/kevinch3/NicotinD/commit/c73bcfeffef591d9047c11501eb7ce613dacfc2a)), closes [#1161](https://github.com/kevinch3/NicotinD/issues/1161), references [#1121](https://github.com/kevinch3/NicotinD/issues/1121)
## [0.6.57](https://github.com/kevinch3/NicotinD/compare/v0.6.56...v0.6.57) (2026-09-16)

### Features

* **mobile:** F-Droid store metadata for both app entries ([#1179](https://github.com/kevinch3/NicotinD/issues/1179)) ([471c5ad](https://github.com/kevinch3/NicotinD/commit/471c5adc49ff12f4ff2b436d470f97135a7504a2)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)

### Bug Fixes

* **tags:** read back bpm, discNumber and an ID3v2.4 year ([#1178](https://github.com/kevinch3/NicotinD/issues/1178)) ([8a648b1](https://github.com/kevinch3/NicotinD/commit/8a648b16d8b9420735c7155a1411944e281023a8)), closes [#1151](https://github.com/kevinch3/NicotinD/issues/1151), references [#964](https://github.com/kevinch3/NicotinD/issues/964) [#1013](https://github.com/kevinch3/NicotinD/issues/1013) [#1177](https://github.com/kevinch3/NicotinD/issues/1177)
## [0.6.56](https://github.com/kevinch3/NicotinD/compare/v0.6.55...v0.6.56) (2026-09-16)

### Bug Fixes

* **ci:** attach the release APKs before verifying the F-Droid variant ([#1173](https://github.com/kevinch3/NicotinD/issues/1173)) ([1eefed2](https://github.com/kevinch3/NicotinD/commit/1eefed22e5de824eb50025c31def1a59492735ea)), references [#1168](https://github.com/kevinch3/NicotinD/issues/1168)
* **desktop:** pin the staged backend deps to the installed versions ([#1175](https://github.com/kevinch3/NicotinD/issues/1175)) ([73567c2](https://github.com/kevinch3/NicotinD/commit/73567c2be92c2745257423fbce6fc90af22eeb01)), closes [#1174](https://github.com/kevinch3/NicotinD/issues/1174)
## [0.6.55](https://github.com/kevinch3/NicotinD/compare/v0.6.54...v0.6.55) (2026-09-16)

### Performance

* **mobile:** drop Google ML Kit from the Android build (30 MB -> 10.5 MB) ([#1172](https://github.com/kevinch3/NicotinD/issues/1172)) ([d427cdb](https://github.com/kevinch3/NicotinD/commit/d427cdb312b726df0d2c63c258b3cec4bdfe9f99)), references [#1170](https://github.com/kevinch3/NicotinD/issues/1170)
## [0.6.54](https://github.com/kevinch3/NicotinD/compare/v0.6.53...v0.6.54) (2026-09-15)

### Features

* **web:** offer to install the PWA in-app ([#1167](https://github.com/kevinch3/NicotinD/issues/1167)) ([a940610](https://github.com/kevinch3/NicotinD/commit/a94061064b392170fdbecc8ead3e5ff1b6dca520)), references [#1126](https://github.com/kevinch3/NicotinD/issues/1126)
## [0.6.53](https://github.com/kevinch3/NicotinD/compare/v0.6.52...v0.6.53) (2026-09-15)

### Bug Fixes

* **e2e:** scope the device-row assertions to at least one row, and revoke through it ([#1166](https://github.com/kevinch3/NicotinD/issues/1166)) ([e00d02e](https://github.com/kevinch3/NicotinD/commit/e00d02e28fb5ebee65d61164d9efc2ac2e315670)), references [#1116](https://github.com/kevinch3/NicotinD/issues/1116)
## [0.6.52](https://github.com/kevinch3/NicotinD/compare/v0.6.51...v0.6.52) (2026-09-15)

### Bug Fixes

* **e2e:** one test per route for the collapsed-on-first-load assertion ([#1165](https://github.com/kevinch3/NicotinD/issues/1165)) ([67494c9](https://github.com/kevinch3/NicotinD/commit/67494c9719b3f6f92ed5ad5eb83b3871c4db1c0a))
## [0.6.51](https://github.com/kevinch3/NicotinD/compare/v0.6.50...v0.6.51) (2026-09-15)

### Features

* **radio:** make the learned genre axis the default (formula v9) ([#1158](https://github.com/kevinch3/NicotinD/issues/1158)) ([ef1f14d](https://github.com/kevinch3/NicotinD/commit/ef1f14d41c06da91603a491ed5dab4dff5ff3b88))
* **web:** in-app About page with the AGPL §13 source offer ([#1157](https://github.com/kevinch3/NicotinD/issues/1157)) ([49dfa59](https://github.com/kevinch3/NicotinD/commit/49dfa59b81a76a0c9a8b3d5d4bfb2c03041925cf))

### Bug Fixes

* **a11y:** name the Now Playing repeat control and raise the version button's contrast ([#1163](https://github.com/kevinch3/NicotinD/issues/1163)) ([7d68dd5](https://github.com/kevinch3/NicotinD/commit/7d68dd5555bd18d21373c1a30ed2ab099e89b54e))
* **e2e:** a poll predicate must not read a locator its own success removes ([#1162](https://github.com/kevinch3/NicotinD/issues/1162)) ([9307d53](https://github.com/kevinch3/NicotinD/commit/9307d53ef72047add501665141df2dda0040377a))
* **health:** count albums hunted through acquisition_jobs as incomplete ([#1154](https://github.com/kevinch3/NicotinD/issues/1154)) ([2b2178b](https://github.com/kevinch3/NicotinD/commit/2b2178bc3e25181b275bb9ed7a2632bdc43d2ff6))
* **karaoke:** band-limited mid/side vocal mute on a versioned novox cache key ([#1156](https://github.com/kevinch3/NicotinD/issues/1156)) ([8f016dd](https://github.com/kevinch3/NicotinD/commit/8f016dd8ad252cf5de109131e523cf2be8898d15))
* **tags:** rewrite the mp3 container when an in-place ID3 write does not stick ([#1152](https://github.com/kevinch3/NicotinD/issues/1152)) ([85d15aa](https://github.com/kevinch3/NicotinD/commit/85d15aaefa441c9a9c745a7b038aca1a6a391d09))
## [0.6.50](https://github.com/kevinch3/NicotinD/compare/v0.6.49...v0.6.50) (2026-09-15)

### Bug Fixes

* **analysis:** one /analyze worker and a budget derived from the sidecar's own window ([#1150](https://github.com/kevinch3/NicotinD/issues/1150)) ([532b08d](https://github.com/kevinch3/NicotinD/commit/532b08d2846842df8cd1a27a1f3e8611a071c983))
* **downloads:** one denominator for the progress bar and the card count ([#1148](https://github.com/kevinch3/NicotinD/issues/1148)) ([a1315cf](https://github.com/kevinch3/NicotinD/commit/a1315cf277d9affa0cc40b0e429ed5203bf77fb3))
* **library:** gate the library list query plan and cap the artists list ([#1153](https://github.com/kevinch3/NicotinD/issues/1153)) ([92346c1](https://github.com/kevinch3/NicotinD/commit/92346c1a831facb81dfefc2bf61b4aeb509479bf))
## [0.6.49](https://github.com/kevinch3/NicotinD/compare/v0.6.48...v0.6.49) (2026-09-15)

### Features

* **ops:** watch kpc from the edge droplet, because on-host checks cannot see this ([#1144](https://github.com/kevinch3/NicotinD/issues/1144)) ([9da5983](https://github.com/kevinch3/NicotinD/commit/9da598362125b682ccc9c6baa790ddb2a04e957a)), references [#1143](https://github.com/kevinch3/NicotinD/issues/1143)
## [0.6.48](https://github.com/kevinch3/NicotinD/compare/v0.6.47...v0.6.48) (2026-09-15)

### Bug Fixes

* **analysis:** window the /analyze decode and stamp its un-ledgered failures ([#1140](https://github.com/kevinch3/NicotinD/issues/1140)) ([f6a07c9](https://github.com/kevinch3/NicotinD/commit/f6a07c9706f8d035bfdf0ad7cec6f0d40f6f625c)), references [#851](https://github.com/kevinch3/NicotinD/issues/851)
## [0.6.47](https://github.com/kevinch3/NicotinD/compare/v0.6.46...v0.6.47) (2026-09-14)

### Features

* **tv:** karaoke on the player, three layout fixes, and the TV bundle rendered in Chromium e2e ([#1141](https://github.com/kevinch3/NicotinD/issues/1141)) ([c39aba2](https://github.com/kevinch3/NicotinD/commit/c39aba25e524f06c9684139bafb2582f31adec47)), references [#1132](https://github.com/kevinch3/NicotinD/issues/1132) [#1133](https://github.com/kevinch3/NicotinD/issues/1133) [#1135](https://github.com/kevinch3/NicotinD/issues/1135) [#438](https://github.com/kevinch3/NicotinD/issues/438) [#1134](https://github.com/kevinch3/NicotinD/issues/1134) [#1132](https://github.com/kevinch3/NicotinD/issues/1132) [#1135](https://github.com/kevinch3/NicotinD/issues/1135) [#1136](https://github.com/kevinch3/NicotinD/issues/1136)
## [0.6.46](https://github.com/kevinch3/NicotinD/compare/v0.6.45...v0.6.46) (2026-09-14)

### Bug Fixes

* e2e grid-strand recovery, i18n memo staleness + SW-block default, reused addon job id ([#1142](https://github.com/kevinch3/NicotinD/issues/1142)) ([8054aa2](https://github.com/kevinch3/NicotinD/commit/8054aa2ce17d4b281d916d2a64c2eceef38f2207)), closes [#1109](https://github.com/kevinch3/NicotinD/issues/1109), references [#784](https://github.com/kevinch3/NicotinD/issues/784) [#1109](https://github.com/kevinch3/NicotinD/issues/1109) [#708](https://github.com/kevinch3/NicotinD/issues/708) [#726](https://github.com/kevinch3/NicotinD/issues/726) [#784](https://github.com/kevinch3/NicotinD/issues/784) [#1106](https://github.com/kevinch3/NicotinD/issues/1106) [#1106](https://github.com/kevinch3/NicotinD/issues/1106) [#1106](https://github.com/kevinch3/NicotinD/issues/1106) [#1044](https://github.com/kevinch3/NicotinD/issues/1044) [#1106](https://github.com/kevinch3/NicotinD/issues/1106) [#1106](https://github.com/kevinch3/NicotinD/issues/1106) [#1081](https://github.com/kevinch3/NicotinD/issues/1081) [#1018](https://github.com/kevinch3/NicotinD/issues/1018)
## [0.6.45](https://github.com/kevinch3/NicotinD/compare/v0.6.44...v0.6.45) (2026-09-14)

### Bug Fixes

* **deploy:** bound every container's memory so a leak cannot take the host ([#1138](https://github.com/kevinch3/NicotinD/issues/1138)) ([3bdf16e](https://github.com/kevinch3/NicotinD/commit/3bdf16e89bb00487df669be7823462ac3306b9a8))
## [0.6.44](https://github.com/kevinch3/NicotinD/compare/v0.6.43...v0.6.44) (2026-09-14)

### Features

* **radio:** report the formula, genre axis and strategy that made the queue ([#1125](https://github.com/kevinch3/NicotinD/issues/1125)) ([130db9e](https://github.com/kevinch3/NicotinD/commit/130db9e8451a6adf3b9706218a664a85cd322b0b)), closes [#1124](https://github.com/kevinch3/NicotinD/issues/1124)

### Bug Fixes

* latest backlog bugs — e2e tracklist scoping, genre write path + umbrella-only metric, wrong-MBID contamination ([#1131](https://github.com/kevinch3/NicotinD/issues/1131)) ([def855e](https://github.com/kevinch3/NicotinD/commit/def855eca58a3ea47b7ca6bf8c0edae1baae206a)), closes [#1110](https://github.com/kevinch3/NicotinD/issues/1110) [#1092](https://github.com/kevinch3/NicotinD/issues/1092) [#1115](https://github.com/kevinch3/NicotinD/issues/1115) [#1112](https://github.com/kevinch3/NicotinD/issues/1112) [#1114](https://github.com/kevinch3/NicotinD/issues/1114), references [#1116](https://github.com/kevinch3/NicotinD/issues/1116) [#1109](https://github.com/kevinch3/NicotinD/issues/1109) [#1116](https://github.com/kevinch3/NicotinD/issues/1116) [#1092](https://github.com/kevinch3/NicotinD/issues/1092) [#941](https://github.com/kevinch3/NicotinD/issues/941) [#941](https://github.com/kevinch3/NicotinD/issues/941) [#1115](https://github.com/kevinch3/NicotinD/issues/1115) [#1115](https://github.com/kevinch3/NicotinD/issues/1115) [#694](https://github.com/kevinch3/NicotinD/issues/694) [#1129](https://github.com/kevinch3/NicotinD/issues/1129) [#1114](https://github.com/kevinch3/NicotinD/issues/1114) [#211](https://github.com/kevinch3/NicotinD/issues/211) [#1112](https://github.com/kevinch3/NicotinD/issues/1112) [#1114](https://github.com/kevinch3/NicotinD/issues/1114)
## [0.6.43](https://github.com/kevinch3/NicotinD/compare/v0.6.42...v0.6.43) (2026-09-13)

### Bug Fixes

* **radio:** calibrate the learned genre axis on the production library ([#1120](https://github.com/kevinch3/NicotinD/issues/1120)) ([b61d928](https://github.com/kevinch3/NicotinD/commit/b61d928cd5d7abee5147cd12c75541f1f2fe058c)), references [#1118](https://github.com/kevinch3/NicotinD/issues/1118) [#1119](https://github.com/kevinch3/NicotinD/issues/1119) [#1119](https://github.com/kevinch3/NicotinD/issues/1119)
## [0.6.42](https://github.com/kevinch3/NicotinD/compare/v0.6.41...v0.6.42) (2026-09-13)

### Bug Fixes

* PWA updates apply themselves; TV keeps playing and says where the audio is ([#1130](https://github.com/kevinch3/NicotinD/issues/1130)) ([94aec94](https://github.com/kevinch3/NicotinD/commit/94aec94e1dcb51d8ffe8960d840c0be5c67a8ed8)), references [#399](https://github.com/kevinch3/NicotinD/issues/399) [#1127](https://github.com/kevinch3/NicotinD/issues/1127) [#438](https://github.com/kevinch3/NicotinD/issues/438) [#1128](https://github.com/kevinch3/NicotinD/issues/1128) [#1126](https://github.com/kevinch3/NicotinD/issues/1126)
## [0.6.41](https://github.com/kevinch3/NicotinD/compare/v0.6.40...v0.6.41) (2026-09-12)

### Features

* **radio:** learned genre affinity from embedding centroids (spike, not yet scoring) ([#1118](https://github.com/kevinch3/NicotinD/issues/1118)) ([3ad2027](https://github.com/kevinch3/NicotinD/commit/3ad2027da8bdc66682a9cd4c74e2f207ee3207b5)), references [#258](https://github.com/kevinch3/NicotinD/issues/258)
## [0.6.40](https://github.com/kevinch3/NicotinD/compare/v0.6.39...v0.6.40) (2026-09-12)

### Bug Fixes

* **mcp:** let a required nullable arg's null value through the arg gate ([#1113](https://github.com/kevinch3/NicotinD/issues/1113)) ([0232c93](https://github.com/kevinch3/NicotinD/commit/0232c93a326bae054f8b5f431546c7bbbb35845e)), closes [#1111](https://github.com/kevinch3/NicotinD/issues/1111), references [#1111](https://github.com/kevinch3/NicotinD/issues/1111)
## [0.6.39](https://github.com/kevinch3/NicotinD/compare/v0.6.38...v0.6.39) (2026-09-12)

### Features

* **curation:** curator triage rounds from the library view ([#1117](https://github.com/kevinch3/NicotinD/issues/1117)) ([ee37e7a](https://github.com/kevinch3/NicotinD/commit/ee37e7afa485ab7b6884e40f5dd17231daa25eda)), references [#420](https://github.com/kevinch3/NicotinD/issues/420)
## [0.6.38](https://github.com/kevinch3/NicotinD/compare/v0.6.37...v0.6.38) (2026-09-10)

### Bug Fixes

* **audit:** split orphan_file into redundant copies and genuine indexing gaps ([#1101](https://github.com/kevinch3/NicotinD/issues/1101)) ([38f3e6a](https://github.com/kevinch3/NicotinD/commit/38f3e6aa4f35e5b2a7b2759564fa2419f21b8e34)), closes [#1079](https://github.com/kevinch3/NicotinD/issues/1079), references [#1079](https://github.com/kevinch3/NicotinD/issues/1079)
* **compose:** drop the Docker socket from the default compose file ([#1097](https://github.com/kevinch3/NicotinD/issues/1097)) ([e51253a](https://github.com/kevinch3/NicotinD/commit/e51253a1c882ca5af3b7d4fd9507367bb0ddac5d)), references [#1015](https://github.com/kevinch3/NicotinD/issues/1015)
* **downloads:** audit removing a download card ([#1096](https://github.com/kevinch3/NicotinD/issues/1096)) ([581b8a8](https://github.com/kevinch3/NicotinD/commit/581b8a875e5511c9c2c44ad5b25cfb3a29ee5623)), closes [#1086](https://github.com/kevinch3/NicotinD/issues/1086), references [#1081](https://github.com/kevinch3/NicotinD/issues/1081)
* **genre:** resolve override genres through the alias table at scan time ([#1098](https://github.com/kevinch3/NicotinD/issues/1098)) ([1dae49c](https://github.com/kevinch3/NicotinD/commit/1dae49c61c9b6b94fca203de7a755cf7639b75f9)), references [#1078](https://github.com/kevinch3/NicotinD/issues/1078)
* **genres:** a casing-only genre alias renames the value instead of no-oping ([#1103](https://github.com/kevinch3/NicotinD/issues/1103)) ([48422d1](https://github.com/kevinch3/NicotinD/commit/48422d17619a2815ff7faa2583f1ea3c81712c62)), references [#1074](https://github.com/kevinch3/NicotinD/issues/1074)
* **health:** judge the confirmed worklist against Lidarr's live tracklist ([#1105](https://github.com/kevinch3/NicotinD/issues/1105)) ([8ae135a](https://github.com/kevinch3/NicotinD/commit/8ae135ab4c291cea510a0256c93b7658efa4e63a)), references [#1080](https://github.com/kevinch3/NicotinD/issues/1080)
* **library:** an ID3v1 trailer no longer outvotes ID3v2 on the track number ([#1100](https://github.com/kevinch3/NicotinD/issues/1100)) ([f8152f8](https://github.com/kevinch3/NicotinD/commit/f8152f8a2c3ad27cbe931656815b79730a82f335)), closes [#1077](https://github.com/kevinch3/NicotinD/issues/1077), references [#1089](https://github.com/kevinch3/NicotinD/issues/1089)
* **library:** verify a retagged artist through the alias map ([#1095](https://github.com/kevinch3/NicotinD/issues/1095)) ([38bc0c4](https://github.com/kevinch3/NicotinD/commit/38bc0c466cc19994c932ee45b66931e674e254df)), closes [#1071](https://github.com/kevinch3/NicotinD/issues/1071)
* **scanner:** replace a rescanned song's artist credits instead of merging ([#1094](https://github.com/kevinch3/NicotinD/issues/1094)) ([2394c94](https://github.com/kevinch3/NicotinD/commit/2394c94a3d995fc86919c705d5f232e0574d5762)), closes [#1073](https://github.com/kevinch3/NicotinD/issues/1073)
## [0.6.37](https://github.com/kevinch3/NicotinD/compare/v0.6.36...v0.6.37) (2026-09-10)

### Bug Fixes

* **deps:** bump Angular to 22.1.6 to clear two new advisories in the shipping closure ([#1104](https://github.com/kevinch3/NicotinD/issues/1104)) ([67f07e1](https://github.com/kevinch3/NicotinD/commit/67f07e101811140e6890c68638367e04357d9eb6)), closes [#1102](https://github.com/kevinch3/NicotinD/issues/1102)
* **downloads:** a failed organize is retried without re-downloading the file ([#1093](https://github.com/kevinch3/NicotinD/issues/1093)) ([642558c](https://github.com/kevinch3/NicotinD/commit/642558cfa1572a42781fda765f760f5cbf94bdf0)), closes [#1025](https://github.com/kevinch3/NicotinD/issues/1025)
## [0.6.36](https://github.com/kevinch3/NicotinD/compare/v0.6.35...v0.6.36) (2026-09-10)

### Bug Fixes

* **library:** strip a leading digit only when it is the file's own track number ([#1091](https://github.com/kevinch3/NicotinD/issues/1091)) ([45876b6](https://github.com/kevinch3/NicotinD/commit/45876b6b8f9c7f3e56920811c57996b67e308e94)), closes [#1089](https://github.com/kevinch3/NicotinD/issues/1089), references [#1089](https://github.com/kevinch3/NicotinD/issues/1089) [#747](https://github.com/kevinch3/NicotinD/issues/747)
## [0.6.35](https://github.com/kevinch3/NicotinD/compare/v0.6.34...v0.6.35) (2026-09-10)

### Bug Fixes

* **worktree:** refuse to link a node_modules store drifted off bun.lock ([#1090](https://github.com/kevinch3/NicotinD/issues/1090)) ([da834b0](https://github.com/kevinch3/NicotinD/commit/da834b0cbc912fc620152a67faeec6f11280b430)), closes [#1088](https://github.com/kevinch3/NicotinD/issues/1088)
## [0.6.34](https://github.com/kevinch3/NicotinD/compare/v0.6.33...v0.6.34) (2026-09-10)

### Bug Fixes

* **downloads:** a re-sourced job keeps its replacement peer's files ([#1085](https://github.com/kevinch3/NicotinD/issues/1085)) ([2070a06](https://github.com/kevinch3/NicotinD/commit/2070a0610f0fb0b89888d44cfed034f0fb7b9a3b))
## [0.6.33](https://github.com/kevinch3/NicotinD/compare/v0.6.32...v0.6.33) (2026-09-10)

### Bug Fixes

* **downloads:** a removed card no longer wedges the whole addon poll ([#1082](https://github.com/kevinch3/NicotinD/issues/1082)) ([0b94e56](https://github.com/kevinch3/NicotinD/commit/0b94e56916ab71b61b672b04d7cb35cb03697c55))
## [0.6.32](https://github.com/kevinch3/NicotinD/compare/v0.6.31...v0.6.32) (2026-09-09)

### Features

* **remote:** one audible device — remote playback on by default, claim-on-play, "Playing on" strip ([#1075](https://github.com/kevinch3/NicotinD/issues/1075)) ([6d126c3](https://github.com/kevinch3/NicotinD/commit/6d126c3176c727fc5592b9fcf61e956b30705d76))
## [0.6.31](https://github.com/kevinch3/NicotinD/compare/v0.6.30...v0.6.31) (2026-09-09)

### Bug Fixes

* **downloads:** release the stuck addon job before re-sourcing it ([#1070](https://github.com/kevinch3/NicotinD/issues/1070)) ([2c4976f](https://github.com/kevinch3/NicotinD/commit/2c4976f3018dc2c6d3c61cbd7108decfe148f168)), closes [#1069](https://github.com/kevinch3/NicotinD/issues/1069)
## [0.6.30](https://github.com/kevinch3/NicotinD/compare/v0.6.29...v0.6.30) (2026-09-09)

### Features

* **downloads:** re-source a stuck download from another peer ([#1068](https://github.com/kevinch3/NicotinD/issues/1068)) ([d09c333](https://github.com/kevinch3/NicotinD/commit/d09c333e1699bb7dc3f574ec74e40fecfa358f55)), closes [#1065](https://github.com/kevinch3/NicotinD/issues/1065) [#1066](https://github.com/kevinch3/NicotinD/issues/1066), references [#991](https://github.com/kevinch3/NicotinD/issues/991)
## [0.6.29](https://github.com/kevinch3/NicotinD/compare/v0.6.28...v0.6.29) (2026-09-09)

### Bug Fixes

* **artwork:** a Lidarr remoteUrl is not always a URL ([#1062](https://github.com/kevinch3/NicotinD/issues/1062)) ([#1063](https://github.com/kevinch3/NicotinD/issues/1063)) ([65a95ea](https://github.com/kevinch3/NicotinD/commit/65a95eaa74ced707a88b2feecf18d124d4880559))
## [0.6.28](https://github.com/kevinch3/NicotinD/compare/v0.6.27...v0.6.28) (2026-09-09)

### Bug Fixes

* **library:** a failed list says so, and a blocked loop names its cause ([#1061](https://github.com/kevinch3/NicotinD/issues/1061)) ([6fb291e](https://github.com/kevinch3/NicotinD/commit/6fb291ee37e4371951fe252000d026913f3de7ff)), closes [#1059](https://github.com/kevinch3/NicotinD/issues/1059) [#1060](https://github.com/kevinch3/NicotinD/issues/1060), references [#1055](https://github.com/kevinch3/NicotinD/issues/1055) [#1055](https://github.com/kevinch3/NicotinD/issues/1055) [#1055](https://github.com/kevinch3/NicotinD/issues/1055) [#1058](https://github.com/kevinch3/NicotinD/issues/1058) [#1058](https://github.com/kevinch3/NicotinD/issues/1058)
## [0.6.27](https://github.com/kevinch3/NicotinD/compare/v0.6.26...v0.6.27) (2026-09-09)

### Bug Fixes

* **library:** evaluate the filter song-set once, not per entity row ([#1057](https://github.com/kevinch3/NicotinD/issues/1057)) ([9a91aa3](https://github.com/kevinch3/NicotinD/commit/9a91aa34eb92108e6c69060b62ba58f8d416bd88)), references [#1055](https://github.com/kevinch3/NicotinD/issues/1055)
## [0.6.26](https://github.com/kevinch3/NicotinD/compare/v0.6.25...v0.6.26) (2026-09-09)

### Bug Fixes

* **deploy:** give the slskd addon write access to the staging dir it owns ([#1056](https://github.com/kevinch3/NicotinD/issues/1056)) ([40489f9](https://github.com/kevinch3/NicotinD/commit/40489f9ee7c923da460737203a7141a9e3a7f315)), references [#1052](https://github.com/kevinch3/NicotinD/issues/1052)
## [0.6.25](https://github.com/kevinch3/NicotinD/compare/v0.6.24...v0.6.25) (2026-09-09)

### Bug Fixes

* **acquire:** reclaim the addon's stranded downloads on proof, not on a title match ([#1054](https://github.com/kevinch3/NicotinD/issues/1054)) ([195c626](https://github.com/kevinch3/NicotinD/commit/195c6268876201a589d71e277b8c4c277d53b3ed)), references [#1052](https://github.com/kevinch3/NicotinD/issues/1052)
## [0.6.24](https://github.com/kevinch3/NicotinD/compare/v0.6.23...v0.6.24) (2026-09-09)

### Bug Fixes

* **acquire:** earn the addon job release before it can delete files ([#1053](https://github.com/kevinch3/NicotinD/issues/1053)) ([878b648](https://github.com/kevinch3/NicotinD/commit/878b6482fa95a4106fb426cf27fc6998a733c13a)), references [#1052](https://github.com/kevinch3/NicotinD/issues/1052)
## [0.6.23](https://github.com/kevinch3/NicotinD/compare/v0.6.22...v0.6.23) (2026-09-09)

### Bug Fixes

* **acquire:** release the [#1049](https://github.com/kevinch3/NicotinD/issues/1049) hunt-lane fix, and note the answered/fired counts on the protocol page ([#1051](https://github.com/kevinch3/NicotinD/issues/1051)) ([fa7f5ba](https://github.com/kevinch3/NicotinD/commit/fa7f5baa870463b5251dec95fe9a829eb7be4e71)), references [#1050](https://github.com/kevinch3/NicotinD/issues/1050)
## [0.6.22](https://github.com/kevinch3/NicotinD/compare/v0.6.21...v0.6.22) (2026-09-09)

### Features

* **karaoke:** drop the ML vocal-separation sidecar, keep the basic mute ([#1041](https://github.com/kevinch3/NicotinD/issues/1041)) ([cbe0528](https://github.com/kevinch3/NicotinD/commit/cbe05280331ab5e1b58e5ee20da8ad1801163636)), closes [#1024](https://github.com/kevinch3/NicotinD/issues/1024), references [#603](https://github.com/kevinch3/NicotinD/issues/603) [#1019](https://github.com/kevinch3/NicotinD/issues/1019) [#1021](https://github.com/kevinch3/NicotinD/issues/1021) [#1020](https://github.com/kevinch3/NicotinD/issues/1020) [#683](https://github.com/kevinch3/NicotinD/issues/683) [#603](https://github.com/kevinch3/NicotinD/issues/603)

### Bug Fixes

* **deps:** clear five advisories that reached the shipping closure ([#1047](https://github.com/kevinch3/NicotinD/issues/1047)) ([38c4dc0](https://github.com/kevinch3/NicotinD/commit/38c4dc0d9298a8c1411f131f7478f1b3ede63ca4))
## [0.6.21](https://github.com/kevinch3/NicotinD/compare/v0.6.20...v0.6.21) (2026-09-08)

### Bug Fixes

* **acquire:** an offline source is not a miss, and not a terminal failure ([#1045](https://github.com/kevinch3/NicotinD/issues/1045)) ([ad95748](https://github.com/kevinch3/NicotinD/commit/ad95748a78c8a081eeff0fb7c162aa00dbdf993f)), references [#1040](https://github.com/kevinch3/NicotinD/issues/1040)
## [0.6.20](https://github.com/kevinch3/NicotinD/compare/v0.6.19...v0.6.20) (2026-09-08)

### Bug Fixes

* **web:** give "Report this track" a door the listener can see ([#1043](https://github.com/kevinch3/NicotinD/issues/1043)) ([89e705a](https://github.com/kevinch3/NicotinD/commit/89e705a76faac8ff5271a04301e2232c07ee427d)), closes [#1038](https://github.com/kevinch3/NicotinD/issues/1038), references [#1004](https://github.com/kevinch3/NicotinD/issues/1004)
## [0.6.19](https://github.com/kevinch3/NicotinD/compare/v0.6.18...v0.6.19) (2026-09-08)

### Bug Fixes

* **scanner:** bind a file to its best-matching canonical track, not the first ([#1039](https://github.com/kevinch3/NicotinD/issues/1039)) ([8c90886](https://github.com/kevinch3/NicotinD/commit/8c90886938a5a1f47c1ffbfab5c3b5e02e2045d6))
## [0.6.18](https://github.com/kevinch3/NicotinD/compare/v0.6.17...v0.6.18) (2026-09-08)

### Performance

* **downloads:** run the lossless→opus encode pooled across a batch ([#1036](https://github.com/kevinch3/NicotinD/issues/1036)) ([d38f916](https://github.com/kevinch3/NicotinD/commit/d38f91698ab202c34f1e1dd2e4ca430012ef92bd))
## [0.6.17](https://github.com/kevinch3/NicotinD/compare/v0.6.16...v0.6.17) (2026-09-08)

### Bug Fixes

* **downloads:** record the surviving copy when dedupe collapses an acquired file ([#1033](https://github.com/kevinch3/NicotinD/issues/1033)) ([501b7be](https://github.com/kevinch3/NicotinD/commit/501b7bec168decc45d98ff51dd8c45e946eaf7ad)), references [#1032](https://github.com/kevinch3/NicotinD/issues/1032)
## [0.6.16](https://github.com/kevinch3/NicotinD/compare/v0.6.15...v0.6.16) (2026-09-08)

### Performance

* **library:** reclassify only the albums a scan touched ([#1030](https://github.com/kevinch3/NicotinD/issues/1030)) ([73d7c12](https://github.com/kevinch3/NicotinD/commit/73d7c121e221773c794d22a9018c6a52b1acaef8))
## [0.6.15](https://github.com/kevinch3/NicotinD/compare/v0.6.14...v0.6.15) (2026-09-08)

### Bug Fixes

* **downloads:** serialize the shared library organizer ([#1029](https://github.com/kevinch3/NicotinD/issues/1029)) ([a6acd54](https://github.com/kevinch3/NicotinD/commit/a6acd5430d8577ba76d7b04895a88f30f2fc8162)), closes [#1026](https://github.com/kevinch3/NicotinD/issues/1026), references [#809](https://github.com/kevinch3/NicotinD/issues/809)
## [0.6.14](https://github.com/kevinch3/NicotinD/compare/v0.6.13...v0.6.14) (2026-09-08)

### Bug Fixes

* **separator:** make the sidecar work as the uid it actually runs as ([#1022](https://github.com/kevinch3/NicotinD/issues/1022)) ([a060e99](https://github.com/kevinch3/NicotinD/commit/a060e990fc97e461a2cbc1efe5ffab19bc07b56a)), closes [#1020](https://github.com/kevinch3/NicotinD/issues/1020)
## [0.6.13](https://github.com/kevinch3/NicotinD/compare/v0.6.12...v0.6.13) (2026-09-08)

### Bug Fixes

* **deploy:** stop a degraded sub-service and a full disk from failing silently ([#1023](https://github.com/kevinch3/NicotinD/issues/1023)) ([84c5485](https://github.com/kevinch3/NicotinD/commit/84c5485cce55601eb6308a53ce46402cc16b7ad1)), closes [#1019](https://github.com/kevinch3/NicotinD/issues/1019) [#1021](https://github.com/kevinch3/NicotinD/issues/1021), references [#1019](https://github.com/kevinch3/NicotinD/issues/1019) [#1021](https://github.com/kevinch3/NicotinD/issues/1021)
## [0.6.12](https://github.com/kevinch3/NicotinD/compare/v0.6.11...v0.6.12) (2026-09-08)

### Bug Fixes

* **curation:** name the right culprit when a tag write does not stick ([#1013](https://github.com/kevinch3/NicotinD/issues/1013)) ([37d88c3](https://github.com/kevinch3/NicotinD/commit/37d88c3c69d722b1ccf8b32cea277f4acc3e040a)), references [#964](https://github.com/kevinch3/NicotinD/issues/964)
## [0.6.11](https://github.com/kevinch3/NicotinD/compare/v0.6.10...v0.6.11) (2026-09-08)

### Bug Fixes

* **admin:** stop the duplicate finder clustering every non-Latin song ([#1016](https://github.com/kevinch3/NicotinD/issues/1016)) ([af4cb65](https://github.com/kevinch3/NicotinD/commit/af4cb65efdc3ef67f6abea233478ddac01c13745)), references [#951](https://github.com/kevinch3/NicotinD/issues/951)
* **deploy:** tell a bind-mount host which services need the music bind ([#1014](https://github.com/kevinch3/NicotinD/issues/1014)) ([f635c29](https://github.com/kevinch3/NicotinD/commit/f635c29b945d3aa76f833feb610cea19c3ae8f55)), closes [#1009](https://github.com/kevinch3/NicotinD/issues/1009)
* **enrichment:** let a pre-fix artist MBID be resolved again ([#1012](https://github.com/kevinch3/NicotinD/issues/1012)) ([543fa77](https://github.com/kevinch3/NicotinD/commit/543fa77e7841adbe89763fb3be3994600766ae47)), references [#611](https://github.com/kevinch3/NicotinD/issues/611) [#1008](https://github.com/kevinch3/NicotinD/issues/1008)
* **radio:** freeze the axes the poll actually scored on ([#1017](https://github.com/kevinch3/NicotinD/issues/1017)) ([c916d8d](https://github.com/kevinch3/NicotinD/commit/c916d8d991c2accaf0707cdd6eb1ec6a968994e2)), references [#940](https://github.com/kevinch3/NicotinD/issues/940)
## [0.6.10](https://github.com/kevinch3/NicotinD/compare/v0.6.9...v0.6.10) (2026-09-07)

### Features

* **curation:** let listeners report what is wrong with a track ([#1004](https://github.com/kevinch3/NicotinD/issues/1004)) ([5c00878](https://github.com/kevinch3/NicotinD/commit/5c0087804774b2524dfb0e793d4beef2d2d31e1b)), closes [#987](https://github.com/kevinch3/NicotinD/issues/987), references [#682](https://github.com/kevinch3/NicotinD/issues/682) [#996](https://github.com/kevinch3/NicotinD/issues/996)
* **web:** fold the waveform to a mono half on the seek line, and hold shuffle for a radio ([#1005](https://github.com/kevinch3/NicotinD/issues/1005)) ([40b47de](https://github.com/kevinch3/NicotinD/commit/40b47deee22ffe5d0546b9f8cd322f3876eebc91)), closes [#994](https://github.com/kevinch3/NicotinD/issues/994) [#995](https://github.com/kevinch3/NicotinD/issues/995), references [#994](https://github.com/kevinch3/NicotinD/issues/994) [#995](https://github.com/kevinch3/NicotinD/issues/995)
## [0.6.9](https://github.com/kevinch3/NicotinD/compare/v0.6.8...v0.6.9) (2026-09-07)

### Features

* **web:** name what is playing, and let the resize notch actually reach zero ([#1003](https://github.com/kevinch3/NicotinD/issues/1003)) ([40cf286](https://github.com/kevinch3/NicotinD/commit/40cf286b1d81da4810b886a2a6bf90c20b3ba272)), closes [#993](https://github.com/kevinch3/NicotinD/issues/993) [#996](https://github.com/kevinch3/NicotinD/issues/996), references [#996](https://github.com/kevinch3/NicotinD/issues/996) [#993](https://github.com/kevinch3/NicotinD/issues/993) [#996](https://github.com/kevinch3/NicotinD/issues/996)
## [0.6.8](https://github.com/kevinch3/NicotinD/compare/v0.6.7...v0.6.8) (2026-09-07)

### Bug Fixes

* **web:** say what "Fetch automatically" did, and stop the queue scrolling sideways ([#1002](https://github.com/kevinch3/NicotinD/issues/1002)) ([2a4c077](https://github.com/kevinch3/NicotinD/commit/2a4c077c0a0c04641baad1e1344d45dc7f99eebb)), closes [#988](https://github.com/kevinch3/NicotinD/issues/988) [#992](https://github.com/kevinch3/NicotinD/issues/992), references [#988](https://github.com/kevinch3/NicotinD/issues/988) [#992](https://github.com/kevinch3/NicotinD/issues/992)
## [0.6.7](https://github.com/kevinch3/NicotinD/compare/v0.6.6...v0.6.7) (2026-09-07)

### Bug Fixes

* **downloads:** a download says what it is and how big it is, from the start ([#1001](https://github.com/kevinch3/NicotinD/issues/1001)) ([fc39700](https://github.com/kevinch3/NicotinD/commit/fc39700bba860544c3aac8614edea753d7321d00)), closes [#989](https://github.com/kevinch3/NicotinD/issues/989) [#990](https://github.com/kevinch3/NicotinD/issues/990) [#991](https://github.com/kevinch3/NicotinD/issues/991), references [#655](https://github.com/kevinch3/NicotinD/issues/655)
## [0.6.6](https://github.com/kevinch3/NicotinD/compare/v0.6.5...v0.6.6) (2026-09-07)

### Features

* **web:** push library changes to open clients over a library events stream ([#1000](https://github.com/kevinch3/NicotinD/issues/1000)) ([1ad4c51](https://github.com/kevinch3/NicotinD/commit/1ad4c518b18269ee359adc2134854b4d0dce4419))
## [0.6.5](https://github.com/kevinch3/NicotinD/compare/v0.6.4...v0.6.5) (2026-09-07)

### Bug Fixes

* **acquisition:** a link that names one release must name its album ([#999](https://github.com/kevinch3/NicotinD/issues/999)) ([5d67f98](https://github.com/kevinch3/NicotinD/commit/5d67f98107f878afd4ccddf959840bc077bffc0f)), closes [#997](https://github.com/kevinch3/NicotinD/issues/997)
## [0.6.4](https://github.com/kevinch3/NicotinD/compare/v0.6.3...v0.6.4) (2026-09-07)

### Features

* **web:** one album grid per artist tab, not a library grid plus a discography grid ([#998](https://github.com/kevinch3/NicotinD/issues/998)) ([3925eba](https://github.com/kevinch3/NicotinD/commit/3925eba2154df36c0507e9dad31dd9169c028990)), references [706/#715](https://github.com/kevinch3/NicotinD/issues/715)
## [0.6.3](https://github.com/kevinch3/NicotinD/compare/v0.6.2...v0.6.3) (2026-09-07)

### Features

* **web:** link every album and artist name to its page ([#986](https://github.com/kevinch3/NicotinD/issues/986)) ([9c78d5c](https://github.com/kevinch3/NicotinD/commit/9c78d5c0080698857249e46faac04525163669ee))
## [0.6.2](https://github.com/kevinch3/NicotinD/compare/v0.6.1...v0.6.2) (2026-09-07)

### Features

* **radio:** named recommendation strategies with a variety control in the player ([#985](https://github.com/kevinch3/NicotinD/issues/985)) ([e9a7d9e](https://github.com/kevinch3/NicotinD/commit/e9a7d9ef5b5be9d4de78c0b43ec692e7bf874c45))
## [0.6.1](https://github.com/kevinch3/NicotinD/compare/v0.6.0...v0.6.1) (2026-09-07)

### Features

* **radio:** let a listener exclude tracks from every recommendation feed ([#982](https://github.com/kevinch3/NicotinD/issues/982)) ([#984](https://github.com/kevinch3/NicotinD/issues/984)) ([edc2833](https://github.com/kevinch3/NicotinD/commit/edc2833c86cd78f1b9aa1bf32ec9676e9217952e)), references [#660](https://github.com/kevinch3/NicotinD/issues/660)
## [0.6.0](https://github.com/kevinch3/NicotinD/compare/v0.5.88...v0.6.0) (2026-09-07)

### ⚠ BREAKING CHANGES

* **library:** ProcessingSettings loses `gates` and `holdForReview`
  (stale blobs are read and dropped), ProcessingStatus loses `quarantined`
  and `gateable`, PipelineStage loses `processing`, the job feed loses
  `quarantinedCount`, and /api/review/* plus /api/admin/processing/queue are
  removed.

  * test(e2e): cancel a still-downloading partial before discarding it

  With every item landed the job is done and has nothing to cancel; the spec
  now keeps a second track in flight so the card is cancellable, and accepts

### Features

* **library:** land scanned tracks immediately and remove the review hold ([#981](https://github.com/kevinch3/NicotinD/issues/981)) ([#983](https://github.com/kevinch3/NicotinD/issues/983)) ([1c4328b](https://github.com/kevinch3/NicotinD/commit/1c4328bed2ddc2a19d143ea89b8211c0a4b8abe5)), references [#810](https://github.com/kevinch3/NicotinD/issues/810) [#810](https://github.com/kevinch3/NicotinD/issues/810)
## [0.5.88](https://github.com/kevinch3/NicotinD/compare/v0.5.87...v0.5.88) (2026-09-07)

### Features

* **radio:** gate every recommendation feed on one eligibility predicate ([#980](https://github.com/kevinch3/NicotinD/issues/980)) ([f302ff8](https://github.com/kevinch3/NicotinD/commit/f302ff81b0eb0cac3bbb3e4ce4d47a3b6fb60bbf))

### Bug Fixes

* **scanner:** stop a canonical tracklist deleting the only copy of a track ([#976](https://github.com/kevinch3/NicotinD/issues/976)) ([d8dc1a8](https://github.com/kevinch3/NicotinD/commit/d8dc1a8b80fd44f6a27e6cd809deb4663f92cd87)), closes [#968](https://github.com/kevinch3/NicotinD/issues/968), references [#951](https://github.com/kevinch3/NicotinD/issues/951)
## [0.5.87](https://github.com/kevinch3/NicotinD/compare/v0.5.86...v0.5.87) (2026-09-07)

### Bug Fixes

* **artwork:** a stray cover in a shared bucket is not 1,229 albums' art ([#978](https://github.com/kevinch3/NicotinD/issues/978)) ([#979](https://github.com/kevinch3/NicotinD/issues/979)) ([f74a83e](https://github.com/kevinch3/NicotinD/commit/f74a83ea58708e8553aa5d409a403f295b024a1e))
## [0.5.86](https://github.com/kevinch3/NicotinD/compare/v0.5.85...v0.5.86) (2026-09-07)

### Bug Fixes

* **api:** clamp query integers, and close three curation dead-ends ([#975](https://github.com/kevinch3/NicotinD/issues/975)) ([d0ad02c](https://github.com/kevinch3/NicotinD/commit/d0ad02ccf5542c4b272b1ec4479d79bb06d1734d)), closes [#959](https://github.com/kevinch3/NicotinD/issues/959) [#945](https://github.com/kevinch3/NicotinD/issues/945) [#946](https://github.com/kevinch3/NicotinD/issues/946) [#956](https://github.com/kevinch3/NicotinD/issues/956), references [#945](https://github.com/kevinch3/NicotinD/issues/945) [#946](https://github.com/kevinch3/NicotinD/issues/946) [#956](https://github.com/kevinch3/NicotinD/issues/956) [#970](https://github.com/kevinch3/NicotinD/issues/970)
* **scanner:** stop letting walk order decide names, and stop it deleting rows ([#972](https://github.com/kevinch3/NicotinD/issues/972)) ([6e390a5](https://github.com/kevinch3/NicotinD/commit/6e390a5de3c83140ec0ffc0580ee1aeee3504e19)), closes [#955](https://github.com/kevinch3/NicotinD/issues/955) [#958](https://github.com/kevinch3/NicotinD/issues/958) [#961](https://github.com/kevinch3/NicotinD/issues/961), references [#958](https://github.com/kevinch3/NicotinD/issues/958) [#222](https://github.com/kevinch3/NicotinD/issues/222) [#961](https://github.com/kevinch3/NicotinD/issues/961) [#968](https://github.com/kevinch3/NicotinD/issues/968) [#955](https://github.com/kevinch3/NicotinD/issues/955)
## [0.5.85](https://github.com/kevinch3/NicotinD/compare/v0.5.84...v0.5.85) (2026-09-07)

### Bug Fixes

* **genre:** canonicalize at every door, bound what matching sees ([#973](https://github.com/kevinch3/NicotinD/issues/973)) ([1b718e8](https://github.com/kevinch3/NicotinD/commit/1b718e80d5bec5e10c12855a289175f253ba54f9)), closes [#941](https://github.com/kevinch3/NicotinD/issues/941) [#942](https://github.com/kevinch3/NicotinD/issues/942) [#949](https://github.com/kevinch3/NicotinD/issues/949) [#950](https://github.com/kevinch3/NicotinD/issues/950) [#960](https://github.com/kevinch3/NicotinD/issues/960), references [#941](https://github.com/kevinch3/NicotinD/issues/941) [#194](https://github.com/kevinch3/NicotinD/issues/194) [#942](https://github.com/kevinch3/NicotinD/issues/942) [#949](https://github.com/kevinch3/NicotinD/issues/949) [#960](https://github.com/kevinch3/NicotinD/issues/960) [#950](https://github.com/kevinch3/NicotinD/issues/950)
## [0.5.84](https://github.com/kevinch3/NicotinD/compare/v0.5.83...v0.5.84) (2026-09-07)

### Bug Fixes

* **artwork:** stop losing covers, count them honestly, sweep stale rows ([#971](https://github.com/kevinch3/NicotinD/issues/971)) ([be2a101](https://github.com/kevinch3/NicotinD/commit/be2a101cd8086053c33502fe2456a6be5f2c2984)), closes [#952](https://github.com/kevinch3/NicotinD/issues/952) [#953](https://github.com/kevinch3/NicotinD/issues/953) [#965](https://github.com/kevinch3/NicotinD/issues/965), references [#952](https://github.com/kevinch3/NicotinD/issues/952) [#953](https://github.com/kevinch3/NicotinD/issues/953) [#965](https://github.com/kevinch3/NicotinD/issues/965)
## [0.5.83](https://github.com/kevinch3/NicotinD/compare/v0.5.82...v0.5.83) (2026-09-07)

### Bug Fixes

* **audit:** make each rule answer the question its name asks ([#970](https://github.com/kevinch3/NicotinD/issues/970)) ([4ba2b42](https://github.com/kevinch3/NicotinD/commit/4ba2b42fd9a95c44c7a436c1adac70db59a71501)), closes [#947](https://github.com/kevinch3/NicotinD/issues/947) [#954](https://github.com/kevinch3/NicotinD/issues/954) [#957](https://github.com/kevinch3/NicotinD/issues/957) [#959](https://github.com/kevinch3/NicotinD/issues/959) [#962](https://github.com/kevinch3/NicotinD/issues/962) [#963](https://github.com/kevinch3/NicotinD/issues/963) [#966](https://github.com/kevinch3/NicotinD/issues/966) [#967](https://github.com/kevinch3/NicotinD/issues/967) [#969](https://github.com/kevinch3/NicotinD/issues/969), references [#947](https://github.com/kevinch3/NicotinD/issues/947) [#954](https://github.com/kevinch3/NicotinD/issues/954) [#947](https://github.com/kevinch3/NicotinD/issues/947) [#954](https://github.com/kevinch3/NicotinD/issues/954) [#947](https://github.com/kevinch3/NicotinD/issues/947) [#957](https://github.com/kevinch3/NicotinD/issues/957) [#966](https://github.com/kevinch3/NicotinD/issues/966) [#959](https://github.com/kevinch3/NicotinD/issues/959) [#963](https://github.com/kevinch3/NicotinD/issues/963) [#705](https://github.com/kevinch3/NicotinD/issues/705) [#962](https://github.com/kevinch3/NicotinD/issues/962) [#967](https://github.com/kevinch3/NicotinD/issues/967) [#969](https://github.com/kevinch3/NicotinD/issues/969)
## [0.5.82](https://github.com/kevinch3/NicotinD/compare/v0.5.81...v0.5.82) (2026-09-06)

### Features

* clear the mechanical backlog — nine fixes and two operator surfaces ([#948](https://github.com/kevinch3/NicotinD/issues/948)) ([6749b2b](https://github.com/kevinch3/NicotinD/commit/6749b2b7cc48550be4ad7c960c2a3609888725da)), closes [#914](https://github.com/kevinch3/NicotinD/issues/914) [#856](https://github.com/kevinch3/NicotinD/issues/856) [#858](https://github.com/kevinch3/NicotinD/issues/858) [#872](https://github.com/kevinch3/NicotinD/issues/872) [#822](https://github.com/kevinch3/NicotinD/issues/822) [#669](https://github.com/kevinch3/NicotinD/issues/669) [#670](https://github.com/kevinch3/NicotinD/issues/670) [#724](https://github.com/kevinch3/NicotinD/issues/724), references [#943](https://github.com/kevinch3/NicotinD/issues/943) [#944](https://github.com/kevinch3/NicotinD/issues/944) [#914](https://github.com/kevinch3/NicotinD/issues/914) [#856](https://github.com/kevinch3/NicotinD/issues/856) [#858](https://github.com/kevinch3/NicotinD/issues/858) [#747](https://github.com/kevinch3/NicotinD/issues/747) [#872](https://github.com/kevinch3/NicotinD/issues/872) [#822](https://github.com/kevinch3/NicotinD/issues/822) [#669](https://github.com/kevinch3/NicotinD/issues/669) [#860](https://github.com/kevinch3/NicotinD/issues/860) [#670](https://github.com/kevinch3/NicotinD/issues/670) [#724](https://github.com/kevinch3/NicotinD/issues/724) [#722](https://github.com/kevinch3/NicotinD/issues/722) [#747](https://github.com/kevinch3/NicotinD/issues/747) [#860](https://github.com/kevinch3/NicotinD/issues/860) [#864](https://github.com/kevinch3/NicotinD/issues/864)
## [0.5.81](https://github.com/kevinch3/NicotinD/compare/v0.5.80...v0.5.81) (2026-09-05)

### Features

* **radio:** score timbre, groove and spectral balance as formula v8 ([#937](https://github.com/kevinch3/NicotinD/issues/937)) ([a177d38](https://github.com/kevinch3/NicotinD/commit/a177d38235c3ee5e608e5b5111ba696c5ffa45c0)), closes [#642](https://github.com/kevinch3/NicotinD/issues/642), references [#640](https://github.com/kevinch3/NicotinD/issues/640) [#641](https://github.com/kevinch3/NicotinD/issues/641)
* **web:** show which tracks landed and which failed, not just how many ([#938](https://github.com/kevinch3/NicotinD/issues/938)) ([f61fb30](https://github.com/kevinch3/NicotinD/commit/f61fb3081adf1cd5b9b2a61f4c29fb72a69495d8)), closes [#746](https://github.com/kevinch3/NicotinD/issues/746), references [#745](https://github.com/kevinch3/NicotinD/issues/745) [#752](https://github.com/kevinch3/NicotinD/issues/752)
## [0.5.80](https://github.com/kevinch3/NicotinD/compare/v0.5.79...v0.5.80) (2026-09-04)

### Features

* **web:** draw the mosaic's lanes at random and drop the current-track tile ([#935](https://github.com/kevinch3/NicotinD/issues/935)) ([22c6063](https://github.com/kevinch3/NicotinD/commit/22c6063e3722d6f33c0d5da6afbd86c8e00499d8))
## [0.5.79](https://github.com/kevinch3/NicotinD/compare/v0.5.78...v0.5.79) (2026-09-04)

### Bug Fixes

* **web:** 404 a missing asset instead of answering it with the HTML shell ([#926](https://github.com/kevinch3/NicotinD/issues/926)) ([cb6c20b](https://github.com/kevinch3/NicotinD/commit/cb6c20b77bf90b6c71c797ca93748c822c37c620)), closes [#925](https://github.com/kevinch3/NicotinD/issues/925), references [#894](https://github.com/kevinch3/NicotinD/issues/894) [#878](https://github.com/kevinch3/NicotinD/issues/878) [#908](https://github.com/kevinch3/NicotinD/issues/908)
## [0.5.78](https://github.com/kevinch3/NicotinD/compare/v0.5.77...v0.5.78) (2026-09-04)

### Bug Fixes

* **import:** enforce the chunk bound on the path production actually takes ([#922](https://github.com/kevinch3/NicotinD/issues/922)) ([3dd5a55](https://github.com/kevinch3/NicotinD/commit/3dd5a55f434a650b94b564b993cfad373a83e3dd)), closes [#921](https://github.com/kevinch3/NicotinD/issues/921), references [#894](https://github.com/kevinch3/NicotinD/issues/894) [#878](https://github.com/kevinch3/NicotinD/issues/878)
## [0.5.77](https://github.com/kevinch3/NicotinD/compare/v0.5.76...v0.5.77) (2026-09-04)

### Bug Fixes

* **api:** a database failure is not an expired session ([#931](https://github.com/kevinch3/NicotinD/issues/931)) ([65e92b8](https://github.com/kevinch3/NicotinD/commit/65e92b8326d31c6cab23c47f8d4c6612d5bc0969)), closes [#927](https://github.com/kevinch3/NicotinD/issues/927)
## [0.5.76](https://github.com/kevinch3/NicotinD/compare/v0.5.75...v0.5.76) (2026-09-03)

### Bug Fixes

* **library:** give a track positional identity, so a repeated title across discs is not dropped ([#924](https://github.com/kevinch3/NicotinD/issues/924)) ([76b03f8](https://github.com/kevinch3/NicotinD/commit/76b03f81759f8a2f0ee79573a331616664c73993)), references [#747](https://github.com/kevinch3/NicotinD/issues/747)
## [0.5.75](https://github.com/kevinch3/NicotinD/compare/v0.5.74...v0.5.75) (2026-09-03)

### Bug Fixes

* **library:** read the compilation flag back, so organizing stops remuxing every compilation ([#918](https://github.com/kevinch3/NicotinD/issues/918)) ([23695f8](https://github.com/kevinch3/NicotinD/commit/23695f860ba7624722444ae370aec64f8f47a3f0)), closes [#916](https://github.com/kevinch3/NicotinD/issues/916), references [#917](https://github.com/kevinch3/NicotinD/issues/917)
## [0.5.74](https://github.com/kevinch3/NicotinD/compare/v0.5.73...v0.5.74) (2026-09-03)

### Bug Fixes

* **web:** one verb for adding, one honest noun for the feed ([#915](https://github.com/kevinch3/NicotinD/issues/915)) ([d9f0456](https://github.com/kevinch3/NicotinD/commit/d9f04560c2fdfcbd446b99db6aa8a9adfd5c5434)), closes [#664](https://github.com/kevinch3/NicotinD/issues/664) [668/#671](https://github.com/kevinch3/NicotinD/issues/671), references [#907](https://github.com/kevinch3/NicotinD/issues/907) [#664](https://github.com/kevinch3/NicotinD/issues/664)
## [0.5.73](https://github.com/kevinch3/NicotinD/compare/v0.5.72...v0.5.73) (2026-09-03)

### Features

* **web:** drag a folder or zip onto Add to import it ([#912](https://github.com/kevinch3/NicotinD/issues/912)) ([98b33fd](https://github.com/kevinch3/NicotinD/commit/98b33fdde12fd5e3530e23513251212c7ff26881)), references [#907](https://github.com/kevinch3/NicotinD/issues/907) [#893](https://github.com/kevinch3/NicotinD/issues/893)
## [0.5.72](https://github.com/kevinch3/NicotinD/compare/v0.5.71...v0.5.72) (2026-09-03)

### Features

* **import:** accept music uploaded from the browser, chunked and resumable ([#907](https://github.com/kevinch3/NicotinD/issues/907)) ([fe26e44](https://github.com/kevinch3/NicotinD/commit/fe26e445482b7b294e663198dcf2bd9c5b92ce0d)), references [#893](https://github.com/kevinch3/NicotinD/issues/893)
## [0.5.71](https://github.com/kevinch3/NicotinD/compare/v0.5.70...v0.5.71) (2026-09-02)

### Features

* **karaoke:** on-demand ML vocal separation behind an admin opt-in ([#899](https://github.com/kevinch3/NicotinD/issues/899)) ([7c1c237](https://github.com/kevinch3/NicotinD/commit/7c1c237c174eddcc96b4cc254235f2c50891c14c)), references [#603](https://github.com/kevinch3/NicotinD/issues/603) [#880](https://github.com/kevinch3/NicotinD/issues/880) [#603](https://github.com/kevinch3/NicotinD/issues/603) [#603](https://github.com/kevinch3/NicotinD/issues/603) [#896](https://github.com/kevinch3/NicotinD/issues/896) [#889](https://github.com/kevinch3/NicotinD/issues/889) [#891](https://github.com/kevinch3/NicotinD/issues/891) [#889](https://github.com/kevinch3/NicotinD/issues/889)
## [0.5.70](https://github.com/kevinch3/NicotinD/compare/v0.5.69...v0.5.70) (2026-09-02)

### Bug Fixes

* **processing:** decide landing on live policy, not the batch's opening snapshot ([#902](https://github.com/kevinch3/NicotinD/issues/902)) ([7d2e637](https://github.com/kevinch3/NicotinD/commit/7d2e637ef5eb18219abbf47ea6ac0df0af35f3cb)), closes [#901](https://github.com/kevinch3/NicotinD/issues/901), references [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.69](https://github.com/kevinch3/NicotinD/compare/v0.5.68...v0.5.69) (2026-09-02)

### Bug Fixes

* **downloads:** gate the card's Review/Discard line on the inbox being reachable ([#900](https://github.com/kevinch3/NicotinD/issues/900)) ([be2e9b9](https://github.com/kevinch3/NicotinD/commit/be2e9b9d4863abf597ebdd86842fda6624f45b99)), closes [#894](https://github.com/kevinch3/NicotinD/issues/894), references [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.68](https://github.com/kevinch3/NicotinD/compare/v0.5.67...v0.5.68) (2026-09-02)

### Features

* **separator:** vocal-separation sidecar image (BS-RoFormer), GPU compose overlay, CI/deploy ([58482dd](https://github.com/kevinch3/NicotinD/commit/58482dd282e7af605fe018f5850158a2fe8b8f96)), references [#603](https://github.com/kevinch3/NicotinD/issues/603) [#880](https://github.com/kevinch3/NicotinD/issues/880) [#603](https://github.com/kevinch3/NicotinD/issues/603)
## [0.5.67](https://github.com/kevinch3/NicotinD/compare/v0.5.66...v0.5.67) (2026-09-02)

### Bug Fixes

* **player:** keep the karaoke vocal mute on when playback moves to the next track ([#891](https://github.com/kevinch3/NicotinD/issues/891)) ([bef8941](https://github.com/kevinch3/NicotinD/commit/bef894158f73ad1861cb5822fab412fe2ca0c689)), references [#602](https://github.com/kevinch3/NicotinD/issues/602) [#603](https://github.com/kevinch3/NicotinD/issues/603) [#889](https://github.com/kevinch3/NicotinD/issues/889)
## [0.5.66](https://github.com/kevinch3/NicotinD/compare/v0.5.65...v0.5.66) (2026-09-02)

### Bug Fixes

* **streaming:** make the karaoke vocal mute mono-safe and clip-free ([#890](https://github.com/kevinch3/NicotinD/issues/890)) ([42fe1b7](https://github.com/kevinch3/NicotinD/commit/42fe1b70db93ad80cb1491167417eca9c322e379)), references [#602](https://github.com/kevinch3/NicotinD/issues/602) [#603](https://github.com/kevinch3/NicotinD/issues/603)
## [0.5.65](https://github.com/kevinch3/NicotinD/compare/v0.5.64...v0.5.65) (2026-09-02)

### Bug Fixes

* **remote-playback:** a tab is a device, so one cast plays once ([#882](https://github.com/kevinch3/NicotinD/issues/882)) ([#892](https://github.com/kevinch3/NicotinD/issues/892)) ([4da2674](https://github.com/kevinch3/NicotinD/commit/4da2674f4c28d6cf5a2cb799ce761db2f1e707b0))
## [0.5.64](https://github.com/kevinch3/NicotinD/compare/v0.5.63...v0.5.64) (2026-09-02)

### Bug Fixes

* **library:** missplit_album needs track-number corroboration ([#875](https://github.com/kevinch3/NicotinD/issues/875), [#881](https://github.com/kevinch3/NicotinD/issues/881)) ([#886](https://github.com/kevinch3/NicotinD/issues/886)) ([c68f268](https://github.com/kevinch3/NicotinD/commit/c68f268b2a07bc5d443542a2285971d5606a65ba))
* **library:** repoint an orphaned album/genre override on id remint ([#888](https://github.com/kevinch3/NicotinD/issues/888)) ([3c7af83](https://github.com/kevinch3/NicotinD/commit/3c7af83f5822eaf26028cd4249660a8142690288)), references [#874](https://github.com/kevinch3/NicotinD/issues/874) [#856](https://github.com/kevinch3/NicotinD/issues/856) [#874](https://github.com/kevinch3/NicotinD/issues/874) [#856](https://github.com/kevinch3/NicotinD/issues/856)
* **mcp:** verify albumArtist on write-back, and surface a failed tag mirror to the curator ([#887](https://github.com/kevinch3/NicotinD/issues/887)) ([f2fd49f](https://github.com/kevinch3/NicotinD/commit/f2fd49f6ce25f553deb7aba5f7f5c52095501ad0)), closes [#865](https://github.com/kevinch3/NicotinD/issues/865) [#885](https://github.com/kevinch3/NicotinD/issues/885), references [#865](https://github.com/kevinch3/NicotinD/issues/865) [#885](https://github.com/kevinch3/NicotinD/issues/885) [#856](https://github.com/kevinch3/NicotinD/issues/856) [#856](https://github.com/kevinch3/NicotinD/issues/856) [#856](https://github.com/kevinch3/NicotinD/issues/856)
## [0.5.63](https://github.com/kevinch3/NicotinD/compare/v0.5.62...v0.5.63) (2026-09-02)

### Bug Fixes

* **e2e:** widen the offline mosaic navigation timeout for local CPU contention ([#883](https://github.com/kevinch3/NicotinD/issues/883)) ([d35fc62](https://github.com/kevinch3/NicotinD/commit/d35fc62d4fff9b6c9c82ce78abdf2a54308e61b4)), references [#878](https://github.com/kevinch3/NicotinD/issues/878)
* **remote-playback:** attribute every frame to its connection; one audible device per session ([#877](https://github.com/kevinch3/NicotinD/issues/877)) ([#884](https://github.com/kevinch3/NicotinD/issues/884)) ([727c549](https://github.com/kevinch3/NicotinD/commit/727c549ed9f4f748c245be36ab80ef7df5d668f8)), references [#882](https://github.com/kevinch3/NicotinD/issues/882)
## [0.5.62](https://github.com/kevinch3/NicotinD/compare/v0.5.61...v0.5.62) (2026-09-02)

### Features

* **web:** the mosaic becomes your downloads when the network drops ([#873](https://github.com/kevinch3/NicotinD/issues/873)) ([ec88466](https://github.com/kevinch3/NicotinD/commit/ec884669c7ceb02d1d79280a64272205c6299ed3)), references [#872](https://github.com/kevinch3/NicotinD/issues/872) [837/#854](https://github.com/kevinch3/NicotinD/issues/854)

### Bug Fixes

* **analysis:** let a curator pick the metrical level a BPM is measured at ([#879](https://github.com/kevinch3/NicotinD/issues/879)) ([ac4317d](https://github.com/kevinch3/NicotinD/commit/ac4317d6f8b9c059de81ae2c5bc45cc591fd9e41)), closes [#876](https://github.com/kevinch3/NicotinD/issues/876)
## [0.5.61](https://github.com/kevinch3/NicotinD/compare/v0.5.60...v0.5.61) (2026-09-01)

### Bug Fixes

* **web:** the mosaic plane no longer repeats as visible patches ([#871](https://github.com/kevinch3/NicotinD/issues/871)) ([db8d371](https://github.com/kevinch3/NicotinD/commit/db8d3714a87498d941e34db714fc9ce3cfde1dfb))
## [0.5.60](https://github.com/kevinch3/NicotinD/compare/v0.5.59...v0.5.60) (2026-09-01)

### Features

* **web:** the mosaic keeps discovering, holds for info, and actually stops ([#870](https://github.com/kevinch3/NicotinD/issues/870)) ([777c9c5](https://github.com/kevinch3/NicotinD/commit/777c9c53aa733cc837a9289ffad31a96de27a602))
## [0.5.59](https://github.com/kevinch3/NicotinD/compare/v0.5.58...v0.5.59) (2026-09-01)

### Features

* **web:** one pannable mosaic home where every tile starts a radio ([#869](https://github.com/kevinch3/NicotinD/issues/869)) ([9a2d802](https://github.com/kevinch3/NicotinD/commit/9a2d8026889fc2e6fad49d3ff52ba5a86fe475e0))
## [0.5.58](https://github.com/kevinch3/NicotinD/compare/v0.5.57...v0.5.58) (2026-09-01)

### Features

* **library:** detect an artist shredded into per-track credit rows ([#868](https://github.com/kevinch3/NicotinD/issues/868)) ([fa39a4c](https://github.com/kevinch3/NicotinD/commit/fa39a4cf30bc84529ce75d3708bb567a79502ad4)), references [#864](https://github.com/kevinch3/NicotinD/issues/864) [#865](https://github.com/kevinch3/NicotinD/issues/865) [#866](https://github.com/kevinch3/NicotinD/issues/866)
## [0.5.57](https://github.com/kevinch3/NicotinD/compare/v0.5.56...v0.5.57) (2026-09-01)

### Bug Fixes

* **e2e:** close 3 flakes in the order-dependent family ([#829](https://github.com/kevinch3/NicotinD/issues/829), [#837](https://github.com/kevinch3/NicotinD/issues/837), [#854](https://github.com/kevinch3/NicotinD/issues/854)) ([#867](https://github.com/kevinch3/NicotinD/issues/867)) ([ab3dbf6](https://github.com/kevinch3/NicotinD/commit/ab3dbf60746f100a2973e840bd903a25531802c9)), references [#820](https://github.com/kevinch3/NicotinD/issues/820) [#863](https://github.com/kevinch3/NicotinD/issues/863) [#863](https://github.com/kevinch3/NicotinD/issues/863)
## [0.5.56](https://github.com/kevinch3/NicotinD/compare/v0.5.55...v0.5.56) (2026-09-01)

### Bug Fixes

* **radio:** recalibrate to formula v7 on the first stars5 polls ([#862](https://github.com/kevinch3/NicotinD/issues/862)) ([61cab2a](https://github.com/kevinch3/NicotinD/commit/61cab2ae87bfb748041115414acaf2113365ebd3))
## [0.5.55](https://github.com/kevinch3/NicotinD/compare/v0.5.54...v0.5.55) (2026-09-01)

### Bug Fixes

* **radio:** a station's target is the whole station, not the 300 rows sampled ([#859](https://github.com/kevinch3/NicotinD/issues/859)) ([81a827a](https://github.com/kevinch3/NicotinD/commit/81a827acb3b752d90a6f2e3d24b68d9f75a5cc58)), references [#1](https://github.com/kevinch3/NicotinD/issues/1) [#2](https://github.com/kevinch3/NicotinD/issues/2) [#598](https://github.com/kevinch3/NicotinD/issues/598) [#597](https://github.com/kevinch3/NicotinD/issues/597) [#600](https://github.com/kevinch3/NicotinD/issues/600) [#598](https://github.com/kevinch3/NicotinD/issues/598)
## [0.5.54](https://github.com/kevinch3/NicotinD/compare/v0.5.53...v0.5.54) (2026-08-31)

### Bug Fixes

* **enrichment:** one malformed MBID no longer poisons every popularity batch ([#855](https://github.com/kevinch3/NicotinD/issues/855)) ([a5953aa](https://github.com/kevinch3/NicotinD/commit/a5953aa80b29bcc2897274d4820610e3d328cf61))
## [0.5.53](https://github.com/kevinch3/NicotinD/compare/v0.5.52...v0.5.53) (2026-08-31)

### Bug Fixes

* **player:** reload a stream that dies instead of leaving playback stopped ([#850](https://github.com/kevinch3/NicotinD/issues/850)) ([960ccb0](https://github.com/kevinch3/NicotinD/commit/960ccb083de5f315d0d7b54f53af72ac5b19c99b))
## [0.5.52](https://github.com/kevinch3/NicotinD/compare/v0.5.51...v0.5.52) (2026-08-31)

### Bug Fixes

* **audit:** corroborate watermark_album so a domain-shaped real title is not junk ([9d21ee5](https://github.com/kevinch3/NicotinD/commit/9d21ee5ebd430347e9111291a161ec53e55054cd)), references [#705](https://github.com/kevinch3/NicotinD/issues/705)
* **scanner:** honour the per-track ARTIST tag, pinning ownership to the album ([782c5e3](https://github.com/kevinch3/NicotinD/commit/782c5e30bec32cfe13adaf323820a4a7e7e70f2c)), references [#760](https://github.com/kevinch3/NicotinD/issues/760) [#817](https://github.com/kevinch3/NicotinD/issues/817)
* **web:** give app-password-field a block-display host ([41e2954](https://github.com/kevinch3/NicotinD/commit/41e2954d3bd445a9ed548fc398bc45a8b50b100d)), closes [#832](https://github.com/kevinch3/NicotinD/issues/832)
* **web:** use the real app icon for the login brand mark ([1b5e491](https://github.com/kevinch3/NicotinD/commit/1b5e4910a19bd7f36dd90f6a8cfdd355c40e9a31))
## [0.5.51](https://github.com/kevinch3/NicotinD/compare/v0.5.50...v0.5.51) (2026-08-31)

### Bug Fixes

* **library:** one canonical audio-extension set; make the share filter actually match ([#846](https://github.com/kevinch3/NicotinD/issues/846)) ([ca91e23](https://github.com/kevinch3/NicotinD/commit/ca91e23df2cb96db21b6d8ed57b4d2105548c593)), closes [#845](https://github.com/kevinch3/NicotinD/issues/845) [#843](https://github.com/kevinch3/NicotinD/issues/843), references [#7](https://github.com/kevinch3/NicotinD/issues/7)
## [0.5.50](https://github.com/kevinch3/NicotinD/compare/v0.5.49...v0.5.50) (2026-08-31)

### Bug Fixes

* **transcode:** hide the encode temp file, and stop sharing staging to peers ([#844](https://github.com/kevinch3/NicotinD/issues/844)) ([d389774](https://github.com/kevinch3/NicotinD/commit/d3897745a1d86000b94e81a845b7035c1b811634)), closes [#841](https://github.com/kevinch3/NicotinD/issues/841) [#843](https://github.com/kevinch3/NicotinD/issues/843)
## [0.5.49](https://github.com/kevinch3/NicotinD/compare/v0.5.48...v0.5.49) (2026-08-31)

### Bug Fixes

* **scripts:** reorganize-library previews before it writes ([#840](https://github.com/kevinch3/NicotinD/issues/840)) ([#842](https://github.com/kevinch3/NicotinD/issues/842)) ([286b22e](https://github.com/kevinch3/NicotinD/commit/286b22ebe5479274816002aa651dd85d2d24c63a)), references [#838](https://github.com/kevinch3/NicotinD/issues/838)
## [0.5.48](https://github.com/kevinch3/NicotinD/compare/v0.5.47...v0.5.48) (2026-08-30)

### Bug Fixes

* **compose:** point slskd staging at the reserved .downloads path ([#827](https://github.com/kevinch3/NicotinD/issues/827)) ([#839](https://github.com/kevinch3/NicotinD/issues/839)) ([52b717b](https://github.com/kevinch3/NicotinD/commit/52b717b0a7619f1f1787da43dc10cd2f9fd6ee14))
## [0.5.47](https://github.com/kevinch3/NicotinD/compare/v0.5.46...v0.5.47) (2026-08-30)

### Features

* **library:** reserved-path convention — staging lives inside musicDir, invisibly ([#838](https://github.com/kevinch3/NicotinD/issues/838)) ([7f3f63c](https://github.com/kevinch3/NicotinD/commit/7f3f63cd3373d8d5d6695f0183fae609a7d11af9)), references [#827](https://github.com/kevinch3/NicotinD/issues/827) [#827](https://github.com/kevinch3/NicotinD/issues/827) [#827](https://github.com/kevinch3/NicotinD/issues/827) [#827](https://github.com/kevinch3/NicotinD/issues/827) [#827](https://github.com/kevinch3/NicotinD/issues/827) [#827](https://github.com/kevinch3/NicotinD/issues/827) [#824](https://github.com/kevinch3/NicotinD/issues/824)
## [0.5.46](https://github.com/kevinch3/NicotinD/compare/v0.5.45...v0.5.46) (2026-08-30)

### Features

* **auth:** admin toggle for public signup, default closed ([#833](https://github.com/kevinch3/NicotinD/issues/833)) ([19532af](https://github.com/kevinch3/NicotinD/commit/19532af5ed7f31cb3c29def8530ac805a2dd634e)), references [#824](https://github.com/kevinch3/NicotinD/issues/824) [#824](https://github.com/kevinch3/NicotinD/issues/824)
## [0.5.45](https://github.com/kevinch3/NicotinD/compare/v0.5.44...v0.5.45) (2026-08-30)

### Bug Fixes

* **downloads:** resolve transcodeLossless once instead of four disagreeing defaults ([#828](https://github.com/kevinch3/NicotinD/issues/828)) ([e0c51ab](https://github.com/kevinch3/NicotinD/commit/e0c51abb85683f3c5ebd85015a93d0199d861802))
## [0.5.44](https://github.com/kevinch3/NicotinD/compare/v0.5.43...v0.5.44) (2026-08-30)

### Bug Fixes

* **auth:** give the registration kill-switch an env lever ([#824](https://github.com/kevinch3/NicotinD/issues/824)) ([#825](https://github.com/kevinch3/NicotinD/issues/825)) ([fdcc29b](https://github.com/kevinch3/NicotinD/commit/fdcc29b62deb2ab04dfea41c769a4004b9289421)), references [#235](https://github.com/kevinch3/NicotinD/issues/235) [#454](https://github.com/kevinch3/NicotinD/issues/454)
## [0.5.43](https://github.com/kevinch3/NicotinD/compare/v0.5.42...v0.5.43) (2026-08-30)

### Features

* **web:** taste breakers shelf + colored vibe tiles on the home page ([#821](https://github.com/kevinch3/NicotinD/issues/821)) ([2a34222](https://github.com/kevinch3/NicotinD/commit/2a342224b55a4b08e716d87ad722b0cb220e4780))
## [0.5.42](https://github.com/kevinch3/NicotinD/compare/v0.5.41...v0.5.42) (2026-08-30)

### Bug Fixes

* **player:** hold a seek past the loaded region, collapse skip bursts ([#816](https://github.com/kevinch3/NicotinD/issues/816)) ([4e8720b](https://github.com/kevinch3/NicotinD/commit/4e8720bea5fa2ff2461e1db9174f70947f65a4d3))
## [0.5.41](https://github.com/kevinch3/NicotinD/compare/v0.5.40...v0.5.41) (2026-08-29)

### Bug Fixes

* **addons:** decouple file ingest from the poller tick ([#809](https://github.com/kevinch3/NicotinD/issues/809)) ([#815](https://github.com/kevinch3/NicotinD/issues/815)) ([5a61d2c](https://github.com/kevinch3/NicotinD/commit/5a61d2c0717e72e9b8fd14bead77796b195ec42e))
## [0.5.40](https://github.com/kevinch3/NicotinD/compare/v0.5.39...v0.5.40) (2026-08-29)

### Bug Fixes

* **review:** approve-all / discard-all are one bulk request with a live queue ([#808](https://github.com/kevinch3/NicotinD/issues/808)) ([#814](https://github.com/kevinch3/NicotinD/issues/814)) ([65b9b55](https://github.com/kevinch3/NicotinD/commit/65b9b5512bd77b2754c1b51c87f960f08f365351)), references [#708](https://github.com/kevinch3/NicotinD/issues/708)
## [0.5.39](https://github.com/kevinch3/NicotinD/compare/v0.5.38...v0.5.39) (2026-08-29)

### Bug Fixes

* **downloads:** a cancelled partial's tracks are discardable by the canceller ([#810](https://github.com/kevinch3/NicotinD/issues/810)) ([#813](https://github.com/kevinch3/NicotinD/issues/813)) ([9753696](https://github.com/kevinch3/NicotinD/commit/975369683127901c7cd0ce82cc9e2a0fd1845665))
## [0.5.38](https://github.com/kevinch3/NicotinD/compare/v0.5.37...v0.5.38) (2026-08-29)

### Bug Fixes

* **downloads:** byte progress on addon cards + reactive, idempotent cancel ([#805](https://github.com/kevinch3/NicotinD/issues/805), [#806](https://github.com/kevinch3/NicotinD/issues/806)) ([#812](https://github.com/kevinch3/NicotinD/issues/812)) ([b211b66](https://github.com/kevinch3/NicotinD/commit/b211b669d562777a8c2cb1ee4c64ae25a3b80324))
## [0.5.37](https://github.com/kevinch3/NicotinD/compare/v0.5.35...v0.5.37) (2026-08-29)

### Features

* **polls:** seek bar on the playing preview ([#804](https://github.com/kevinch3/NicotinD/issues/804)) ([2092fd5](https://github.com/kevinch3/NicotinD/commit/2092fd5487c2690dd312488e21bde0593779fa1a)), references [#803](https://github.com/kevinch3/NicotinD/issues/803)

### Bug Fixes

* **processing:** disabled tick still clears quarantine so 'Processing' cannot strand ([#807](https://github.com/kevinch3/NicotinD/issues/807)) ([#811](https://github.com/kevinch3/NicotinD/issues/811)) ([c719d89](https://github.com/kevinch3/NicotinD/commit/c719d89ee1917cd595f8a75effc2877bdebf6fd3))
## [0.5.36](https://github.com/kevinch3/NicotinD/compare/v0.5.35...v0.5.36) (2026-08-29)

### Features

* **polls:** seek bar on the playing preview ([#804](https://github.com/kevinch3/NicotinD/issues/804)) ([2092fd5](https://github.com/kevinch3/NicotinD/commit/2092fd5487c2690dd312488e21bde0593779fa1a)), references [#803](https://github.com/kevinch3/NicotinD/issues/803)
## [0.5.35](https://github.com/kevinch3/NicotinD/compare/v0.5.34...v0.5.35) (2026-08-29)

### Features

* **polls:** 1–5 star ratings with graded export and eval ([#802](https://github.com/kevinch3/NicotinD/issues/802)) ([4aaac60](https://github.com/kevinch3/NicotinD/commit/4aaac605887c904f8857eccd4707bccb353ae5b7)), references [#800](https://github.com/kevinch3/NicotinD/issues/800)
## [0.5.34](https://github.com/kevinch3/NicotinD/compare/v0.5.33...v0.5.34) (2026-08-29)

### Features

* **polls:** optional ratings with skip, and the premise restated on every step ([#798](https://github.com/kevinch3/NicotinD/issues/798), [#799](https://github.com/kevinch3/NicotinD/issues/799)) ([#801](https://github.com/kevinch3/NicotinD/issues/801)) ([730b810](https://github.com/kevinch3/NicotinD/commit/730b8105a21d89279cac983d3c61c90dcab3f349))
## [0.5.33](https://github.com/kevinch3/NicotinD/compare/v0.5.32...v0.5.33) (2026-08-29)

### Bug Fixes

* **mcp:** make a genre curation durable, and refuse an entity before it lands ([#762](https://github.com/kevinch3/NicotinD/issues/762), [#771](https://github.com/kevinch3/NicotinD/issues/771), [#787](https://github.com/kevinch3/NicotinD/issues/787)) ([#796](https://github.com/kevinch3/NicotinD/issues/796)) ([b93f147](https://github.com/kevinch3/NicotinD/commit/b93f1478bf352d9be3945dcbcba853ea9a19227e)), references [#773](https://github.com/kevinch3/NicotinD/issues/773)
## [0.5.32](https://github.com/kevinch3/NicotinD/compare/v0.5.31...v0.5.32) (2026-08-29)

### Bug Fixes

* **library:** run the title cleaner over the existing library, and teach it remaster labels ([#775](https://github.com/kevinch3/NicotinD/issues/775)) ([#794](https://github.com/kevinch3/NicotinD/issues/794)) ([da8187e](https://github.com/kevinch3/NicotinD/commit/da8187edcd12301f4682c99ab2a6c1f7892c4d63)), references [#722](https://github.com/kevinch3/NicotinD/issues/722) [#722](https://github.com/kevinch3/NicotinD/issues/722) [#776](https://github.com/kevinch3/NicotinD/issues/776)
## [0.5.31](https://github.com/kevinch3/NicotinD/compare/v0.5.30...v0.5.31) (2026-08-29)

### Bug Fixes

* **library:** verify a retag landed, and refresh an album after a single-song delete ([#774](https://github.com/kevinch3/NicotinD/issues/774), [#776](https://github.com/kevinch3/NicotinD/issues/776)) ([#793](https://github.com/kevinch3/NicotinD/issues/793)) ([123338e](https://github.com/kevinch3/NicotinD/commit/123338e45c170ffcef379205ae4393ba02201291))
## [0.5.30](https://github.com/kevinch3/NicotinD/compare/v0.5.29...v0.5.30) (2026-08-28)

### Bug Fixes

* **library:** read the genre tag back, and name the right dedupe identity ([#789](https://github.com/kevinch3/NicotinD/issues/789), [#791](https://github.com/kevinch3/NicotinD/issues/791)) ([#792](https://github.com/kevinch3/NicotinD/issues/792)) ([bf093ff](https://github.com/kevinch3/NicotinD/commit/bf093ffbbc49244dfd47e0131144cac57972ab1f)), references [#790](https://github.com/kevinch3/NicotinD/issues/790)
## [0.5.29](https://github.com/kevinch3/NicotinD/compare/v0.5.28...v0.5.29) (2026-08-28)

### Features

* **mcp:** make the curator surface say what it means ([#777](https://github.com/kevinch3/NicotinD/issues/777), [#778](https://github.com/kevinch3/NicotinD/issues/778), [#779](https://github.com/kevinch3/NicotinD/issues/779), [#780](https://github.com/kevinch3/NicotinD/issues/780)) ([#785](https://github.com/kevinch3/NicotinD/issues/785)) I ([c62bc3c](https://github.com/kevinch3/NicotinD/commit/c62bc3c8fe49e04b10e4b2f312687f0e4b48fbc4)), references [#757](https://github.com/kevinch3/NicotinD/issues/757) [#549](https://github.com/kevinch3/NicotinD/issues/549) [#781](https://github.com/kevinch3/NicotinD/issues/781) [#683](https://github.com/kevinch3/NicotinD/issues/683) [#784](https://github.com/kevinch3/NicotinD/issues/784)
## [0.5.28](https://github.com/kevinch3/NicotinD/compare/v0.5.27...v0.5.28) (2026-08-28)

### Bug Fixes

* **plugins:** a blank optional config field no longer defeats its default ([#782](https://github.com/kevinch3/NicotinD/issues/782)) ([01af4d7](https://github.com/kevinch3/NicotinD/commit/01af4d7539cbf24124846719bdfc03c2b9b08870)), closes [#765](https://github.com/kevinch3/NicotinD/issues/765) [14/#16](https://github.com/kevinch3/NicotinD/issues/16) [#781](https://github.com/kevinch3/NicotinD/issues/781), references [#774](https://github.com/kevinch3/NicotinD/issues/774) [#775](https://github.com/kevinch3/NicotinD/issues/775) [#776](https://github.com/kevinch3/NicotinD/issues/776) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#17](https://github.com/kevinch3/NicotinD/issues/17) [#17](https://github.com/kevinch3/NicotinD/issues/17)
## [0.5.27](https://github.com/kevinch3/NicotinD/compare/v0.5.26...v0.5.27) (2026-08-27)

### Bug Fixes

* **library:** give the genre set the mirror's durability contract ([#773](https://github.com/kevinch3/NicotinD/issues/773)) ([c081d8c](https://github.com/kevinch3/NicotinD/commit/c081d8c39eca8414c27039159648af79365dfae0))
## [0.5.26](https://github.com/kevinch3/NicotinD/compare/v0.5.25...v0.5.26) (2026-08-27)

### Bug Fixes

* **library:** make the genre listing match the same set the count does ([#772](https://github.com/kevinch3/NicotinD/issues/772)) ([0ffddb2](https://github.com/kevinch3/NicotinD/commit/0ffddb23aab5c4768d742c5b90d8d4276adf29f9)), closes [#769](https://github.com/kevinch3/NicotinD/issues/769), references [#770](https://github.com/kevinch3/NicotinD/issues/770) [#771](https://github.com/kevinch3/NicotinD/issues/771) [#770](https://github.com/kevinch3/NicotinD/issues/770) [#770](https://github.com/kevinch3/NicotinD/issues/770) [#771](https://github.com/kevinch3/NicotinD/issues/771)
## [0.5.25](https://github.com/kevinch3/NicotinD/compare/v0.5.24...v0.5.25) (2026-08-27)

### Bug Fixes

* **library:** make retags land on opus, and MCP see origin and rare genres ([#765](https://github.com/kevinch3/NicotinD/issues/765)) ([86cd0e7](https://github.com/kevinch3/NicotinD/commit/86cd0e73501dd4ac2352b6ba4f68e298a9b5c8a9)), closes [#758](https://github.com/kevinch3/NicotinD/issues/758) [#759](https://github.com/kevinch3/NicotinD/issues/759) [#760](https://github.com/kevinch3/NicotinD/issues/760) [#761](https://github.com/kevinch3/NicotinD/issues/761), references [#760](https://github.com/kevinch3/NicotinD/issues/760) [#758](https://github.com/kevinch3/NicotinD/issues/758) [#759](https://github.com/kevinch3/NicotinD/issues/759) [#761](https://github.com/kevinch3/NicotinD/issues/761) [#757](https://github.com/kevinch3/NicotinD/issues/757) [#757](https://github.com/kevinch3/NicotinD/issues/757)
## [0.5.24](https://github.com/kevinch3/NicotinD/compare/v0.5.23...v0.5.24) (2026-08-27)

### Bug Fixes

* **acquire:** make the job state vocabulary say what is happening ([#763](https://github.com/kevinch3/NicotinD/issues/763)) ([fbfaa35](https://github.com/kevinch3/NicotinD/commit/fbfaa353e4284575c957e1b4f36669f205e64948)), closes [#667](https://github.com/kevinch3/NicotinD/issues/667) [#710](https://github.com/kevinch3/NicotinD/issues/710) [#711](https://github.com/kevinch3/NicotinD/issues/711) [#714](https://github.com/kevinch3/NicotinD/issues/714) [#749](https://github.com/kevinch3/NicotinD/issues/749), references [#711](https://github.com/kevinch3/NicotinD/issues/711) [#714](https://github.com/kevinch3/NicotinD/issues/714) [#667](https://github.com/kevinch3/NicotinD/issues/667) [#710](https://github.com/kevinch3/NicotinD/issues/710) [#710](https://github.com/kevinch3/NicotinD/issues/710) [#749](https://github.com/kevinch3/NicotinD/issues/749) [#714](https://github.com/kevinch3/NicotinD/issues/714)
## [0.5.23](https://github.com/kevinch3/NicotinD/compare/v0.5.22...v0.5.23) (2026-08-27)

### Bug Fixes

* **web:** stop showing a permanently-empty Advanced card to web admins ([#756](https://github.com/kevinch3/NicotinD/issues/756)) ([c813b56](https://github.com/kevinch3/NicotinD/commit/c813b56f263d9145ba1cd1ca13dec919d060ffe6)), closes [#754](https://github.com/kevinch3/NicotinD/issues/754)
## [0.5.22](https://github.com/kevinch3/NicotinD/compare/v0.5.21...v0.5.22) (2026-08-26)
## [0.5.21](https://github.com/kevinch3/NicotinD/compare/v0.5.20...v0.5.21) (2026-08-26)

### Bug Fixes

* **acquire:** make one album mean one download on the manual lane ([#748](https://github.com/kevinch3/NicotinD/issues/748)) ([#753](https://github.com/kevinch3/NicotinD/issues/753)) ([28524eb](https://github.com/kevinch3/NicotinD/commit/28524eb1198db46174882f788650da943f64109b))
* **acquire:** report the release's tracklist as the denominator ([#752](https://github.com/kevinch3/NicotinD/issues/752)) ([3fefaad](https://github.com/kevinch3/NicotinD/commit/3fefaad8dfde02fe23295fe91b1cda17cecc392b)), references [#745](https://github.com/kevinch3/NicotinD/issues/745)
* **acquire:** stop failing a job for a 404 core caused itself ([#744](https://github.com/kevinch3/NicotinD/issues/744)) ([#750](https://github.com/kevinch3/NicotinD/issues/750)) ([88cf7eb](https://github.com/kevinch3/NicotinD/commit/88cf7eb05e5ba9d10f5a88cb8d4edd3c7ee8cbb1))
## [0.5.20](https://github.com/kevinch3/NicotinD/compare/v0.5.19...v0.5.20) (2026-08-26)
## [0.5.19](https://github.com/kevinch3/NicotinD/compare/v0.5.18...v0.5.19) (2026-08-26)

### Features

* **api:** MCP complete_album — curator-approved only-missing-tracks hunt ([#742](https://github.com/kevinch3/NicotinD/issues/742)) ([6bd385e](https://github.com/kevinch3/NicotinD/commit/6bd385eadf534ee7b30c14f60e6d09fb4d565161)), closes [#732](https://github.com/kevinch3/NicotinD/issues/732) [#733](https://github.com/kevinch3/NicotinD/issues/733) [#735](https://github.com/kevinch3/NicotinD/issues/735), references [#732](https://github.com/kevinch3/NicotinD/issues/732) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#735](https://github.com/kevinch3/NicotinD/issues/735)
## [0.5.18](https://github.com/kevinch3/NicotinD/compare/v0.5.17...v0.5.18) (2026-08-26)

### Features

* **api:** MCP album curation writes + album-route audit trail ([#741](https://github.com/kevinch3/NicotinD/issues/741)) ([373d3f0](https://github.com/kevinch3/NicotinD/commit/373d3f0ab3d8047bd837e65123197dbf3d5a864f)), closes [#732](https://github.com/kevinch3/NicotinD/issues/732) [#733](https://github.com/kevinch3/NicotinD/issues/733), references [#732](https://github.com/kevinch3/NicotinD/issues/732) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#735](https://github.com/kevinch3/NicotinD/issues/735)
## [0.5.17](https://github.com/kevinch3/NicotinD/compare/v0.5.16...v0.5.17) (2026-08-26)

### Features

* **api:** MCP get_library_health + resolve_review_flag ([#751](https://github.com/kevinch3/NicotinD/issues/751)) ([3557e4e](https://github.com/kevinch3/NicotinD/commit/3557e4eee797d1e499648dba22d3b800e348fab5)), closes [#732](https://github.com/kevinch3/NicotinD/issues/732), references [#732](https://github.com/kevinch3/NicotinD/issues/732) [#734](https://github.com/kevinch3/NicotinD/issues/734) [#734](https://github.com/kevinch3/NicotinD/issues/734)
## [0.5.16](https://github.com/kevinch3/NicotinD/compare/v0.5.15...v0.5.16) (2026-08-26)

### Features

* **api:** library health report ([#739](https://github.com/kevinch3/NicotinD/issues/739)) ([f87ed8c](https://github.com/kevinch3/NicotinD/commit/f87ed8c233c59749b0441b390cafbc5dda3ec290)), closes [#732](https://github.com/kevinch3/NicotinD/issues/732), references [#732](https://github.com/kevinch3/NicotinD/issues/732) [#734](https://github.com/kevinch3/NicotinD/issues/734)

### Bug Fixes

* **web:** arm the pull-to-refresh touch blocker before the browser can claim the pan ([#731](https://github.com/kevinch3/NicotinD/issues/731)) ([#738](https://github.com/kevinch3/NicotinD/issues/738)) ([0246ad8](https://github.com/kevinch3/NicotinD/commit/0246ad83e848e71a79eab66178cec1876a4bbfc8))
## [0.5.15](https://github.com/kevinch3/NicotinD/compare/v0.5.14...v0.5.15) (2026-08-26)

### Bug Fixes

* **acquire:** ingest files stranded when the poll cursor moves past their job ([#729](https://github.com/kevinch3/NicotinD/issues/729)) ([9e9ce31](https://github.com/kevinch3/NicotinD/commit/9e9ce3116a30b73c16464c861080db24672be827))
## [0.5.14](https://github.com/kevinch3/NicotinD/compare/v0.5.13...v0.5.14) (2026-08-26)

### Features

* **mcp:** curator tools to look up and fix song metadata (YouTube pollution) ([#728](https://github.com/kevinch3/NicotinD/issues/728)) ([095ad41](https://github.com/kevinch3/NicotinD/commit/095ad4197c38a7e582da4a5a49ae90712a79cab9)), closes [#722](https://github.com/kevinch3/NicotinD/issues/722), references [#722](https://github.com/kevinch3/NicotinD/issues/722) [#722](https://github.com/kevinch3/NicotinD/issues/722) [#722](https://github.com/kevinch3/NicotinD/issues/722) [#722](https://github.com/kevinch3/NicotinD/issues/722) [#722](https://github.com/kevinch3/NicotinD/issues/722)
## [0.5.13](https://github.com/kevinch3/NicotinD/compare/v0.5.12...v0.5.13) (2026-08-26)

### Bug Fixes

* prevent truncated preserved blobs from poisoning playback recovery ([#721](https://github.com/kevinch3/NicotinD/issues/721)) ([ac6e628](https://github.com/kevinch3/NicotinD/commit/ac6e6284b1a406996859eabf19815c5ab89f5b0b))
## [0.5.12](https://github.com/kevinch3/NicotinD/compare/v0.5.11...v0.5.12) (2026-08-25)

### Bug Fixes

* **library:** fold accents instead of deleting them, across every matcher ([#720](https://github.com/kevinch3/NicotinD/issues/720)) ([b00d02d](https://github.com/kevinch3/NicotinD/commit/b00d02d6d55141e433bead47170b6af46062d505)), closes [#706](https://github.com/kevinch3/NicotinD/issues/706) [#707](https://github.com/kevinch3/NicotinD/issues/707) [#662](https://github.com/kevinch3/NicotinD/issues/662) [#719](https://github.com/kevinch3/NicotinD/issues/719), references [#706](https://github.com/kevinch3/NicotinD/issues/706) [#719](https://github.com/kevinch3/NicotinD/issues/719) [#662](https://github.com/kevinch3/NicotinD/issues/662) [#707](https://github.com/kevinch3/NicotinD/issues/707)
## [0.5.11](https://github.com/kevinch3/NicotinD/compare/v0.5.10...v0.5.11) (2026-08-25)

### Bug Fixes

* **web:** pause job polling while the tab is hidden ([#718](https://github.com/kevinch3/NicotinD/issues/718)) ([af98bbc](https://github.com/kevinch3/NicotinD/commit/af98bbc0e3722c5de00a195ad2c67ba0905b22f3)), references [#5](https://github.com/kevinch3/NicotinD/issues/5)
## [0.5.10](https://github.com/kevinch3/NicotinD/compare/v0.5.9...v0.5.10) (2026-08-25)

### Bug Fixes

* **review:** approving a held download lands the album now, not next tick ([#708](https://github.com/kevinch3/NicotinD/issues/708)) ([#709](https://github.com/kevinch3/NicotinD/issues/709)) ([2bfb4c8](https://github.com/kevinch3/NicotinD/commit/2bfb4c8c77f4b5f381b63e958473e88839e58509))
## [0.5.9](https://github.com/kevinch3/NicotinD/compare/v0.5.8...v0.5.9) (2026-08-25)

### Bug Fixes

* **library:** repair-pollution can no longer delete real music ([#705](https://github.com/kevinch3/NicotinD/issues/705)) ([#716](https://github.com/kevinch3/NicotinD/issues/716)) ([f497340](https://github.com/kevinch3/NicotinD/commit/f497340073542f6912bf29869799aaf97aa813c8)), references [#715](https://github.com/kevinch3/NicotinD/issues/715)
## [0.5.8](https://github.com/kevinch3/NicotinD/compare/v0.5.7...v0.5.8) (2026-08-25)

### Bug Fixes

* **e2e:** wait for the library scan, so specs stop racing each other ([#655](https://github.com/kevinch3/NicotinD/issues/655)) ([#713](https://github.com/kevinch3/NicotinD/issues/713)) ([6b0ffbf](https://github.com/kevinch3/NicotinD/commit/6b0ffbf0239eb3ee6fef42056fdf30d63a19e82b)), references [#712](https://github.com/kevinch3/NicotinD/issues/712) [#616](https://github.com/kevinch3/NicotinD/issues/616)
## [0.5.7](https://github.com/kevinch3/NicotinD/compare/v0.5.6...v0.5.7) (2026-08-25)

### Bug Fixes

* **library:** show a partly-landed album, marked, instead of hiding it ([#693](https://github.com/kevinch3/NicotinD/issues/693)) ([#704](https://github.com/kevinch3/NicotinD/issues/704)) ([b85b394](https://github.com/kevinch3/NicotinD/commit/b85b3949e12b4c475f367e549fc056cb5541072e)), references [#687](https://github.com/kevinch3/NicotinD/issues/687) [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.6](https://github.com/kevinch3/NicotinD/compare/v0.5.5...v0.5.6) (2026-08-25)

### Bug Fixes

* **artwork:** give albums a cover automatically, and a way to fix the backlog ([#694](https://github.com/kevinch3/NicotinD/issues/694)) ([#703](https://github.com/kevinch3/NicotinD/issues/703)) ([26f4d55](https://github.com/kevinch3/NicotinD/commit/26f4d556f2c13fe47acfa67bfbe5e3e05f3a4a2f))
* **metadata:** fill missing track numbers from the canonical tracklist ([#694](https://github.com/kevinch3/NicotinD/issues/694)) ([#702](https://github.com/kevinch3/NicotinD/issues/702)) ([f4b2484](https://github.com/kevinch3/NicotinD/commit/f4b248454b0156a4da317c40b8d7d4fd183a540b)), references [#662](https://github.com/kevinch3/NicotinD/issues/662)
## [0.5.5](https://github.com/kevinch3/NicotinD/compare/v0.5.4...v0.5.5) (2026-08-25)

### Bug Fixes

* **genre:** a junk genre is not a resolved genre ([#694](https://github.com/kevinch3/NicotinD/issues/694)) ([#701](https://github.com/kevinch3/NicotinD/issues/701)) ([7479b7a](https://github.com/kevinch3/NicotinD/commit/7479b7a77fb2280b9e0afec35a4476e9bac26a86)), references [#583](https://github.com/kevinch3/NicotinD/issues/583) [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.4](https://github.com/kevinch3/NicotinD/compare/v0.5.3...v0.5.4) (2026-08-25)

### Bug Fixes

* **processing:** make landing-gate eligibility explicit ([#691](https://github.com/kevinch3/NicotinD/issues/691)) ([#700](https://github.com/kevinch3/NicotinD/issues/700)) ([1dadb38](https://github.com/kevinch3/NicotinD/commit/1dadb38c5895adba3dafb5e4703f770a14b27de6)), references [#687](https://github.com/kevinch3/NicotinD/issues/687) [#687](https://github.com/kevinch3/NicotinD/issues/687) [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.3](https://github.com/kevinch3/NicotinD/compare/v0.5.2...v0.5.3) (2026-08-25)

### Bug Fixes

* **processing:** a confident negative settles a landing gate ([#696](https://github.com/kevinch3/NicotinD/issues/696)) ([b4373cb](https://github.com/kevinch3/NicotinD/commit/b4373cb80eff88d4d4cc4c87a434506df6a4e3b2)), closes [#689](https://github.com/kevinch3/NicotinD/issues/689) [#690](https://github.com/kevinch3/NicotinD/issues/690), references [#689](https://github.com/kevinch3/NicotinD/issues/689) [#690](https://github.com/kevinch3/NicotinD/issues/690) [#687](https://github.com/kevinch3/NicotinD/issues/687) [#687](https://github.com/kevinch3/NicotinD/issues/687) [#689](https://github.com/kevinch3/NicotinD/issues/689) [#697](https://github.com/kevinch3/NicotinD/issues/697) [#697](https://github.com/kevinch3/NicotinD/issues/697)
## [0.5.2](https://github.com/kevinch3/NicotinD/compare/v0.5.1...v0.5.2) (2026-08-25)

### Bug Fixes

* **discography:** count only landed songs as owned ([#692](https://github.com/kevinch3/NicotinD/issues/692)) ([#698](https://github.com/kevinch3/NicotinD/issues/698)) ([85e504f](https://github.com/kevinch3/NicotinD/commit/85e504fd74a2ae94154ce13ff1b1383b9c745099)), references [#687](https://github.com/kevinch3/NicotinD/issues/687) [#687](https://github.com/kevinch3/NicotinD/issues/687)
## [0.5.1](https://github.com/kevinch3/NicotinD/compare/v0.5.0...v0.5.1) (2026-08-24)

### Features

* **curation:** a durable "needs a human decision" flag ([#699](https://github.com/kevinch3/NicotinD/issues/699)) ([7371c8c](https://github.com/kevinch3/NicotinD/commit/7371c8c3d49b460fd95c4ac0774dccce890cb241)), closes [#682](https://github.com/kevinch3/NicotinD/issues/682)
## [0.5.0](https://github.com/kevinch3/NicotinD/compare/v0.4.12...v0.5.0) (2026-08-24)

### ⚠ BREAKING CHANGES

* GET /api/library/songs/:id/licence-suggestion and POST
  /api/library/songs/:id/licence are removed, the set_song_licence MCP tool is
  gone, `licence` no longer appears on the Album or Song DTOs, and the
  ?licence= library filter is ignored.

### Features

* roll back the licence feature ([#697](https://github.com/kevinch3/NicotinD/issues/697)) ([262b8d9](https://github.com/kevinch3/NicotinD/commit/262b8d9b49a4de9e744f0c2ff4aa1611fd277f67)), closes [#683](https://github.com/kevinch3/NicotinD/issues/683), references [#683](https://github.com/kevinch3/NicotinD/issues/683) [#329](https://github.com/kevinch3/NicotinD/issues/329) [#329](https://github.com/kevinch3/NicotinD/issues/329)
## [0.4.12](https://github.com/kevinch3/NicotinD/compare/v0.4.11...v0.4.12) (2026-08-24)

### Features

* **library:** catch structural DJ-set corruption at ingest ([#695](https://github.com/kevinch3/NicotinD/issues/695)) ([b45d37a](https://github.com/kevinch3/NicotinD/commit/b45d37ab53bcc7e6850ca4a68dbd2c4eed078668)), closes [#679](https://github.com/kevinch3/NicotinD/issues/679)
* **web:** make the track-info genre chips an editor ([#688](https://github.com/kevinch3/NicotinD/issues/688)) ([4d1a77c](https://github.com/kevinch3/NicotinD/commit/4d1a77cbaa42bc6134f4933bc6c6b2e3e5abb7e6)), closes [#684](https://github.com/kevinch3/NicotinD/issues/684)
## [0.4.11](https://github.com/kevinch3/NicotinD/compare/v0.4.10...v0.4.11) (2026-08-24)

### Features

* **mcp-agent:** write genre, batch merges, and audit the song-genre route ([#686](https://github.com/kevinch3/NicotinD/issues/686)) ([f946bce](https://github.com/kevinch3/NicotinD/commit/f946bce8f0c8882e0f9bb76d275719834d6649d2)), closes [#677](https://github.com/kevinch3/NicotinD/issues/677) [#680](https://github.com/kevinch3/NicotinD/issues/680) [#681](https://github.com/kevinch3/NicotinD/issues/681), references [#677](https://github.com/kevinch3/NicotinD/issues/677) [#232](https://github.com/kevinch3/NicotinD/issues/232) [#339](https://github.com/kevinch3/NicotinD/issues/339) [#680](https://github.com/kevinch3/NicotinD/issues/680) [#681](https://github.com/kevinch3/NicotinD/issues/681)
## [0.4.10](https://github.com/kevinch3/NicotinD/compare/v0.4.9...v0.4.10) (2026-08-24)

### Features

* **mcp-agent:** list recent songs with pagination + missing-genre filter ([#685](https://github.com/kevinch3/NicotinD/issues/685)) ([318a846](https://github.com/kevinch3/NicotinD/commit/318a846c310e980d267c11709a467aa562b8c725)), closes [#676](https://github.com/kevinch3/NicotinD/issues/676) [#678](https://github.com/kevinch3/NicotinD/issues/678)
## [0.4.9](https://github.com/kevinch3/NicotinD/compare/v0.4.8...v0.4.9) (2026-08-24)

### Bug Fixes

* **downloads:** return the raw-lane grab's addon job receipt so one click is one card ([#675](https://github.com/kevinch3/NicotinD/issues/675)) ([f837b52](https://github.com/kevinch3/NicotinD/commit/f837b528553837643022e6cabb1f71c402ee2266)), references [#586](https://github.com/kevinch3/NicotinD/issues/586) [#586](https://github.com/kevinch3/NicotinD/issues/586) [#615](https://github.com/kevinch3/NicotinD/issues/615) [#673](https://github.com/kevinch3/NicotinD/issues/673) [#674](https://github.com/kevinch3/NicotinD/issues/674)
## [0.4.8](https://github.com/kevinch3/NicotinD/compare/v0.4.7...v0.4.8) (2026-08-24)

### Bug Fixes

* **addons:** browse follows the declared capability, not method presence ([#672](https://github.com/kevinch3/NicotinD/issues/672)) ([b217813](https://github.com/kevinch3/NicotinD/commit/b217813a18a083bc76d319a1476f0b0dda0aa00e))
## [0.4.7](https://github.com/kevinch3/NicotinD/compare/v0.4.6...v0.4.7) (2026-08-24)

### Bug Fixes

* **acquire:** show honest state words instead of "↓ undefined%" on per-file download buttons ([#668](https://github.com/kevinch3/NicotinD/issues/668)) ([83d513e](https://github.com/kevinch3/NicotinD/commit/83d513e3163bec284f472541acb44c52cd481b79)), references [#496](https://github.com/kevinch3/NicotinD/issues/496) [#667](https://github.com/kevinch3/NicotinD/issues/667)
* **catalog:** distinguish a failed album.lookup from an empty discography, with bounded retry ([#671](https://github.com/kevinch3/NicotinD/issues/671)) ([275c4a6](https://github.com/kevinch3/NicotinD/commit/275c4a62cba7a6c359d1d8d9b4afd96efeaa6ec8)), references [#669](https://github.com/kevinch3/NicotinD/issues/669) [#670](https://github.com/kevinch3/NicotinD/issues/670)
## [0.4.6](https://github.com/kevinch3/NicotinD/compare/v0.4.5...v0.4.6) (2026-08-24)

### Bug Fixes

* **radio:** treat one recording as one thing, not one row per file ([#661](https://github.com/kevinch3/NicotinD/issues/661)) ([a5f1a23](https://github.com/kevinch3/NicotinD/commit/a5f1a2353ef83ef311f18e55269494f29ae4644c)), references [#1](https://github.com/kevinch3/NicotinD/issues/1) [#642](https://github.com/kevinch3/NicotinD/issues/642) [#660](https://github.com/kevinch3/NicotinD/issues/660)
## [0.4.5](https://github.com/kevinch3/NicotinD/compare/v0.4.4...v0.4.5) (2026-08-24)

### Bug Fixes

* **web:** reserve the waveform strip's box so its arrival never shifts the transport ([#659](https://github.com/kevinch3/NicotinD/issues/659)) ([8d13d0d](https://github.com/kevinch3/NicotinD/commit/8d13d0da5a76dd2aae87703d822f4f81d2368bd6)), closes [#657](https://github.com/kevinch3/NicotinD/issues/657)
## [0.4.4](https://github.com/kevinch3/NicotinD/compare/v0.4.3...v0.4.4) (2026-08-24)
## [0.4.3](https://github.com/kevinch3/NicotinD/compare/v0.4.2...v0.4.3) (2026-08-24)

### Bug Fixes

* **acquisition:** generate a native playlist for addon-run playlist jobs ([#656](https://github.com/kevinch3/NicotinD/issues/656)) ([b41252d](https://github.com/kevinch3/NicotinD/commit/b41252d6301a5982d775aaaf0ecbfa9dfd4d4b22)), references [#590](https://github.com/kevinch3/NicotinD/issues/590)
## [0.4.2](https://github.com/kevinch3/NicotinD/compare/v0.4.1...v0.4.2) (2026-08-24)

### Bug Fixes

* **downloads:** a partial download says why it failed, and can be retried ([#653](https://github.com/kevinch3/NicotinD/issues/653)) ([675acf7](https://github.com/kevinch3/NicotinD/commit/675acf7fb144d50e2678bda1289ec507b91c2727)), closes [#652](https://github.com/kevinch3/NicotinD/issues/652), references [#585](https://github.com/kevinch3/NicotinD/issues/585) [#601](https://github.com/kevinch3/NicotinD/issues/601) [#651](https://github.com/kevinch3/NicotinD/issues/651)
## [0.4.1](https://github.com/kevinch3/NicotinD/compare/v0.4.0...v0.4.1) (2026-08-23)
## [0.4.0](https://github.com/kevinch3/NicotinD/compare/v0.3.66...v0.4.0) (2026-08-23)

### Removed

* **Processing window** — background enrichment no longer runs only inside a daily time window; it runs continuously while enabled. Pausing is now the way to stand down.
* **Compute regulator** — the concurrency, batch-size and "yield above N % GPU" controls are gone. Measurement (issue [#224](https://github.com/kevinch3/NicotinD/issues/224)) found the GPU yield changed neither throughput nor GPU memory. Use **Pause** when another application needs the card.
* **Resume playback on app open** — the app never auto-plays on load. Your queue, track and position are still restored exactly as before; only the automatic play is gone.
* **Generation feedback** — the 👍/👎 hunt-match capture and its admin queue. It had stopped recording anything when acquisition moved to addons. Radio evaluation polls are unaffected.

### Changed

* **Admin page reorganised** — User management is now first, followed by Library processing. Each section is its own component, so the order can be changed cheaply from here on.
* Admin no longer blanks the whole page while the user list loads; only that card waits.

## [0.3.66](https://github.com/kevinch3/NicotinD/compare/v0.3.65...v0.3.66) (2026-08-23)
## [0.3.65](https://github.com/kevinch3/NicotinD/compare/v0.3.64...v0.3.65) (2026-08-23)

### Bug Fixes

* **api:** clamp waveform peaks to the -1..1 contract for over-full-scale masters ([#649](https://github.com/kevinch3/NicotinD/issues/649)) ([52a834b](https://github.com/kevinch3/NicotinD/commit/52a834b652a14994d608cc82bb1792660329e0c4)), references [#643](https://github.com/kevinch3/NicotinD/issues/643)
## [0.3.64](https://github.com/kevinch3/NicotinD/compare/v0.3.63...v0.3.64) (2026-08-23)

### Features

* **player:** waveform strip + karaoke VFX from a precomputed peaks artifact ([#648](https://github.com/kevinch3/NicotinD/issues/648)) ([085a23b](https://github.com/kevinch3/NicotinD/commit/085a23b0450aba79211fdd2acc9537b53747ddc6)), references [#640](https://github.com/kevinch3/NicotinD/issues/640) [#643](https://github.com/kevinch3/NicotinD/issues/643) [#438](https://github.com/kevinch3/NicotinD/issues/438) [#643](https://github.com/kevinch3/NicotinD/issues/643) [#457](https://github.com/kevinch3/NicotinD/issues/457)
## [0.3.63](https://github.com/kevinch3/NicotinD/compare/v0.3.62...v0.3.63) (2026-08-23)

### Bug Fixes

* **admin:** run whole-library passes as background jobs, not in the handler ([#645](https://github.com/kevinch3/NicotinD/issues/645)) ([566c6a1](https://github.com/kevinch3/NicotinD/commit/566c6a1752a9f475de9d1a4b7173f7163daa3c83)), references [#622](https://github.com/kevinch3/NicotinD/issues/622)
## [0.3.62](https://github.com/kevinch3/NicotinD/compare/v0.3.61...v0.3.62) (2026-08-23)

### Bug Fixes

* **analysis:** run descriptor extraction in a worker process so /health stays responsive ([#647](https://github.com/kevinch3/NicotinD/issues/647)) ([e76cc76](https://github.com/kevinch3/NicotinD/commit/e76cc760c6efe9dec95a8817879ce7088917727a)), references [#640](https://github.com/kevinch3/NicotinD/issues/640)
## [0.3.61](https://github.com/kevinch3/NicotinD/compare/v0.3.60...v0.3.61) (2026-08-23)

### Features

* **analysis:** per-track audio descriptors (timbre/groove/bands) + descriptor store ([#646](https://github.com/kevinch3/NicotinD/issues/646)) ([3635644](https://github.com/kevinch3/NicotinD/commit/363564404a1c65c797b6fa3f1ddc2165f891363e)), references [#640](https://github.com/kevinch3/NicotinD/issues/640) [#641](https://github.com/kevinch3/NicotinD/issues/641)
## [0.3.60](https://github.com/kevinch3/NicotinD/compare/v0.3.59...v0.3.60) (2026-08-22)

### Features

* list-seeded radio ("keep the vibe") + tastemakers shelf ([#634](https://github.com/kevinch3/NicotinD/issues/634)) ([8c44f5a](https://github.com/kevinch3/NicotinD/commit/8c44f5a50de98d4069c549bcc3e1ea990ee988bc))
## [0.3.59](https://github.com/kevinch3/NicotinD/compare/v0.3.58...v0.3.59) (2026-08-22)
## [0.3.58](https://github.com/kevinch3/NicotinD/compare/v0.3.57...v0.3.58) (2026-08-22)
## [0.3.57](https://github.com/kevinch3/NicotinD/compare/v0.3.56...v0.3.57) (2026-08-22)

### Features

* **ci:** scan for committed secrets and for base-image CVEs ([#633](https://github.com/kevinch3/NicotinD/issues/633)) ([619d350](https://github.com/kevinch3/NicotinD/commit/619d3507286f0469740544912eaf9ce757b0689f)), references [#630](https://github.com/kevinch3/NicotinD/issues/630) [#457](https://github.com/kevinch3/NicotinD/issues/457) [#632](https://github.com/kevinch3/NicotinD/issues/632) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.56](https://github.com/kevinch3/NicotinD/compare/v0.3.55...v0.3.56) (2026-08-22)

### Features

* **ci:** gate the supply chain on what actually ships ([#631](https://github.com/kevinch3/NicotinD/issues/631)) ([d044595](https://github.com/kevinch3/NicotinD/commit/d0445958a5aa54d72a04ff51b44582f2856baedc)), references [#612](https://github.com/kevinch3/NicotinD/issues/612) [#621](https://github.com/kevinch3/NicotinD/issues/621) [#457](https://github.com/kevinch3/NicotinD/issues/457) [#606](https://github.com/kevinch3/NicotinD/issues/606) [#273](https://github.com/kevinch3/NicotinD/issues/273) [#612](https://github.com/kevinch3/NicotinD/issues/612) [#630](https://github.com/kevinch3/NicotinD/issues/630) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.55](https://github.com/kevinch3/NicotinD/compare/v0.3.54...v0.3.55) (2026-08-22)

### Features

* **db:** snapshot the database before a schema migration ([#629](https://github.com/kevinch3/NicotinD/issues/629)) ([6cab6e0](https://github.com/kevinch3/NicotinD/commit/6cab6e0800f31c4f08cf8365894b743004de0df2)), references [#627](https://github.com/kevinch3/NicotinD/issues/627) [457/#606](https://github.com/kevinch3/NicotinD/issues/606) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.54](https://github.com/kevinch3/NicotinD/compare/v0.3.53...v0.3.54) (2026-08-22)

### Features

* **db:** version-gate the five destructive schema migrations ([#628](https://github.com/kevinch3/NicotinD/issues/628)) ([9b715b2](https://github.com/kevinch3/NicotinD/commit/9b715b2fb97412fd7c0bec887338b2d1b0cc738e)), references [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.53](https://github.com/kevinch3/NicotinD/compare/v0.3.52...v0.3.53) (2026-08-22)

### Features

* **db:** make schema migration atomic and stamp a version ([#627](https://github.com/kevinch3/NicotinD/issues/627)) ([cb79fea](https://github.com/kevinch3/NicotinD/commit/cb79fea6e41f2ae844f97c160dcb82fdef775a25)), references [457/#606](https://github.com/kevinch3/NicotinD/issues/606) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.52](https://github.com/kevinch3/NicotinD/compare/v0.3.51...v0.3.52) (2026-08-22)

### Features

* **ci:** gate every outbound fetch on having a timeout, and fix the 7 that did not ([#626](https://github.com/kevinch3/NicotinD/issues/626)) ([94dd480](https://github.com/kevinch3/NicotinD/commit/94dd480ecbfee09d52297027aef10a7986926a55)), references [#623](https://github.com/kevinch3/NicotinD/issues/623) [#625](https://github.com/kevinch3/NicotinD/issues/625) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.51](https://github.com/kevinch3/NicotinD/compare/v0.3.50...v0.3.51) (2026-08-22)

### Bug Fixes

* **musicbrainz:** stop remembering a failure as an absence ([#625](https://github.com/kevinch3/NicotinD/issues/625)) ([08ea100](https://github.com/kevinch3/NicotinD/commit/08ea1006153ca674c7f72e73b6370199febf87bc)), references [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.50](https://github.com/kevinch3/NicotinD/compare/v0.3.49...v0.3.50) (2026-08-22)
## [0.3.49](https://github.com/kevinch3/NicotinD/compare/v0.3.48...v0.3.49) (2026-08-22)

### Bug Fixes

* **lidarr:** bound every Lidarr call, in three tiers ([#623](https://github.com/kevinch3/NicotinD/issues/623)) ([8dc6fe4](https://github.com/kevinch3/NicotinD/commit/8dc6fe439f33c84c9b7aca2bf4c5d5000317467e)), references [#622](https://github.com/kevinch3/NicotinD/issues/622) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.48](https://github.com/kevinch3/NicotinD/compare/v0.3.47...v0.3.48) (2026-08-22)

### Bug Fixes

* **docker:** stop shipping every workspace's devDependencies in the runtime image ([#621](https://github.com/kevinch3/NicotinD/issues/621)) ([136e6c2](https://github.com/kevinch3/NicotinD/commit/136e6c23fbc3c4208ba61426532f2f7aa5ef9aed)), references [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.47](https://github.com/kevinch3/NicotinD/compare/v0.3.46...v0.3.47) (2026-08-22)

### Features

* **ci:** boot the shipped image in CI, and verify the deploy actually landed ([#620](https://github.com/kevinch3/NicotinD/issues/620)) ([85ad675](https://github.com/kevinch3/NicotinD/commit/85ad675e64a0f0bead4fb52b005f4e3f632d0bb5)), references [#457](https://github.com/kevinch3/NicotinD/issues/457) [#457](https://github.com/kevinch3/NicotinD/issues/457) [#606](https://github.com/kevinch3/NicotinD/issues/606) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.46](https://github.com/kevinch3/NicotinD/compare/v0.3.45...v0.3.46) (2026-08-22)

### Features

* **security:** announce the two unsafe shipped defaults before removing them ([#619](https://github.com/kevinch3/NicotinD/issues/619)) ([06d8190](https://github.com/kevinch3/NicotinD/commit/06d8190b3301062d70609eab6eb0f850dbceee8c)), references [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.45](https://github.com/kevinch3/NicotinD/compare/v0.3.44...v0.3.45) (2026-08-21)

### Features

* **history:** record which client a play came from, not just "browser" ([#618](https://github.com/kevinch3/NicotinD/issues/618)) ([964afad](https://github.com/kevinch3/NicotinD/commit/964afad0787149e04abd36f7aeee5f3cfbd391ec))
## [0.3.44](https://github.com/kevinch3/NicotinD/compare/v0.3.43...v0.3.44) (2026-08-21)

### Bug Fixes

* **ci:** check:ci-parity matched by substring and excluded by job ([#617](https://github.com/kevinch3/NicotinD/issues/617)) ([88c6b05](https://github.com/kevinch3/NicotinD/commit/88c6b05240c6a62b9f98cbebacf5850f02e62b16))
## [0.3.43](https://github.com/kevinch3/NicotinD/compare/v0.3.42...v0.3.43) (2026-08-21)

### Bug Fixes

* **ci:** bun's script shell expands ** as one level, so 104 files went unlinted ([#615](https://github.com/kevinch3/NicotinD/issues/615)) ([44d6a1e](https://github.com/kevinch3/NicotinD/commit/44d6a1e0632f09e69bb5b9b71483b29a8cc4f32a)), references [#1](https://github.com/kevinch3/NicotinD/issues/1) [#3](https://github.com/kevinch3/NicotinD/issues/3) [#250](https://github.com/kevinch3/NicotinD/issues/250) [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.42](https://github.com/kevinch3/NicotinD/compare/v0.3.41...v0.3.42) (2026-08-21)

### Bug Fixes

* **ci:** check:claude-md counted prose as proof a symbol exists ([#614](https://github.com/kevinch3/NicotinD/issues/614)) ([5240772](https://github.com/kevinch3/NicotinD/commit/52407729db568ab2af61d322aeae7c80f2290ca1)), references [#612](https://github.com/kevinch3/NicotinD/issues/612)
## [0.3.41](https://github.com/kevinch3/NicotinD/compare/v0.3.40...v0.3.41) (2026-08-21)

### Bug Fixes

* **ci:** check:route-auth audited 24 of 35 route mounts and exited green ([#613](https://github.com/kevinch3/NicotinD/issues/613)) ([3f05179](https://github.com/kevinch3/NicotinD/commit/3f051790289d544e85d3343e3305c07f0be3d9e4)), references [#461](https://github.com/kevinch3/NicotinD/issues/461) [#457](https://github.com/kevinch3/NicotinD/issues/457) [#606](https://github.com/kevinch3/NicotinD/issues/606) [#461](https://github.com/kevinch3/NicotinD/issues/461)
## [0.3.40](https://github.com/kevinch3/NicotinD/compare/v0.3.39...v0.3.40) (2026-08-21)

### Bug Fixes

* **library:** stop artist MBID resolution picking the first of N same-name hits ([#611](https://github.com/kevinch3/NicotinD/issues/611)) ([e9aa00e](https://github.com/kevinch3/NicotinD/commit/e9aa00e906dd515dd0cd9f81c7b34ce0cdc1e0f2)), closes [#610](https://github.com/kevinch3/NicotinD/issues/610), references [#211](https://github.com/kevinch3/NicotinD/issues/211)
## [0.3.39](https://github.com/kevinch3/NicotinD/compare/v0.3.38...v0.3.39) (2026-08-20)

### Bug Fixes

* **analysis:** bound MusiCNN's batch size so the sidecar stops pinning 93% of the GPU ([#607](https://github.com/kevinch3/NicotinD/issues/607)) ([7446ada](https://github.com/kevinch3/NicotinD/commit/7446ada196da977902b029e031fccd07e573e9ee)), closes [#605](https://github.com/kevinch3/NicotinD/issues/605) [#603](https://github.com/kevinch3/NicotinD/issues/603)
* **deploy:** pull every image we publish, derived from compose not a hardcoded list ([#609](https://github.com/kevinch3/NicotinD/issues/609)) ([7f93159](https://github.com/kevinch3/NicotinD/commit/7f931590852314cd0d5bdadbea61f032c99eafe3)), closes [#606](https://github.com/kevinch3/NicotinD/issues/606) [#606](https://github.com/kevinch3/NicotinD/issues/606), references [nicotind-spotdl-addon#4](https://github.com/kevinch3/NicotinD/issues/4) [#457](https://github.com/kevinch3/NicotinD/issues/457) [#606](https://github.com/kevinch3/NicotinD/issues/606)
## [0.3.38](https://github.com/kevinch3/NicotinD/compare/v0.3.37...v0.3.38) (2026-08-20)

### Bug Fixes

* **downloads:** reduce an addon's Python traceback to the line that says what broke ([#604](https://github.com/kevinch3/NicotinD/issues/604)) ([7483d1c](https://github.com/kevinch3/NicotinD/commit/7483d1c10f91a58f53917d15997468463533e277)), references [#601](https://github.com/kevinch3/NicotinD/issues/601)
## [0.3.37](https://github.com/kevinch3/NicotinD/compare/v0.3.36...v0.3.37) (2026-08-20)

### Bug Fixes

* **acquire:** a pasted link shows its Downloads card at once, not up to 30s later ([#596](https://github.com/kevinch3/NicotinD/issues/596)) ([0a497ef](https://github.com/kevinch3/NicotinD/commit/0a497efa22ddb90958bf5751ee3e0844e329b086)), references [#590](https://github.com/kevinch3/NicotinD/issues/590) [#595](https://github.com/kevinch3/NicotinD/issues/595)
* **radio:** genre stations — grade membership (v3), then fix what prod said was wrong (v4) ([#599](https://github.com/kevinch3/NicotinD/issues/599)) ([a614843](https://github.com/kevinch3/NicotinD/commit/a61484305da04783a9fac8a4078c228722d30702)), references [#597](https://github.com/kevinch3/NicotinD/issues/597) [#598](https://github.com/kevinch3/NicotinD/issues/598) [#600](https://github.com/kevinch3/NicotinD/issues/600)
## [0.3.36](https://github.com/kevinch3/NicotinD/compare/v0.3.35...v0.3.36) (2026-08-20)

### Bug Fixes

* **review:** visible Approve on light themes, mobile-safe card, bulk sweep, and no VA single ([#594](https://github.com/kevinch3/NicotinD/issues/594)) ([2ea925c](https://github.com/kevinch3/NicotinD/commit/2ea925c7ac3ca7c9026dfa8dc437917da095e8c2)), closes [#591](https://github.com/kevinch3/NicotinD/issues/591) [#592](https://github.com/kevinch3/NicotinD/issues/592) [#593](https://github.com/kevinch3/NicotinD/issues/593)
## [0.3.35](https://github.com/kevinch3/NicotinD/compare/v0.3.34...v0.3.35) (2026-08-20)

### Bug Fixes

* **downloads:** an active addon job reads Downloading, and queued placeholders close honestly ([#590](https://github.com/kevinch3/NicotinD/issues/590)) ([09c17a9](https://github.com/kevinch3/NicotinD/commit/09c17a9efcd8f24a43e992b81ef1f9486afe08cb)), references [#585](https://github.com/kevinch3/NicotinD/issues/585)
## [0.3.34](https://github.com/kevinch3/NicotinD/compare/v0.3.33...v0.3.34) (2026-08-20)

### Bug Fixes

* **addon-sdk:** count spotDL's mid-run failures live; record the yt-dlp layer-cache root cause ([#588](https://github.com/kevinch3/NicotinD/issues/588)) ([#589](https://github.com/kevinch3/NicotinD/issues/589)) ([68f8dd4](https://github.com/kevinch3/NicotinD/commit/68f8dd49b0d882f3576664274d803e5da091a520)), references [#585](https://github.com/kevinch3/NicotinD/issues/585)
## [0.3.33](https://github.com/kevinch3/NicotinD/compare/v0.3.32...v0.3.33) (2026-08-20)

### Features

* **radio:** formula v2 — poll-calibrated weights, junk-genre fix, 60s pool floor, eval harness ([#584](https://github.com/kevinch3/NicotinD/issues/584)) ([eaf2bdb](https://github.com/kevinch3/NicotinD/commit/eaf2bdba5f766d2e6f02206b80d70b68aeb33822)), references [#1](https://github.com/kevinch3/NicotinD/issues/1) [#2](https://github.com/kevinch3/NicotinD/issues/2) [#187](https://github.com/kevinch3/NicotinD/issues/187)
## [0.3.32](https://github.com/kevinch3/NicotinD/compare/v0.3.31...v0.3.32) (2026-08-20)

### Features

* support ZIP archives as import sources and improve download card titles ([#582](https://github.com/kevinch3/NicotinD/issues/582)) ([a1e87f7](https://github.com/kevinch3/NicotinD/commit/a1e87f77395c282ae91eacf827dd2959fb6ec282)), closes [#586](https://github.com/kevinch3/NicotinD/issues/586), references [#585](https://github.com/kevinch3/NicotinD/issues/585) [#585](https://github.com/kevinch3/NicotinD/issues/585) [#587](https://github.com/kevinch3/NicotinD/issues/587)
## [0.3.31](https://github.com/kevinch3/NicotinD/compare/v0.3.30...v0.3.31) (2026-08-20)

### Features

* **radio:** radio evaluation polls — public anonymous grading of next-track picks ([#581](https://github.com/kevinch3/NicotinD/issues/581)) ([6bf55c2](https://github.com/kevinch3/NicotinD/commit/6bf55c26578cfffbe27930eb0d84a20703bb4b8b)), references [#187](https://github.com/kevinch3/NicotinD/issues/187)
## [0.3.30](https://github.com/kevinch3/NicotinD/compare/v0.3.29...v0.3.30) (2026-08-19)
## [0.3.29](https://github.com/kevinch3/NicotinD/compare/v0.3.28...v0.3.29) (2026-08-19)

### Features

* **storybook:** story the album hunt modal ([#580](https://github.com/kevinch3/NicotinD/issues/580)) ([bc70110](https://github.com/kevinch3/NicotinD/commit/bc701102abc8d7ef14f7e1390e27c77e2bf5324c)), references [#471](https://github.com/kevinch3/NicotinD/issues/471)
* **storybook:** story the peer folder browser ([#579](https://github.com/kevinch3/NicotinD/issues/579)) ([2a015ac](https://github.com/kevinch3/NicotinD/commit/2a015acf745c18a73e84b1ac07674605eefe4262)), references [#471](https://github.com/kevinch3/NicotinD/issues/471) [#471](https://github.com/kevinch3/NicotinD/issues/471)
## [0.3.28](https://github.com/kevinch3/NicotinD/compare/v0.3.27...v0.3.28) (2026-08-19)

### Features

* **storybook:** story the typed identify failures ([#578](https://github.com/kevinch3/NicotinD/issues/578)) ([ff5a1d8](https://github.com/kevinch3/NicotinD/commit/ff5a1d865b832b6f21d335827ce6eb4fdff92042)), references [#471](https://github.com/kevinch3/NicotinD/issues/471) [#472](https://github.com/kevinch3/NicotinD/issues/472)
## [0.3.27](https://github.com/kevinch3/NicotinD/compare/v0.3.26...v0.3.27) (2026-08-19)

### Features

* **storybook:** story the artist image menu ([#577](https://github.com/kevinch3/NicotinD/issues/577)) ([af37c77](https://github.com/kevinch3/NicotinD/commit/af37c774ec231a30976471a4c0ea671d898feb46)), references [#422](https://github.com/kevinch3/NicotinD/issues/422) [#471](https://github.com/kevinch3/NicotinD/issues/471)
## [0.3.26](https://github.com/kevinch3/NicotinD/compare/v0.3.25...v0.3.26) (2026-08-19)

### Features

* **storybook:** story the download-review inbox ([#576](https://github.com/kevinch3/NicotinD/issues/576)) ([b882231](https://github.com/kevinch3/NicotinD/commit/b882231d6804ac203f48978d6b23a0e8b8d2b966)), references [#471](https://github.com/kevinch3/NicotinD/issues/471)
## [0.3.25](https://github.com/kevinch3/NicotinD/compare/v0.3.24...v0.3.25) (2026-08-19)

### Features

* **storybook:** story the track-info sheet ([#575](https://github.com/kevinch3/NicotinD/issues/575)) ([65141ca](https://github.com/kevinch3/NicotinD/commit/65141cad47f7d8345fb76aef89c8529cc436eb44))
## [0.3.24](https://github.com/kevinch3/NicotinD/compare/v0.3.23...v0.3.24) (2026-08-19)

### Features

* **storybook:** add an en/es language toolbar global ([#567](https://github.com/kevinch3/NicotinD/issues/567)) ([fe738cc](https://github.com/kevinch3/NicotinD/commit/fe738ccbc8ffc214773de8e89fd6d2c6ae3586a4))
* **storybook:** catalog the shared directives and the t pipe ([#568](https://github.com/kevinch3/NicotinD/issues/568)) ([2503366](https://github.com/kevinch3/NicotinD/commit/25033661e8a2cc09d89649756e7d06dbd3525ca6))
* **storybook:** interaction tests for menu-panel and seek-bar ([#572](https://github.com/kevinch3/NicotinD/issues/572)) ([a8d4bf7](https://github.com/kevinch3/NicotinD/commit/a8d4bf7477f54fc64b5b4ab122e5044b474f10b4))
* **storybook:** story bottom-nav and seed download state ([#573](https://github.com/kevinch3/NicotinD/issues/573)) ([a9076b7](https://github.com/kevinch3/NicotinD/commit/a9076b7e8e4f86b3de04859fdbe65213c2119dce)), references [#472](https://github.com/kevinch3/NicotinD/issues/472)
* **storybook:** story the hunt-feedback grading sheet ([#574](https://github.com/kevinch3/NicotinD/issues/574)) ([da95d3d](https://github.com/kevinch3/NicotinD/commit/da95d3da515e93483ea3588183cc7c1a69557e03)), references [#472](https://github.com/kevinch3/NicotinD/issues/472)

### Bug Fixes

* **downloads:** only deep-link a job to an album it actually landed in ([#560](https://github.com/kevinch3/NicotinD/issues/560)) ([2350276](https://github.com/kevinch3/NicotinD/commit/23502760d2eb1856b4b202824ade412c98f38be0)), references [#261](https://github.com/kevinch3/NicotinD/issues/261)
* **mobile:** prove the cover URL reachable before handing it to the media session ([#566](https://github.com/kevinch3/NicotinD/issues/566)) ([7d692e8](https://github.com/kevinch3/NicotinD/commit/7d692e8ad52940b8188674c97c845391af59d14b))
* **tv:** let a clamped vertical arrow escape a nav group ([#569](https://github.com/kevinch3/NicotinD/issues/569)) ([6a467cd](https://github.com/kevinch3/NicotinD/commit/6a467cd2090bbcf385914500d5240d202ad29dc6)), references [#436](https://github.com/kevinch3/NicotinD/issues/436)
* **web:** route admin SSE streams through an ngsw-bypass helper ([#558](https://github.com/kevinch3/NicotinD/issues/558)) ([5c1cbf5](https://github.com/kevinch3/NicotinD/commit/5c1cbf5a4e3abf4b663b0437e812c8072a9f54ee))
## [0.3.23](https://github.com/kevinch3/NicotinD/compare/v0.3.22...v0.3.23) (2026-08-19)

### Features

* **library:** acoustid fingerprint identify + apply in the track-info sheet ([#555](https://github.com/kevinch3/NicotinD/issues/555)) ([799e6b2](https://github.com/kevinch3/NicotinD/commit/799e6b2b24d5c7df34c8cc0b3cb328f2a59999a6))
## [0.3.22](https://github.com/kevinch3/NicotinD/compare/v0.3.21...v0.3.22) (2026-08-19)

### Features

* **pot-provider:** publish the bgutil version as an image label ([#553](https://github.com/kevinch3/NicotinD/issues/553)) ([d9272db](https://github.com/kevinch3/NicotinD/commit/d9272db2361cff4f58eb4708e6a4d4ed7ffce2a6)), references [#550](https://github.com/kevinch3/NicotinD/issues/550) [#551](https://github.com/kevinch3/NicotinD/issues/551)
## [0.3.21](https://github.com/kevinch3/NicotinD/compare/v0.3.20...v0.3.21) (2026-08-19)

### Bug Fixes

* **acquire:** make addon URL submits idempotent and visible to the link card ([#546](https://github.com/kevinch3/NicotinD/issues/546)) ([32a6194](https://github.com/kevinch3/NicotinD/commit/32a61947d8dc2c81c3f096b0dd65bf29200a62f8))
* **docker:** install libchromaprint-tools so AcoustID identify works ([#549](https://github.com/kevinch3/NicotinD/issues/549)) ([66a440e](https://github.com/kevinch3/NicotinD/commit/66a440e7ef0957b89374b3be8edea8940e0e66f2))
## [0.3.20](https://github.com/kevinch3/NicotinD/compare/v0.3.19...v0.3.20) (2026-08-18)

### Features

* **web:** shape-matched skeleton loaders for every fetching list view ([#544](https://github.com/kevinch3/NicotinD/issues/544)) ([c6a0639](https://github.com/kevinch3/NicotinD/commit/c6a0639b780b8d5bdc51e1f6586e5132f33f9f61))
## [0.3.19](https://github.com/kevinch3/NicotinD/compare/v0.3.18...v0.3.19) (2026-08-18)

### Bug Fixes

* **analysis:** report idle-released registry as ok in /health, not unavailable ([#542](https://github.com/kevinch3/NicotinD/issues/542)) ([fd81db6](https://github.com/kevinch3/NicotinD/commit/fd81db6a6d4c9db89390740b5e8cf7dc99a906fb)), references [#224](https://github.com/kevinch3/NicotinD/issues/224) [#539](https://github.com/kevinch3/NicotinD/issues/539)
## [0.3.18](https://github.com/kevinch3/NicotinD/compare/v0.3.17...v0.3.18) (2026-08-18)

### Bug Fixes

* **downloads:** repair post-cutover hunt and feed regressions ([#537](https://github.com/kevinch3/NicotinD/issues/537)) ([b1832fb](https://github.com/kevinch3/NicotinD/commit/b1832fb810455830509e9fd7933aa64d6835833b)), references [#530](https://github.com/kevinch3/NicotinD/issues/530) [#531](https://github.com/kevinch3/NicotinD/issues/531) [#532](https://github.com/kevinch3/NicotinD/issues/532) [#533](https://github.com/kevinch3/NicotinD/issues/533) [#534](https://github.com/kevinch3/NicotinD/issues/534)
## [0.3.17](https://github.com/kevinch3/NicotinD/compare/v0.3.16...v0.3.17) (2026-08-18)

### Features

* artist origin (nationality) metadata - radio axis, filter, recipes, artist page ([#536](https://github.com/kevinch3/NicotinD/issues/536)) ([888b77c](https://github.com/kevinch3/NicotinD/commit/888b77c593d46c1386241af0a04ebeca96e0399d)), references [#538](https://github.com/kevinch3/NicotinD/issues/538)
## [0.3.16](https://github.com/kevinch3/NicotinD/compare/v0.3.15...v0.3.16) (2026-08-18)

### Bug Fixes

* **web:** render the artist photo edit control ([#535](https://github.com/kevinch3/NicotinD/issues/535)) ([9cd77e2](https://github.com/kevinch3/NicotinD/commit/9cd77e257da2a82a78a29e133bd328de99958d7e))
## [0.3.15](https://github.com/kevinch3/NicotinD/compare/v0.3.14...v0.3.15) (2026-08-18)

### Features

* **admin:** last connection + consolidate the user management table ([#529](https://github.com/kevinch3/NicotinD/issues/529)) ([9e0f0f4](https://github.com/kevinch3/NicotinD/commit/9e0f0f4f8cc6be2e122e84aed8c9d5cf2c9e8f31))
## [0.3.14](https://github.com/kevinch3/NicotinD/compare/v0.3.13...v0.3.14) (2026-08-18)

### Bug Fixes

* **web:** real cover art on home resume + recently-played tiles ([#528](https://github.com/kevinch3/NicotinD/issues/528)) ([5074d20](https://github.com/kevinch3/NicotinD/commit/5074d200f23213d002569ac52563da0630ef2748))
## [0.3.13](https://github.com/kevinch3/NicotinD/compare/v0.3.12...v0.3.13) (2026-08-17)
## [0.3.12](https://github.com/kevinch3/NicotinD/compare/v0.3.11...v0.3.12) (2026-08-17)

### Features

* **hunt:** surface slskd rate-limiting as "keep trying" vs a genuine miss ([#526](https://github.com/kevinch3/NicotinD/issues/526)) ([eb834ac](https://github.com/kevinch3/NicotinD/commit/eb834aca0cc90120112162ea7ed68426accf859c)), references [#hunt-429](https://github.com/kevinch3/NicotinD/issues/hunt-429)
## [0.3.11](https://github.com/kevinch3/NicotinD/compare/v0.3.10...v0.3.11) (2026-08-17)

### Features

* **library:** import music from a server folder through the download pipeline ([#512](https://github.com/kevinch3/NicotinD/issues/512)) ([8abea4d](https://github.com/kevinch3/NicotinD/commit/8abea4d19c61058396e21b8141ccd8390a698681))
## [0.3.10](https://github.com/kevinch3/NicotinD/compare/v0.3.9...v0.3.10) (2026-08-16)
## [0.3.9](https://github.com/kevinch3/NicotinD/compare/v0.3.8...v0.3.9) (2026-08-15)

### Bug Fixes

* **addons:** slskd catalog id is the manifest id (slskd), not the service name ([#524](https://github.com/kevinch3/NicotinD/issues/524)) ([9104eb9](https://github.com/kevinch3/NicotinD/commit/9104eb90d2d5942c2940c5f22e08318d50ecea89)), references [#517](https://github.com/kevinch3/NicotinD/issues/517) [#517](https://github.com/kevinch3/NicotinD/issues/517)
## [0.3.8](https://github.com/kevinch3/NicotinD/compare/v0.3.7...v0.3.8) (2026-08-15)

### Features

* **addons:** addon manifest preview + shareable install link/QR ([#523](https://github.com/kevinch3/NicotinD/issues/523)) ([f99f7b2](https://github.com/kevinch3/NicotinD/commit/f99f7b224005f550b17fcab76d3de30176438493)), closes [#522](https://github.com/kevinch3/NicotinD/issues/522), references [#517](https://github.com/kevinch3/NicotinD/issues/517) [#517](https://github.com/kevinch3/NicotinD/issues/517)
* **addons:** one-click addon install — token mint + pending registration + auto-detect ([#521](https://github.com/kevinch3/NicotinD/issues/521)) ([de421db](https://github.com/kevinch3/NicotinD/commit/de421dba706b504e576717716f30eb2bd08ca8b5)), closes [#520](https://github.com/kevinch3/NicotinD/issues/520), references [#517](https://github.com/kevinch3/NicotinD/issues/517) [#517](https://github.com/kevinch3/NicotinD/issues/517)
## [0.3.7](https://github.com/kevinch3/NicotinD/compare/v0.3.6...v0.3.7) (2026-08-15)

### Features

* **addons:** curated addon marketplace — read-only "Available add-ons" section ([#519](https://github.com/kevinch3/NicotinD/issues/519)) ([4264987](https://github.com/kevinch3/NicotinD/commit/4264987691791da9f4ddf9aec75e29558e0962c3)), closes [#518](https://github.com/kevinch3/NicotinD/issues/518), references [#517](https://github.com/kevinch3/NicotinD/issues/517) [#517](https://github.com/kevinch3/NicotinD/issues/517)
## [0.3.6](https://github.com/kevinch3/NicotinD/compare/v0.3.5...v0.3.6) (2026-08-15)

### Bug Fixes

* **addons:** reconcile orphaned addon jobs + fix URL-job feed rendering ([#516](https://github.com/kevinch3/NicotinD/issues/516)) ([2d32694](https://github.com/kevinch3/NicotinD/commit/2d3269473dc7f228aecd46b975c29a225cf09098))
## [0.3.5](https://github.com/kevinch3/NicotinD/compare/v0.3.4...v0.3.5) (2026-08-15)

### Features

* **addons:** remove the in-process spotdl plugin (external addon cutover) ([#514](https://github.com/kevinch3/NicotinD/issues/514)) ([0e1b328](https://github.com/kevinch3/NicotinD/commit/0e1b32884ed4c6e26395b3579e720c8e8fbb3945))
## [0.3.4](https://github.com/kevinch3/NicotinD/compare/v0.3.3...v0.3.4) (2026-08-15)

### Features

* **addons:** yt-dlp becomes an external addon (core cutover) ([#513](https://github.com/kevinch3/NicotinD/issues/513)) ([1131a3d](https://github.com/kevinch3/NicotinD/commit/1131a3d43fafe788a069f193026aff0e3c9bee7c)), references [#486](https://github.com/kevinch3/NicotinD/issues/486)
## [0.3.3](https://github.com/kevinch3/NicotinD/compare/v0.3.2...v0.3.3) (2026-08-14)

### Features

* resolve-addons url seam + archive as a bundled built-in addon ([#511](https://github.com/kevinch3/NicotinD/issues/511)) ([3b52ab3](https://github.com/kevinch3/NicotinD/commit/3b52ab3930186ece100ea76306c323f2960ca7f2)), closes [#509](https://github.com/kevinch3/NicotinD/issues/509), references [#486](https://github.com/kevinch3/NicotinD/issues/486) [#509](https://github.com/kevinch3/NicotinD/issues/509) [#509](https://github.com/kevinch3/NicotinD/issues/509)
## [0.3.2](https://github.com/kevinch3/NicotinD/compare/v0.3.1...v0.3.2) (2026-08-14)

### Features

* **web:** add a Like heart to the player for quick interaction ([#510](https://github.com/kevinch3/NicotinD/issues/510)) ([c1d4f87](https://github.com/kevinch3/NicotinD/commit/c1d4f8765f57c980afa5669d58247d8363da3723))
## [0.3.1](https://github.com/kevinch3/NicotinD/compare/v0.3.0...v0.3.1) (2026-08-14)
## [0.3.0](https://github.com/kevinch3/NicotinD/compare/v0.2.7...v0.3.0) (2026-08-14)

### ⚠ BREAKING CHANGES

* an acquisition (slskd) deployment must run the external
  slskd-addon image (compose --profile slskd-addon pulls it); the addon is no
  longer built from the monorepo. Streaming-only deploys are unaffected.

  No behavior change for core: typecheck x4, 2983 tests, lint, check:claude-md,
  check:ci-parity, both compose configs, and the root docker image all green.

### Features

* phase 4 cutover — delete slskd packages, point compose at the published image ([#507](https://github.com/kevinch3/NicotinD/issues/507)) ([bb42316](https://github.com/kevinch3/NicotinD/commit/bb4231679fea1dc442819818375d13d88eb0e8aa)), references [#491](https://github.com/kevinch3/NicotinD/issues/491) [#486](https://github.com/kevinch3/NicotinD/issues/486)
## [0.2.7](https://github.com/kevinch3/NicotinD/compare/v0.2.6...v0.2.7) (2026-08-14)
## [0.2.6](https://github.com/kevinch3/NicotinD/compare/v0.2.5...v0.2.6) (2026-08-13)
## [0.2.5](https://github.com/kevinch3/NicotinD/compare/v0.2.4...v0.2.5) (2026-08-13)
## [0.2.4](https://github.com/kevinch3/NicotinD/compare/v0.2.3...v0.2.4) (2026-08-13)

### Bug Fixes

* **streaming:** serve suffix ranges correctly and keep Content-Length on transcoded streams ([#502](https://github.com/kevinch3/NicotinD/issues/502)) ([6171da7](https://github.com/kevinch3/NicotinD/commit/6171da75a495947446cfb7855a1b447c375bb4c8))
## [0.2.3](https://github.com/kevinch3/NicotinD/compare/v0.2.2...v0.2.3) (2026-08-13)

### Features

* **addon-security:** protocol security & contract foundation ([#501](https://github.com/kevinch3/NicotinD/issues/501)) ([9b13c79](https://github.com/kevinch3/NicotinD/commit/9b13c79eb9a1edf31315b525e6893642396ef614))
## [0.2.2](https://github.com/kevinch3/NicotinD/compare/v0.2.1...v0.2.2) (2026-08-13)

### Bug Fixes

* **web:** remove the broken "tap to resume" autoplay banner ([#500](https://github.com/kevinch3/NicotinD/issues/500)) ([d69ad2a](https://github.com/kevinch3/NicotinD/commit/d69ad2acfa7b231399d15f9c11c4c1205b99356a))
## [0.2.1](https://github.com/kevinch3/NicotinD/compare/v0.2.0...v0.2.1) (2026-08-13)

### Bug Fixes

* **desktop:** unbreak resource staging — strip devDeps + demote api's addon dep ([#499](https://github.com/kevinch3/NicotinD/issues/499)) ([455b002](https://github.com/kevinch3/NicotinD/commit/455b002486b71b5e7f5434ec7767f18f7288d94e))
## [0.2.0](https://github.com/kevinch3/NicotinD/compare/v0.1.347...v0.2.0) (2026-08-13)

### ⚠ BREAKING CHANGES

* /api/settings/soulseek*, /api/settings/shares* and the
  setup wizard's Soulseek step are removed; configure Soulseek on the slskd
  addon's Extensions card instead.
* the built-in Soulseek (slskd) extension no longer exists;
  deploy the slskd addon (docker compose --profile slskd-addon) and register
  it under Settings → Extensions to keep acquiring from Soulseek.
* the raw per-transfer download endpoints are removed; use
  the job-level actions.
* the SOULSEEK_USERNAME/SOULSEEK_PASSWORD/NICOTIND_SLSKD_URL
  envs and the soulseek/slskd config sections are gone; Soulseek acquisition
  requires the external slskd addon (docker compose --profile slskd-addon),
  registered via Extensions.

### Features

* phase 3 — delete slskd from core ([#496](https://github.com/kevinch3/NicotinD/issues/496)) ([58678d0](https://github.com/kevinch3/NicotinD/commit/58678d03c50b65cced953ee791036ce0aa0999d7)), references [#487](https://github.com/kevinch3/NicotinD/issues/487) [#488](https://github.com/kevinch3/NicotinD/issues/488) [#488](https://github.com/kevinch3/NicotinD/issues/488) [#489](https://github.com/kevinch3/NicotinD/issues/489) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490) [#490](https://github.com/kevinch3/NicotinD/issues/490)
## [0.1.347](https://github.com/kevinch3/NicotinD/compare/v0.1.346...v0.1.347) (2026-08-13)

### Bug Fixes

* **slskd-addon:** make the addon image buildable + gate it in CI ([#498](https://github.com/kevinch3/NicotinD/issues/498)) ([101e94d](https://github.com/kevinch3/NicotinD/commit/101e94d0ecb0edff7af351a6801aaef3f02e587b))
## [0.1.346](https://github.com/kevinch3/NicotinD/compare/v0.1.345...v0.1.346) (2026-08-12)
## [0.1.345](https://github.com/kevinch3/NicotinD/compare/v0.1.344...v0.1.345) (2026-08-12)

### Features

* **addons:** phase 2 spine — core speaks the protocol when an addon is enabled ([#495](https://github.com/kevinch3/NicotinD/issues/495)) ([a89b310](https://github.com/kevinch3/NicotinD/commit/a89b310b45f92809a0c060cbc64eb59d344e0305)), references [#487](https://github.com/kevinch3/NicotinD/issues/487) [#488](https://github.com/kevinch3/NicotinD/issues/488) [#488](https://github.com/kevinch3/NicotinD/issues/488) [#489](https://github.com/kevinch3/NicotinD/issues/489)
## [0.1.344](https://github.com/kevinch3/NicotinD/compare/v0.1.343...v0.1.344) (2026-08-12)

### Features

* **addons:** acquisition addon protocol phase 0 — remote addon runtime ([#497](https://github.com/kevinch3/NicotinD/issues/497)) ([2a09771](https://github.com/kevinch3/NicotinD/commit/2a097710be95d9050890f9e3348f946891911172)), references [#487](https://github.com/kevinch3/NicotinD/issues/487)
* **slskd-addon:** phase 1 — the in-monorepo slskd addon with the moved hunt engine ([#494](https://github.com/kevinch3/NicotinD/issues/494)) ([2586982](https://github.com/kevinch3/NicotinD/commit/2586982216b10e244be47b1eae358758dcbf205c)), references [#487](https://github.com/kevinch3/NicotinD/issues/487) [#488](https://github.com/kevinch3/NicotinD/issues/488) [#488](https://github.com/kevinch3/NicotinD/issues/488)
## [0.1.343](https://github.com/kevinch3/NicotinD/compare/v0.1.342...v0.1.343) (2026-08-12)
## [0.1.342](https://github.com/kevinch3/NicotinD/compare/v0.1.341...v0.1.342) (2026-08-11)

### Bug Fixes

* **a11y:** clear every axe contrast violation and gate on it ([#485](https://github.com/kevinch3/NicotinD/issues/485)) ([62d1ed8](https://github.com/kevinch3/NicotinD/commit/62d1ed82b009008a536f0a88fa489b2b3f7321cc)), closes [#481](https://github.com/kevinch3/NicotinD/issues/481) [#482](https://github.com/kevinch3/NicotinD/issues/482), references [#fff](https://github.com/kevinch3/NicotinD/issues/fff)
## [0.1.341](https://github.com/kevinch3/NicotinD/compare/v0.1.340...v0.1.341) (2026-08-11)

### Features

* **storybook:** add the a11y addon and fix the button-name violations ([#484](https://github.com/kevinch3/NicotinD/issues/484)) ([889ec2f](https://github.com/kevinch3/NicotinD/commit/889ec2fcff728c46081cacb8243c342cfb47471b)), closes [#474](https://github.com/kevinch3/NicotinD/issues/474), references [#481](https://github.com/kevinch3/NicotinD/issues/481) [#482](https://github.com/kevinch3/NicotinD/issues/482) [481/#482](https://github.com/kevinch3/NicotinD/issues/482)
## [0.1.340](https://github.com/kevinch3/NicotinD/compare/v0.1.339...v0.1.340) (2026-08-11)
## [0.1.339](https://github.com/kevinch3/NicotinD/compare/v0.1.338...v0.1.339) (2026-08-11)
## [0.1.338](https://github.com/kevinch3/NicotinD/compare/v0.1.337...v0.1.338) (2026-08-10)

### Bug Fixes

* **library:** tell a quarantined album apart from a missing one ([#466](https://github.com/kevinch3/NicotinD/issues/466)) ([#469](https://github.com/kevinch3/NicotinD/issues/469)) ([7e4a3cf](https://github.com/kevinch3/NicotinD/commit/7e4a3cf0aa40d33502826ceccb438a1821d71d0e)), closes [#467](https://github.com/kevinch3/NicotinD/issues/467), references [#337](https://github.com/kevinch3/NicotinD/issues/337) [#468](https://github.com/kevinch3/NicotinD/issues/468)
## [0.1.337](https://github.com/kevinch3/NicotinD/compare/v0.1.336...v0.1.337) (2026-08-10)
## [0.1.336](https://github.com/kevinch3/NicotinD/compare/v0.1.335...v0.1.336) (2026-08-10)

### Features

* **privacy:** consent, export, erasure and retention for listening history ([#465](https://github.com/kevinch3/NicotinD/issues/465)) ([bd78174](https://github.com/kevinch3/NicotinD/commit/bd7817484047e603aa12121c300f3d8b698afe9b)), closes [#454](https://github.com/kevinch3/NicotinD/issues/454), references [#235](https://github.com/kevinch3/NicotinD/issues/235) [pre-#454](https://github.com/kevinch3/NicotinD/issues/454)
## [0.1.335](https://github.com/kevinch3/NicotinD/compare/v0.1.334...v0.1.335) (2026-08-10)

### Bug Fixes

* **api:** put /api/radio and /api/catalog behind auth ([#463](https://github.com/kevinch3/NicotinD/issues/463)) ([71e5c79](https://github.com/kevinch3/NicotinD/commit/71e5c79b11d1e454f808576e611a403aeb2eec4d)), closes [#461](https://github.com/kevinch3/NicotinD/issues/461), references [#232](https://github.com/kevinch3/NicotinD/issues/232)
## [0.1.334](https://github.com/kevinch3/NicotinD/compare/v0.1.333...v0.1.334) (2026-08-10)

### Features

* **radio:** demote tracks this listener played recently ([#462](https://github.com/kevinch3/NicotinD/issues/462)) ([e8f2657](https://github.com/kevinch3/NicotinD/commit/e8f265737e4ad3aa1877a50f041a04bbc81450cc)), references [#461](https://github.com/kevinch3/NicotinD/issues/461) [#461](https://github.com/kevinch3/NicotinD/issues/461)
## [0.1.333](https://github.com/kevinch3/NicotinD/compare/v0.1.332...v0.1.333) (2026-08-10)

### Bug Fixes

* **deploy:** a failed image build must not produce a green deploy ([#460](https://github.com/kevinch3/NicotinD/issues/460)) ([12edbd1](https://github.com/kevinch3/NicotinD/commit/12edbd1ccaa345b38d754373429f8b92e6daebbb)), closes [#457](https://github.com/kevinch3/NicotinD/issues/457)
## [0.1.332](https://github.com/kevinch3/NicotinD/compare/v0.1.331...v0.1.332) (2026-08-10)

### Features

* **library:** capture sample rate, bit depth & channel count at scan time ([#459](https://github.com/kevinch3/NicotinD/issues/459)) ([1c5d5ae](https://github.com/kevinch3/NicotinD/commit/1c5d5ae3ba912fef7899f0fdbf91cf3222ee7eab))
## [0.1.331](https://github.com/kevinch3/NicotinD/compare/v0.1.330...v0.1.331) (2026-08-10)
## [0.1.330](https://github.com/kevinch3/NicotinD/compare/v0.1.329...v0.1.330) (2026-08-10)

### Features

* **history:** Library Stats tab over the listening log ([#456](https://github.com/kevinch3/NicotinD/issues/456)) ([155a861](https://github.com/kevinch3/NicotinD/commit/155a86107dafdd6c78efc974e8ebb5b561b5c8e7)), references [#454](https://github.com/kevinch3/NicotinD/issues/454) [#454](https://github.com/kevinch3/NicotinD/issues/454)
## [0.1.329](https://github.com/kevinch3/NicotinD/compare/v0.1.328...v0.1.329) (2026-08-10)

### Features

* **history:** per-user listening log + Recently played shelf ([#455](https://github.com/kevinch3/NicotinD/issues/455)) ([8c0fc44](https://github.com/kevinch3/NicotinD/commit/8c0fc44465a5ddfa62c4291ac57bc5acbac5e123)), references [#454](https://github.com/kevinch3/NicotinD/issues/454) [#273](https://github.com/kevinch3/NicotinD/issues/273) [#376](https://github.com/kevinch3/NicotinD/issues/376) [#376](https://github.com/kevinch3/NicotinD/issues/376)
## [0.1.328](https://github.com/kevinch3/NicotinD/compare/v0.1.327...v0.1.328) (2026-08-10)

### Bug Fixes

* **feedback:** fire the capture prompt on the auto-hunt path; add an admin review queue ([#452](https://github.com/kevinch3/NicotinD/issues/452)) ([435887f](https://github.com/kevinch3/NicotinD/commit/435887f9ae0473ad36b7d3305533ded742713945)), references [#451](https://github.com/kevinch3/NicotinD/issues/451)
## [0.1.327](https://github.com/kevinch3/NicotinD/compare/v0.1.326...v0.1.327) (2026-08-09)

### Features

* **web:** merge Acquire + Downloads into /get; add a Library cross-type find bar ([#447](https://github.com/kevinch3/NicotinD/issues/447)) ([16368ef](https://github.com/kevinch3/NicotinD/commit/16368ef703d0b13775182e65800bf088e89b5bb0)), closes [#444](https://github.com/kevinch3/NicotinD/issues/444), references [#227](https://github.com/kevinch3/NicotinD/issues/227) [#7](https://github.com/kevinch3/NicotinD/issues/7)

### Bug Fixes

* **web:** derive lyricsOpen from activePanel so the persisted Now Playing panel matches the screen ([#450](https://github.com/kevinch3/NicotinD/issues/450)) ([7ae7771](https://github.com/kevinch3/NicotinD/commit/7ae7771f14313ea59d66602e55a2d77a03a37ac3)), closes [#446](https://github.com/kevinch3/NicotinD/issues/446)
## [0.1.326](https://github.com/kevinch3/NicotinD/compare/v0.1.325...v0.1.326) (2026-08-09)

### Bug Fixes

* **web:** recover from a coalesced offline/online flip instead of stalling 20s ([#449](https://github.com/kevinch3/NicotinD/issues/449)) ([878a101](https://github.com/kevinch3/NicotinD/commit/878a1010255626db52c33ffef1829ea987c664fc)), closes [#448](https://github.com/kevinch3/NicotinD/issues/448), references [#447](https://github.com/kevinch3/NicotinD/issues/447)
## [0.1.325](https://github.com/kevinch3/NicotinD/compare/v0.1.324...v0.1.325) (2026-08-08)
## [0.1.324](https://github.com/kevinch3/NicotinD/compare/v0.1.323...v0.1.324) (2026-08-08)

### Features

* **web:** the TV surface — five routes, no form controls ([#442](https://github.com/kevinch3/NicotinD/issues/442)) ([0154175](https://github.com/kevinch3/NicotinD/commit/0154175cb6e53cd80b909ca5de94a48fc90ec65e)), references [#436](https://github.com/kevinch3/NicotinD/issues/436) [#438](https://github.com/kevinch3/NicotinD/issues/438) [#436](https://github.com/kevinch3/NicotinD/issues/436) [#387](https://github.com/kevinch3/NicotinD/issues/387) [#438](https://github.com/kevinch3/NicotinD/issues/438)
## [0.1.323](https://github.com/kevinch3/NicotinD/compare/v0.1.322...v0.1.323) (2026-08-08)

### Bug Fixes

* **review:** distinguish fpcalc failure from a fingerprint no-match ([#430](https://github.com/kevinch3/NicotinD/issues/430)) ([52b7bcd](https://github.com/kevinch3/NicotinD/commit/52b7bcd86d8d5644b3f7ff3dc38bc13ac053c5bc)), closes [#414](https://github.com/kevinch3/NicotinD/issues/414)
## [0.1.322](https://github.com/kevinch3/NicotinD/compare/v0.1.321...v0.1.322) (2026-08-08)

### Bug Fixes

* **review:** hold-for-review is inert while acquisition is off + [#411](https://github.com/kevinch3/NicotinD/issues/411) ledger minors ([#427](https://github.com/kevinch3/NicotinD/issues/427)) ([d1000f9](https://github.com/kevinch3/NicotinD/commit/d1000f9b682670f0b22b635839c75c92637ebe95)), closes [#416](https://github.com/kevinch3/NicotinD/issues/416), references [#235](https://github.com/kevinch3/NicotinD/issues/235)
## [0.1.321](https://github.com/kevinch3/NicotinD/compare/v0.1.320...v0.1.321) (2026-08-08)

### Bug Fixes

* **web:** stop the collapsed TV player bleeding its blurred backdrop (refs [#439](https://github.com/kevinch3/NicotinD/issues/439)) ([#440](https://github.com/kevinch3/NicotinD/issues/440)) ([d077edc](https://github.com/kevinch3/NicotinD/commit/d077edca6a4400c2e6e4fa3c5befbc3900b4c0eb)), references [#399](https://github.com/kevinch3/NicotinD/issues/399)
## [0.1.320](https://github.com/kevinch3/NicotinD/compare/v0.1.319...v0.1.320) (2026-08-07)
## [0.1.319](https://github.com/kevinch3/NicotinD/compare/v0.1.318...v0.1.319) (2026-08-07)

### Features

* **library:** discogs artist images + availability-gated auto-fetch option ([#423](https://github.com/kevinch3/NicotinD/issues/423)) ([fdaad71](https://github.com/kevinch3/NicotinD/commit/fdaad71019d74727f7bfd3b3683128de0af92852)), closes [#422](https://github.com/kevinch3/NicotinD/issues/422)
* **review:** apply the MusicBrainz canonical tracklist to the track grid ([#431](https://github.com/kevinch3/NicotinD/issues/431)) ([128e761](https://github.com/kevinch3/NicotinD/commit/128e761d11d7f8984383cb156303fe6492e26edc)), closes [#413](https://github.com/kevinch3/NicotinD/issues/413)

### Bug Fixes

* **devices:** open the paired-devices card by default ([#424](https://github.com/kevinch3/NicotinD/issues/424)) ([f940880](https://github.com/kevinch3/NicotinD/commit/f940880390f57b6d960cdf32e15dd6b29a8aafa7)), closes [#379](https://github.com/kevinch3/NicotinD/issues/379)
* **tv:** D-pad-reachable player notch, self-healing remote playback, Settings scan button ([#435](https://github.com/kevinch3/NicotinD/issues/435)) ([3bf059f](https://github.com/kevinch3/NicotinD/commit/3bf059f7dd0795dbf128e3e8e19135d60bb0e860)), references [#433](https://github.com/kevinch3/NicotinD/issues/433) [#432](https://github.com/kevinch3/NicotinD/issues/432) [#434](https://github.com/kevinch3/NicotinD/issues/434)
* **web:** adopt page-title across browse/detail-tier page headings ([#425](https://github.com/kevinch3/NicotinD/issues/425)) ([e0cd485](https://github.com/kevinch3/NicotinD/commit/e0cd485749f7c788e059e91034908f8dc70775e6)), closes [#385](https://github.com/kevinch3/NicotinD/issues/385)
## [0.1.318](https://github.com/kevinch3/NicotinD/compare/v0.1.317...v0.1.318) (2026-08-06)

### Bug Fixes

* **web:** unify the settings family on admin's max-w-3xl page-shell tier ([#421](https://github.com/kevinch3/NicotinD/issues/421)) ([fae4405](https://github.com/kevinch3/NicotinD/commit/fae440550a8c011931629e66ee51d3449e196522))
## [0.1.317](https://github.com/kevinch3/NicotinD/compare/v0.1.316...v0.1.317) (2026-08-06)

### Bug Fixes

* **api,web:** hold-for-review hardening — bootstrap exemption, admin strand warning, hint wording ([#419](https://github.com/kevinch3/NicotinD/issues/419)) ([e0aa347](https://github.com/kevinch3/NicotinD/commit/e0aa3478942255f038301b3c43a0d88cb6ac64ed)), references [#417](https://github.com/kevinch3/NicotinD/issues/417) [#418](https://github.com/kevinch3/NicotinD/issues/418) [#417](https://github.com/kevinch3/NicotinD/issues/417) [#417](https://github.com/kevinch3/NicotinD/issues/417) [#417](https://github.com/kevinch3/NicotinD/issues/417)
## [0.1.316](https://github.com/kevinch3/NicotinD/compare/v0.1.315...v0.1.316) (2026-08-06)

### Features

* **downloads:** download inbox triage — hold-for-review + multi-source metadata fix ([#412](https://github.com/kevinch3/NicotinD/issues/412)) ([2a7452f](https://github.com/kevinch3/NicotinD/commit/2a7452fecbce06d488ff3c1d54b8acec69b1b0e3)), closes [#411](https://github.com/kevinch3/NicotinD/issues/411), references [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411) [#411](https://github.com/kevinch3/NicotinD/issues/411)
## [0.1.315](https://github.com/kevinch3/NicotinD/compare/v0.1.314...v0.1.315) (2026-08-05)

### Features

* **library:** actionable fragmentation report (refs [#314](https://github.com/kevinch3/NicotinD/issues/314)) ([#410](https://github.com/kevinch3/NicotinD/issues/410)) ([6ffaf9b](https://github.com/kevinch3/NicotinD/commit/6ffaf9b68c40153179beaceccadfe0a87546c51b))
## [0.1.314](https://github.com/kevinch3/NicotinD/compare/v0.1.313...v0.1.314) (2026-08-04)
## [0.1.313](https://github.com/kevinch3/NicotinD/compare/v0.1.312...v0.1.313) (2026-08-04)
## [0.1.312](https://github.com/kevinch3/NicotinD/compare/v0.1.311...v0.1.312) (2026-08-04)

### Features

* **web:** tv queue overlay from the now playing next-up chip (refs [#399](https://github.com/kevinch3/NicotinD/issues/399)) ([#407](https://github.com/kevinch3/NicotinD/issues/407)) ([d76f0c8](https://github.com/kevinch3/NicotinD/commit/d76f0c818d9ebe18992f1cf215e36eb89ae14141)), closes [#389](https://github.com/kevinch3/NicotinD/issues/389), references [#398](https://github.com/kevinch3/NicotinD/issues/398)
## [0.1.311](https://github.com/kevinch3/NicotinD/compare/v0.1.310...v0.1.311) (2026-08-04)
## [0.1.310](https://github.com/kevinch3/NicotinD/compare/v0.1.309...v0.1.310) (2026-08-04)

### Bug Fixes

* **ios:** allow plain-http lan servers via an ats exception (refs [#397](https://github.com/kevinch3/NicotinD/issues/397)) ([#405](https://github.com/kevinch3/NicotinD/issues/405)) ([950d9cf](https://github.com/kevinch3/NicotinD/commit/950d9cf0da91abbf224b123d8ab41c09675e52d8))
## [0.1.309](https://github.com/kevinch3/NicotinD/compare/v0.1.308...v0.1.309) (2026-08-04)

### Features

* **web:** d-pad tail — karaoke overlay, admin duplicates, streaming rows (refs [#396](https://github.com/kevinch3/NicotinD/issues/396)) ([#404](https://github.com/kevinch3/NicotinD/issues/404)) ([f0a3ec1](https://github.com/kevinch3/NicotinD/commit/f0a3ec12ff6277c39ef40129a3eb5f9322f0a6ee)), references [#389](https://github.com/kevinch3/NicotinD/issues/389)
## [0.1.308](https://github.com/kevinch3/NicotinD/compare/v0.1.307...v0.1.308) (2026-08-04)
## [0.1.307](https://github.com/kevinch3/NicotinD/compare/v0.1.306...v0.1.307) (2026-08-04)

### Features

* **mobile:** google tv launcher channel row of newest albums (refs [#395](https://github.com/kevinch3/NicotinD/issues/395)) ([#402](https://github.com/kevinch3/NicotinD/issues/402)) ([86a4146](https://github.com/kevinch3/NicotinD/commit/86a414673394c12ae57b135c7de1de1f59493b36))
* **mobile:** self-update the sideloaded apk from github releases ([#403](https://github.com/kevinch3/NicotinD/issues/403)) ([80d222b](https://github.com/kevinch3/NicotinD/commit/80d222b31af3d741038d955ea637060d39c999a5))
## [0.1.306](https://github.com/kevinch3/NicotinD/compare/v0.1.305...v0.1.306) (2026-08-04)

### Bug Fixes

* **web:** tv polish — albums sort i18n leak + tv device name default ([#401](https://github.com/kevinch3/NicotinD/issues/401)) ([6b9f90d](https://github.com/kevinch3/NicotinD/commit/6b9f90d1a7cacce1d2d081c9fa49b8222d715fe4)), references [#391](https://github.com/kevinch3/NicotinD/issues/391) [#393](https://github.com/kevinch3/NicotinD/issues/393)
## [0.1.305](https://github.com/kevinch3/NicotinD/compare/v0.1.304...v0.1.305) (2026-08-04)

### Bug Fixes

* **web:** heal offline mode on any successful api response ([#372](https://github.com/kevinch3/NicotinD/issues/372)) ([3f73d6e](https://github.com/kevinch3/NicotinD/commit/3f73d6e67f4a6024a68abb6a937253f834ef880d))
## [0.1.304](https://github.com/kevinch3/NicotinD/compare/v0.1.303...v0.1.304) (2026-08-04)

### Features

* **api:** approve-from-phone login requests ([b785e6b](https://github.com/kevinch3/NicotinD/commit/b785e6b1041886910794f9a2b7ed23552b4dcbf0))
* **ci:** ship a TV-flagged NicotinD-TV APK from the release workflow ([#387](https://github.com/kevinch3/NicotinD/issues/387)) ([22a1ccb](https://github.com/kevinch3/NicotinD/commit/22a1ccb76484e057397621ecb8d256cba74b2ea1))
* **mobile:** hardware back closes overlays, then navigates, then exits ([#394](https://github.com/kevinch3/NicotinD/issues/394)) ([89ab128](https://github.com/kevinch3/NicotinD/commit/89ab12894ae104ffe35977639668af824e783fd2))
* **mobile:** tv banner wordmark + optional camera feature ([c5d6c29](https://github.com/kevinch3/NicotinD/commit/c5d6c29b363a914eec16b9590ed6f3bd3d48a793)), references [#388](https://github.com/kevinch3/NicotinD/issues/388)
* **mobile:** tv play next channel + assistant play-from-search plugin ([711adb6](https://github.com/kevinch3/NicotinD/commit/711adb639f349e78eded80e17ccb99ee5ae78327))
* **web:** d-pad find-a-song flow — library tabs, album actions, track rows, menus (refs [#389](https://github.com/kevinch3/NicotinD/issues/389)) ([18a898e](https://github.com/kevinch3/NicotinD/commit/18a898eb5ece00e1ff016eb26d3a222a14d15bf1))
* **web:** dedicated TV player for Now Playing ([#387](https://github.com/kevinch3/NicotinD/issues/387)) ([87c5248](https://github.com/kevinch3/NicotinD/commit/87c5248e13ca156dd1b1e9524104fda3c608a7ae)), references [#372](https://github.com/kevinch3/NicotinD/issues/372) [#393](https://github.com/kevinch3/NicotinD/issues/393) [#394](https://github.com/kevinch3/NicotinD/issues/394)
* **web:** inset TV builds into the overscan safe area ([f4b72f5](https://github.com/kevinch3/NicotinD/commit/f4b72f52c88575d2705ede512c6ac6822bcea6ed)), references [#387](https://github.com/kevinch3/NicotinD/issues/387)
* **web:** tv nav groups mix direct items with child groups (refs [#389](https://github.com/kevinch3/NicotinD/issues/389)) ([4fc0de0](https://github.com/kevinch3/NicotinD/commit/4fc0de065522a89e803aebd4bbfe30389e548f9d))
* **web:** tv now playing — radio, close, and track info reachable by d-pad (refs [#389](https://github.com/kevinch3/NicotinD/issues/389)) ([b9f42f5](https://github.com/kevinch3/NicotinD/commit/b9f42f5144bf6baf3e169154e76653e9d2652276))
* **web:** tv overscan calibration presets in settings ([6b30965](https://github.com/kevinch3/NicotinD/commit/6b3096543becd9936415912e756a4b44680a38f3))
* **web:** tv sign-in via phone approval (qr + code) with approve page ([0b25b75](https://github.com/kevinch3/NicotinD/commit/0b25b757b1337af5ac4e15cd796a532d915111ca))

### Bug Fixes

* **docker:** copy the capacitor-tv-channels manifest for the frozen-lockfile install ([8b7957b](https://github.com/kevinch3/NicotinD/commit/8b7957b32cdf12a5f797f7d9c3fb04b8d15e58e2))
* **mobile:** allow cleartext http + mixed content for self-hosted lan servers (refs [#390](https://github.com/kevinch3/NicotinD/issues/390)) ([d5dce6e](https://github.com/kevinch3/NicotinD/commit/d5dce6e78840fddaa5438d8755f5253d1011cb07))
* **mobile:** list the app on the Android TV launcher ([#388](https://github.com/kevinch3/NicotinD/issues/388)) ([c09e2de](https://github.com/kevinch3/NicotinD/commit/c09e2de0349661255d2c1a8b580f283d2bfa225f))
* **web:** don't hijack ArrowLeft/Right for seek on TV builds ([#387](https://github.com/kevinch3/NicotinD/issues/387)) ([513960c](https://github.com/kevinch3/NicotinD/commit/513960c71b643d531d5032f9f30d2b0bcd7ab181))
## [0.1.303](https://github.com/kevinch3/NicotinD/compare/v0.1.302...v0.1.303) (2026-08-03)

### Bug Fixes

* **web:** admin on page-shell max-w-3xl; strip legacy card-in-card panels (refs [#384](https://github.com/kevinch3/NicotinD/issues/384)) ([9dd19e5](https://github.com/kevinch3/NicotinD/commit/9dd19e50213165937034cb4916529fcf116b64f1))
* **web:** final-review polish — slskd heading alignment + idiom docs/guard notes (refs [#384](https://github.com/kevinch3/NicotinD/issues/384)) ([d2a5953](https://github.com/kevinch3/NicotinD/commit/d2a595388b201001ff24949093c105a46d4d26ad))
* **web:** page-shell idiom utilities + browse-tier wrappers (refs [#384](https://github.com/kevinch3/NicotinD/issues/384)) ([7256c60](https://github.com/kevinch3/NicotinD/commit/7256c60d1f882a86259ddcdba63f91a75dc98a21))
* **web:** radio-landing, playlist-detail, share-view on page-shell (refs [#384](https://github.com/kevinch3/NicotinD/issues/384)) ([cb03be4](https://github.com/kevinch3/NicotinD/commit/cb03be47509bdb7c508da39cc97add890af95581))
* **web:** settings family on page-shell max-w-2xl + page-title/section-title (refs [#384](https://github.com/kevinch3/NicotinD/issues/384)) ([3085e31](https://github.com/kevinch3/NicotinD/commit/3085e31ca000576652ca42d37e3e7590855addf2))
## [0.1.302](https://github.com/kevinch3/NicotinD/compare/v0.1.301...v0.1.302) (2026-08-03)

### Features

* **web:** add PullToRefreshService handler stack ([1f9d8ed](https://github.com/kevinch3/NicotinD/commit/1f9d8edec219b7afe405e77ef1bee85bcf10308b))
* **web:** isCoarsePointer platform helper ([2a40a63](https://github.com/kevinch3/NicotinD/commit/2a40a630c41c566d3c7d76c7820c67e7730bd0ed))
* **web:** layout-hosted pull-to-refresh gesture + indicator ([b713aa9](https://github.com/kevinch3/NicotinD/commit/b713aa9bc36d8e8713c9aeddb2fd1460fc8ba1ee))
* **web:** pointercancel support in createPointerDrag ([1c2ee5d](https://github.com/kevinch3/NicotinD/commit/1c2ee5db20f49d33a89d1eebde53fdf4f69ceddb))
* **web:** pull-to-refresh gesture factory ([f7ee3c8](https://github.com/kevinch3/NicotinD/commit/f7ee3c863e04079d3b40ec1ef5a3d1ec7492021b))
* **web:** pull-to-refresh on detail pages ([10d6f5d](https://github.com/kevinch3/NicotinD/commit/10d6f5df71e545f5bb2b88bee0a6909b2f667996))
* **web:** pull-to-refresh on the acquire page ([1febb20](https://github.com/kevinch3/NicotinD/commit/1febb204f99d54d49d6648102ff78d51ddf79a7d))
* **web:** pull-to-refresh on the downloads feed ([372f49f](https://github.com/kevinch3/NicotinD/commit/372f49fb8ef668fb088afbe125d344b62823747e))
* **web:** pull-to-refresh on the library tabs ([0cbafc2](https://github.com/kevinch3/NicotinD/commit/0cbafc25786435082dc06052b8ef3aa0fddd5a1b))

### Bug Fixes

* **web:** guard synchronous onRefresh throw in pull-to-refresh commit ([7754ba6](https://github.com/kevinch3/NicotinD/commit/7754ba6b12a3bfd0e7436b4ca054d060b9aa5883))
* **web:** opt album-picker overlay out of pull-to-refresh ([f15114e](https://github.com/kevinch3/NicotinD/commit/f15114ebd63c1883d3c1504649cbfa23aa908735))
* **web:** opt nested scrollers out of pull-to-refresh ([ad16abc](https://github.com/kevinch3/NicotinD/commit/ad16abce462694feaa79ff24dfece81fdf6a0361))
## [0.1.301](https://github.com/kevinch3/NicotinD/compare/v0.1.300...v0.1.301) (2026-08-03)

### Features

* **web:** collapse Devices and Agent tokens sections into settings-group cards ([8dcb9cd](https://github.com/kevinch3/NicotinD/commit/8dcb9cd843a30399bc737bffb05b4763d76a844f))
* **web:** collapse Extensions kind sections + plugin cards into settings-group cards ([e5bb614](https://github.com/kevinch3/NicotinD/commit/e5bb6143b595c5b4556375a5e8f15907e88829f0))
* **web:** collapse the Settings page groups into settings-group cards ([b3f2f50](https://github.com/kevinch3/NicotinD/commit/b3f2f50c6ab4353cb81556a4aa9900876c5aa113))
* **web:** generalize admin groups into collapsible settings-group cards ([e96e529](https://github.com/kevinch3/NicotinD/commit/e96e52933ca7ec1742db5252fa59b1e78b51110f))

### Bug Fixes

* **web:** collapse the Link device group by default, no exception ([9046c84](https://github.com/kevinch3/NicotinD/commit/9046c843d87239dc57cae813196e8b7a1c907a5d))
* **web:** match the house redirect shape for the slskd route ([0ea0c6e](https://github.com/kevinch3/NicotinD/commit/0ea0c6e3f1f5c1c10a1038f8533d3b35fc206200))
## [0.1.300](https://github.com/kevinch3/NicotinD/compare/v0.1.299...v0.1.300) (2026-08-03)

### Features

* **web:** add Spotify-like desktop side panel to Now Playing at lg ([5a48be4](https://github.com/kevinch3/NicotinD/commit/5a48be43e61c0be4760d357bdff73902e73aa8d5))

### Bug Fixes

* **web:** bound variable-height modal panels above the bottom chrome ([cea5888](https://github.com/kevinch3/NicotinD/commit/cea5888a9330dc4d026c4db1d6a5166d2576ffb9))
* **web:** hoist Now Playing resize handle so it works on the Lyrics tab ([57ec71c](https://github.com/kevinch3/NicotinD/commit/57ec71c45fda32cff397868ac5a8df6d0cc4842b))
## [0.1.299](https://github.com/kevinch3/NicotinD/compare/v0.1.298...v0.1.299) (2026-08-02)

### Features

* **web:** add mic icon for the Now Playing lyrics tab ([fa3324b](https://github.com/kevinch3/NicotinD/commit/fa3324bfe5d635a9667d8b136a60561166ffdcad))
* **web:** add now-playing-panel-tabs (queue/lyrics tab switcher with badge, dot, D-pad) ([65e349a](https://github.com/kevinch3/NicotinD/commit/65e349af02d319cff7879a5739fec7e1cc26b751))
* **web:** add persisted activePanel signal to now-playing, replacing lyrics toggle ([428866f](https://github.com/kevinch3/NicotinD/commit/428866f0b7ccf90831e132aa73cc42b21f893249))

### Bug Fixes

* **web:** give extracted Now Playing/mini-player children display:contents ([4c575bf](https://github.com/kevinch3/NicotinD/commit/4c575bf3da08ec2527ddc094ce9ad3bbfa8b1c43))
* **web:** register theme-secondary/theme-surface/theme-muted as Tailwind colors ([4f6eb20](https://github.com/kevinch3/NicotinD/commit/4f6eb204c46199b6423e830dab3e795d6fff944b))
* **web:** restore karaoke-fullscreen browse-mode auto-scroll, drop dead formatTime ([4e0c978](https://github.com/kevinch3/NicotinD/commit/4e0c978c853d959ba056554ad981eceeba80bb6b)), references [#lyricsScroll](https://github.com/kevinch3/NicotinD/issues/lyricsScroll)
* **web:** seed lyricsOpen from restored activePanel + fix stale hasLyrics dot ([7559456](https://github.com/kevinch3/NicotinD/commit/7559456678932bcde5ffe39910521bca3eec592d))
* **web:** translate the queue panel's hardcoded "N tracks" label ([a1b8ed5](https://github.com/kevinch3/NicotinD/commit/a1b8ed56fe4f9082f412027eb240b453e80b4417))
## [0.1.298](https://github.com/kevinch3/NicotinD/compare/v0.1.297...v0.1.298) (2026-08-02)

### Features

* **web:** add activity, wrench, and database icon glyphs for Admin groups ([e743f42](https://github.com/kevinch3/NicotinD/commit/e743f42e8448ad410a3848873ad7d3673420de50))
* **web:** add collapsible AdminGroupComponent with per-device persistence ([62e540e](https://github.com/kevinch3/NicotinD/commit/62e540e7734d2b3740a356605cc78c04d5f97414))
* **web:** add i18n keys for the regrouped Admin panel ([63562ab](https://github.com/kevinch3/NicotinD/commit/63562ab3772ccd0cbd81e84ed378db47ca9239b0))
* **web:** regroup Admin panel into 8 collapsible icon-headed groups ([bdcde00](https://github.com/kevinch3/NicotinD/commit/bdcde00c1754d8bbf6e5d2e1ff5d8ded9738768d))

### Bug Fixes

* **e2e:** expand User Management admin group before locating user row ([24a764f](https://github.com/kevinch3/NicotinD/commit/24a764f15660fb749c98c0f39567d3e081c925db))
* **web:** restore Admin page heading and un-trap the error banner ([e593bb7](https://github.com/kevinch3/NicotinD/commit/e593bb782265fb29b1b5adde41547b8d0a02e47a))
## [0.1.297](https://github.com/kevinch3/NicotinD/compare/v0.1.296...v0.1.297) (2026-08-02)

### Features

* **web:** add icon headers to Extensions groups, hide empty Connectivity section ([b3e9e8e](https://github.com/kevinch3/NicotinD/commit/b3e9e8ef6d30814072cad64e00adf405aec42e81))
* **web:** add pluginStatus() unified status derivation ([40d622b](https://github.com/kevinch3/NicotinD/commit/40d622bbc6f40e2592d2a148823ac2d0027a3a4d))
* **web:** add wifi icon glyph for the Extensions Connectivity header ([e12bf82](https://github.com/kevinch3/NicotinD/commit/e12bf82f1d04f6b3e256fd620e25cde97575c993))
* **web:** replace two plugin-card badges with one unified status pill ([4e1f237](https://github.com/kevinch3/NicotinD/commit/4e1f237c10f9701ac9d2a4d4231d21987cee2e5e))

### Bug Fixes

* **web:** plugin status pill no longer mislabels working plugins as needs-config ([fced927](https://github.com/kevinch3/NicotinD/commit/fced9272b322e3b4eca8894697b639b6f4cc876f))
## [0.1.296](https://github.com/kevinch3/NicotinD/compare/v0.1.295...v0.1.296) (2026-08-02)

### Bug Fixes

* **web:** reserve bottom-chrome space in full-screen modal backdrops ([cc6b91e](https://github.com/kevinch3/NicotinD/commit/cc6b91eaf648b921ce179674250116ccbd9386d0)), closes [#367](https://github.com/kevinch3/NicotinD/issues/367)
## [0.1.295](https://github.com/kevinch3/NicotinD/compare/v0.1.294...v0.1.295) (2026-08-02)

### Features

* **web:** add i18n keys for regrouped Settings page ([b13478e](https://github.com/kevinch3/NicotinD/commit/b13478e7f39a367bdb91a471b3867b9e1961ff51))
* **web:** add settings-header and device-type icon glyphs ([5fd7cc4](https://github.com/kevinch3/NicotinD/commit/5fd7cc4a45d489ce8761842b70a83c6ab635ce72))
* **web:** add shared SettingsGroupHeaderComponent ([1c4b34d](https://github.com/kevinch3/NicotinD/commit/1c4b34d0b907d22ab341a9bf5a2e5e47064df3a7))
* **web:** regroup Settings page into 4 cards with uniform icon headers ([b782e0b](https://github.com/kevinch3/NicotinD/commit/b782e0b90e0d811170fe4139f552de12a8c03fc7))

### Bug Fixes

* **web:** register theme-accent as a Tailwind color + cover Advanced-card gate ([815a47f](https://github.com/kevinch3/NicotinD/commit/815a47f01c4a6f04054b09e4a1e2423b5f365235))
## [0.1.294](https://github.com/kevinch3/NicotinD/compare/v0.1.293...v0.1.294) (2026-08-01)

### Bug Fixes

* **web:** fix TV nav perf/desync, ARIA grid conformance, queue remove reachability ([08776cf](https://github.com/kevinch3/NicotinD/commit/08776cf9ff98c74e11b6e8d1a40290e5b8701080)), closes [#357](https://github.com/kevinch3/NicotinD/issues/357) [#358](https://github.com/kevinch3/NicotinD/issues/358) [#359](https://github.com/kevinch3/NicotinD/issues/359) [#356](https://github.com/kevinch3/NicotinD/issues/356), references [#351](https://github.com/kevinch3/NicotinD/issues/351)
* **web:** stop changelog.json regeneration from dirtying the working tree ([927688b](https://github.com/kevinch3/NicotinD/commit/927688b718eae6c4b0024e9bf21f810110308192))
## [0.1.293](https://github.com/kevinch3/NicotinD/compare/v0.1.292...v0.1.293) (2026-08-01)

### Bug Fixes

* **web:** stop changelog.json regeneration from dirtying the working tree ([4e4c9e8](https://github.com/kevinch3/NicotinD/commit/4e4c9e81356ae34a40d4150832ea32d542f781ae))
## [0.1.292](https://github.com/kevinch3/NicotinD/compare/v0.1.291...v0.1.292) (2026-08-01)

### Features

* **e2e:** add a one-command README screenshot refresh ([1ee501f](https://github.com/kevinch3/NicotinD/commit/1ee501f66953229bd455aecc867109174f3e56cc))

### Bug Fixes

* **e2e:** bypass the landing gate in the screenshot harness config ([e7fa465](https://github.com/kevinch3/NicotinD/commit/e7fa465f138b5ff0e75ed11ef96af6a5bbbc65e9)), references [#352](https://github.com/kevinch3/NicotinD/issues/352)
* **e2e:** disambiguate the "Track info" locator in the mobile screenshot flow ([22d4dd2](https://github.com/kevinch3/NicotinD/commit/22d4dd261e1688458f806c8ca659e4b925db54a1)), references [#353](https://github.com/kevinch3/NicotinD/issues/353)
* **e2e:** report spawn errors and skip byte-identical copies in screens:readme ([d240607](https://github.com/kevinch3/NicotinD/commit/d2406074591f447087ceb94358125fb8ebb4eaf3)), references [#354](https://github.com/kevinch3/NicotinD/issues/354)
* **e2e:** use viewport screenshots for README shots, closes duplicate player bar glitch ([0c71325](https://github.com/kevinch3/NicotinD/commit/0c7132554af6f67b91943f0b6eaf68a58d9373cc)), closes [#354](https://github.com/kevinch3/NicotinD/issues/354), references [#354](https://github.com/kevinch3/NicotinD/issues/354)
## [0.1.291](https://github.com/kevinch3/NicotinD/compare/v0.1.290...v0.1.291) (2026-08-01)

### Features

* **web:** add karaoke fullscreen browse-mode state and seek-to-line ([072fa05](https://github.com/kevinch3/NicotinD/commit/072fa059a2ee5b52990348f548287625a450bc54))
* **web:** animate the fullscreen karaoke line change with a slide+crossfade ([aec187d](https://github.com/kevinch3/NicotinD/commit/aec187d79e8a72e628693f3a512a981a721150d0))
* **web:** split fullscreen karaoke into 2-line auto-follow + browse-to-seek views ([bc6b67c](https://github.com/kevinch3/NicotinD/commit/bc6b67c8ed998223a6b9ec1390c8c5c3e0e24704))

### Bug Fixes

* **web:** clean up karaoke browse-idle timer on destroy, test ArrowUp ([7f28b59](https://github.com/kevinch3/NicotinD/commit/7f28b599259eea92fcc1efe7bbfaa6634b10abbb))
* **web:** keyboard/TV-remote entry into karaoke browse mode, fix doc accuracy nits ([863fa2e](https://github.com/kevinch3/NicotinD/commit/863fa2e75b98d1d429ea642d8a00767541c246a4))
* **web:** type getLyrics test stub to accept a populated LyricsDto ([9bd1db9](https://github.com/kevinch3/NicotinD/commit/9bd1db9883fbf8ffdb373cedfb30df1e09e7af2f))
## [0.1.290](https://github.com/kevinch3/NicotinD/compare/v0.1.289...v0.1.290) (2026-08-01)
## [0.1.289](https://github.com/kevinch3/NicotinD/compare/v0.1.288...v0.1.289) (2026-08-01)

### Features

* **mobile:** add Android TV touchscreen manifest fix and a tv build flag ([ce815a0](https://github.com/kevinch3/NicotinD/commit/ce815a054ac420c68a8fc7e7c8a1ed1aab8d1b15))
* **web:** add / shortcut to navigate to the Acquire page ([ea6cb2d](https://github.com/kevinch3/NicotinD/commit/ea6cb2df9597ed52a17d184ab4c9cc1fefd73cc7))
* **web:** add app-wide focus-visible ring, apply D-pad nav to the Now Playing queue ([df5f010](https://github.com/kevinch3/NicotinD/commit/df5f01038f4b85624c5c8b757559e9aae06cd43f))
* **web:** add ArrowLeft/ArrowRight seek shortcut, deferring to D-pad nav groups ([2da4ebf](https://github.com/kevinch3/NicotinD/commit/2da4ebf1e3a039cd9ceb8af0e45f9dff15e3ae8a))
* **web:** add global Space/K play-pause shortcut, D-pad nav on transport controls ([687dccd](https://github.com/kevinch3/NicotinD/commit/687dccd6d28fd2883b00fdf78ceba16a9207b669))
* **web:** add grid-axis D-pad navigation to TvNavGroupDirective ([154e980](https://github.com/kevinch3/NicotinD/commit/154e98056b01d3a0679b4e4e32238929b4cf8b51))
* **web:** add J/L/M/N keyboard shortcuts (prev/next/mute/now-playing) ([d04365d](https://github.com/kevinch3/NicotinD/commit/d04365d87313509190de312d3ee8333f7b1dcd44))
* **web:** add roving-tabindex D-pad navigation directive pair ([6e17310](https://github.com/kevinch3/NicotinD/commit/6e17310dce1640fdca3193843ab39bc939accff3))
* **web:** apply D-pad nav to Admin services grid, log buttons, processing tasks ([2631934](https://github.com/kevinch3/NicotinD/commit/2631934755794fd2cbfc433bd23bb42530cffa48))
* **web:** apply D-pad nav to Admin user-management action buttons ([6cb19f8](https://github.com/kevinch3/NicotinD/commit/6cb19f8dba6616b7774d3d68aa9f24955b24f845))
* **web:** apply D-pad nav to Extensions page plugin cards, excluding config inputs ([4d035b0](https://github.com/kevinch3/NicotinD/commit/4d035b0d0778c32d03138d1a4728c078c41e97f0))
* **web:** apply D-pad nav to Search catalog grid/chips and hunt candidate list ([1322899](https://github.com/kevinch3/NicotinD/commit/1322899d3f9641192616652a3d32fae82272d47d))
* **web:** apply D-pad nav to Settings page grids and action lists ([2d84e3c](https://github.com/kevinch3/NicotinD/commit/2d84e3c3685c87ca2d89a570eb036846465d8064))
* **web:** apply D-pad nav to the devices and agent-tokens revoke lists ([835273f](https://github.com/kevinch3/NicotinD/commit/835273fe7073ec10d0336b328966bf480f580b85))
* **web:** apply grid/vertical D-pad nav to Library and artist-detail card grids ([64843e4](https://github.com/kevinch3/NicotinD/commit/64843e4f8720809ef96d62e052649590cedcaa68))
* **web:** d-pad nav for every track row song list (5 pages, 1 shared fix) ([e6724d8](https://github.com/kevinch3/NicotinD/commit/e6724d8a05098c149e9b64f7abeca62e69a49c76))
* **web:** default remote-control opt-in on for TV builds ([a2568b9](https://github.com/kevinch3/NicotinD/commit/a2568b95a7bf0ea25c685daf003eafbc8b71c260))

### Bug Fixes

* **web:** correct the Admin processing axis and Settings' overwritten role ([5233343](https://github.com/kevinch3/NicotinD/commit/523334378b07129432a29257f2cfc699431fcb16))
* **web:** extract the plugin card into a component so D-pad nav reaches it ([06921b6](https://github.com/kevinch3/NicotinD/commit/06921b6f7a872b0bc428f5387dfb3358b11ba1f6))
* **web:** fix TV nav a11y/cascade bugs from Phase 2 final review ([4c5fca2](https://github.com/kevinch3/NicotinD/commit/4c5fca247b0469e7db5fa383f7409144bcb2df14))
* **web:** guard global shortcuts against modifier chords and focused selects ([962d42a](https://github.com/kevinch3/NicotinD/commit/962d42a4e2c14f2dadace150133941cbd313c1ac))
* **web:** invalidate the TV nav item cache on a pure reorder ([377e723](https://github.com/kevinch3/NicotinD/commit/377e723fbe7fea961cb0a3395003f17ac0ca3e05))
* **web:** preventDefault a recognized D-pad key even at a group boundary ([35117aa](https://github.com/kevinch3/NicotinD/commit/35117aa2b67477a4b3589942246fcaae7c6f9039))
* **web:** register TV nav items via DI, not @ContentChildren ([28a48ff](https://github.com/kevinch3/NicotinD/commit/28a48ff03d42a303ae56772c73eeabe75b4b8663))
* **web:** tidy up discarded subscription, inline activeIndex clamp, add missing K+input test ([a845ea4](https://github.com/kevinch3/NicotinD/commit/a845ea432ff7897dc6774ca7b714a42ecf0a1a53))
* **web:** type the queue test stub so typecheck:spec passes ([41dd6dd](https://github.com/kevinch3/NicotinD/commit/41dd6dd99685fbeb926f8d3ac977ca9eae072cd6))
* **web:** unify TV-defaulted remote-enabled preference across sites ([9df3b57](https://github.com/kevinch3/NicotinD/commit/9df3b57cace80e25649da4bcb40cc2ee264f7e46))
## [0.1.288](https://github.com/kevinch3/NicotinD/compare/v0.1.287...v0.1.288) (2026-07-31)

### Features

* **mcp:** merge_artist destructive tool ([5bdfc4c](https://github.com/kevinch3/NicotinD/commit/5bdfc4ca510412d79c2f56854c50b2ce5c7a5094)), closes [#339](https://github.com/kevinch3/NicotinD/issues/339), references [#232](https://github.com/kevinch3/NicotinD/issues/232)
## [0.1.287](https://github.com/kevinch3/NicotinD/compare/v0.1.286...v0.1.287) (2026-07-31)
## [0.1.286](https://github.com/kevinch3/NicotinD/compare/v0.1.285...v0.1.286) (2026-07-31)
## [0.1.285](https://github.com/kevinch3/NicotinD/compare/v0.1.284...v0.1.285) (2026-07-31)
## [0.1.284](https://github.com/kevinch3/NicotinD/compare/v0.1.283...v0.1.284) (2026-07-31)

### Bug Fixes

* **analysis:** /health healthcheck polling defeats idle-release ([fac87c6](https://github.com/kevinch3/NicotinD/commit/fac87c631974b3f97739874c57a0799436c37a02)), closes [#344](https://github.com/kevinch3/NicotinD/issues/344)
* **library:** record an audit log entry on single-song delete ([200c50a](https://github.com/kevinch3/NicotinD/commit/200c50aeeaee6cd0131ad9e7ea1de02c04a89cdd)), closes [#336](https://github.com/kevinch3/NicotinD/issues/336), references [#232](https://github.com/kevinch3/NicotinD/issues/232)
## [0.1.283](https://github.com/kevinch3/NicotinD/compare/v0.1.282...v0.1.283) (2026-07-31)

### Features

* **i18n:** translate player/now-playing/settings + add stable API error codes ([c72b8c0](https://github.com/kevinch3/NicotinD/commit/c72b8c03fccdae976598e5e282722c481005822b)), closes [#236](https://github.com/kevinch3/NicotinD/issues/236), references [#236](https://github.com/kevinch3/NicotinD/issues/236)
* **mcp:** destructive delete tools + agent-token settings UI ([ff4f244](https://github.com/kevinch3/NicotinD/commit/ff4f2447782b4f11d649eafb1840821b4d57cba7)), closes [#232](https://github.com/kevinch3/NicotinD/issues/232)

### Bug Fixes

* **analysis:** idle-release the GPU model registry ([40e4b0d](https://github.com/kevinch3/NicotinD/commit/40e4b0d92c168e6b07430bbb5ae6a2ac82a41728)), references [#224](https://github.com/kevinch3/NicotinD/issues/224)
## [0.1.282](https://github.com/kevinch3/NicotinD/compare/v0.1.281...v0.1.282) (2026-07-30)

### Bug Fixes

* **mobile:** offline mode is detected and switched automatically, both ways ([3874740](https://github.com/kevinch3/NicotinD/commit/38747405cc7ac1815714e05e4d3b4334ac69e273))
## [0.1.281](https://github.com/kevinch3/NicotinD/compare/v0.1.280...v0.1.281) (2026-07-30)

### Features

* **genre:** listener-facing genre distribution strip + primary-only filter ([d7c322a](https://github.com/kevinch3/NicotinD/commit/d7c322a2aee7937eb0d84d3e5f6464986206d3ee)), closes [#222](https://github.com/kevinch3/NicotinD/issues/222), references [#222](https://github.com/kevinch3/NicotinD/issues/222)
## [0.1.280](https://github.com/kevinch3/NicotinD/compare/v0.1.279...v0.1.280) (2026-07-29)

### Features

* **admin:** surface GPU VRAM used/total in the metric pill ([#224](https://github.com/kevinch3/NicotinD/issues/224)) ([17f1492](https://github.com/kevinch3/NicotinD/commit/17f149200d6806c187ae6b08e926d6a4cfa24f11))
* **enrichment:** popularity/hotness signal per song via ListenBrainz ([#220](https://github.com/kevinch3/NicotinD/issues/220)) ([3c85785](https://github.com/kevinch3/NicotinD/commit/3c85785586c5f43a3849f1e339d009e96843f823))
* **i18n:** translate the Acquire page + complete Spanish parity ([#236](https://github.com/kevinch3/NicotinD/issues/236)) ([6f8331e](https://github.com/kevinch3/NicotinD/commit/6f8331ee7e61b445e26202be615b7eb2f94ef995)), references [#227](https://github.com/kevinch3/NicotinD/issues/227)
* **library:** prune orphaned download provenance rows ([#319](https://github.com/kevinch3/NicotinD/issues/319)) ([0215635](https://github.com/kevinch3/NicotinD/commit/0215635064576fd0df208fee07bfcbe8c426c3b6))
* **mcp:** agent tokens + MCP endpoint for refiner-level curation ([#232](https://github.com/kevinch3/NicotinD/issues/232)) ([5cc58db](https://github.com/kevinch3/NicotinD/commit/5cc58db09f4f27a8f0ed63787a076cedab9198b7))
* **web:** rename Search to Acquire, route /search → /acquire ([#227](https://github.com/kevinch3/NicotinD/issues/227)) ([5ff7541](https://github.com/kevinch3/NicotinD/commit/5ff75411c8c3a8b3d5d7d542a36cc86a9db06cda))

### Bug Fixes

* **library:** album genre = most-common primary, not scan order ([#222](https://github.com/kevinch3/NicotinD/issues/222)) ([f1a25fb](https://github.com/kevinch3/NicotinD/commit/f1a25fb8d6f118e833de8b7f1b132ba1ff9daced))

### Performance

* **enrichment:** drop the 0%-yield MusicBrainz licence lookup ([#329](https://github.com/kevinch3/NicotinD/issues/329)) ([fefc0fc](https://github.com/kevinch3/NicotinD/commit/fefc0fc5ea315a46a206fcf531b8b784c6bb0b92))
* **web:** lazy-load the Sentry SDK, keep startup capture ([#285](https://github.com/kevinch3/NicotinD/issues/285)) ([9cef10b](https://github.com/kevinch3/NicotinD/commit/9cef10bcca3566f6249ecacf822305642776a294))
## [0.1.279](https://github.com/kevinch3/NicotinD/compare/v0.1.278...v0.1.279) (2026-07-29)

### Features

* **admin:** expose the acquisition kill-switch as a UI control ([14165cd](https://github.com/kevinch3/NicotinD/commit/14165cd01849e1d326b4ad56058cb5731b2fe0e3)), references [#235](https://github.com/kevinch3/NicotinD/issues/235) [#235](https://github.com/kevinch3/NicotinD/issues/235)
* **admin:** make the acquisition kill-switch runtime-togglable (issue [#235](https://github.com/kevinch3/NicotinD/issues/235)) ([d8cd59f](https://github.com/kevinch3/NicotinD/commit/d8cd59f3ba73eba785a0721dbaf55245689ead79))
* **admin:** show artist-portrait coverage (issue [#250](https://github.com/kevinch3/NicotinD/issues/250) gap 3) ([2feda63](https://github.com/kevinch3/NicotinD/commit/2feda630f3e7751dfa7920320c63c305838a2701)), references [#274](https://github.com/kevinch3/NicotinD/issues/274) [#314](https://github.com/kevinch3/NicotinD/issues/314)
* **deploy:** build the YouTube PO-token provider under our own GHCR ([b6009aa](https://github.com/kevinch3/NicotinD/commit/b6009aa942c00c25eb3352fa82aaceecb9017fab)), closes [#238](https://github.com/kevinch3/NicotinD/issues/238) [#238](https://github.com/kevinch3/NicotinD/issues/238), references [#289](https://github.com/kevinch3/NicotinD/issues/289)
* **library:** add-photo affordance on the Artists grid (issue [#250](https://github.com/kevinch3/NicotinD/issues/250) gap 4) ([6c643cc](https://github.com/kevinch3/NicotinD/commit/6c643cc6b52f33352c715cc68d34319fde03660f)), references [#273](https://github.com/kevinch3/NicotinD/issues/273)

### Bug Fixes

* **library:** make the fragment reporter agree with the curator on track counts ([073950f](https://github.com/kevinch3/NicotinD/commit/073950fcc14c7785102d848f63573fc68bb6d6c7)), references [#301](https://github.com/kevinch3/NicotinD/issues/301) [#315](https://github.com/kevinch3/NicotinD/issues/315) [#315](https://github.com/kevinch3/NicotinD/issues/315) [#314](https://github.com/kevinch3/NicotinD/issues/314) [#314](https://github.com/kevinch3/NicotinD/issues/314)
* **storage:** prune orphaned scan_cache rows, recover stranded provenance ([81113f3](https://github.com/kevinch3/NicotinD/commit/81113f3a8e03e060535322b77ffb5713681263ea)), closes [#313](https://github.com/kevinch3/NicotinD/issues/313), references [#259](https://github.com/kevinch3/NicotinD/issues/259) [#319](https://github.com/kevinch3/NicotinD/issues/319)
* **streaming:** stop re-running a doomed transcode on every play ([64fc4a3](https://github.com/kevinch3/NicotinD/commit/64fc4a30186cf0c3bad77749a74fba21f1bc8ad1)), closes [#317](https://github.com/kevinch3/NicotinD/issues/317)
* **test:** stub the artistImages slice in the review route harness ([2095b9f](https://github.com/kevinch3/NicotinD/commit/2095b9f82afa654e97f71acc514ebf01a8719ab3)), references [#250](https://github.com/kevinch3/NicotinD/issues/250)
## [0.1.278](https://github.com/kevinch3/NicotinD/compare/v0.1.277...v0.1.278) (2026-07-28)

### Bug Fixes

* **library:** don't let a catalog "single" outrank an 18-track folder ([#315](https://github.com/kevinch3/NicotinD/issues/315)) ([30c5a76](https://github.com/kevinch3/NicotinD/commit/30c5a762684cbc751edd7f46cece743177559102)), references [#301](https://github.com/kevinch3/NicotinD/issues/301)
## [0.1.277](https://github.com/kevinch3/NicotinD/compare/v0.1.276...v0.1.277) (2026-07-27)

### Features

* **artists:** on-demand + bulk artist-portrait fill ([#250](https://github.com/kevinch3/NicotinD/issues/250)) ([925646c](https://github.com/kevinch3/NicotinD/commit/925646c6ad0f8ad9a20cb6d13fd934fa138966cc)), references [#281](https://github.com/kevinch3/NicotinD/issues/281)
* **deploy:** streaming-only compose profile + hide Extensions acquisition ([#235](https://github.com/kevinch3/NicotinD/issues/235)) ([559410f](https://github.com/kevinch3/NicotinD/commit/559410f185a0055de8e0b1a579a9bd59c0e1e09a))
* **genre:** before/after view for artist genre reclassification ([#222](https://github.com/kevinch3/NicotinD/issues/222)) ([fa0ffc6](https://github.com/kevinch3/NicotinD/commit/fa0ffc6e326d99c8f3bf881fa852a3a17850cc56)), references [#260](https://github.com/kevinch3/NicotinD/issues/260)
* **i18n:** runtime JSON translation foundation + login surface ([#236](https://github.com/kevinch3/NicotinD/issues/236)) ([634e667](https://github.com/kevinch3/NicotinD/commit/634e6678a992d592336d15cdbbd001651b62a6bc)), references [#256](https://github.com/kevinch3/NicotinD/issues/256)
* **i18n:** translate the app shell — both navs + offline banner ([#236](https://github.com/kevinch3/NicotinD/issues/236)) ([f4a2ea5](https://github.com/kevinch3/NicotinD/commit/f4a2ea5a0ff3e543b1e101aba15b7b0c18f25787)), references [#293](https://github.com/kevinch3/NicotinD/issues/293)
* **i18n:** translate the home page vibe presets + headings ([#236](https://github.com/kevinch3/NicotinD/issues/236)) ([4d654a7](https://github.com/kevinch3/NicotinD/commit/4d654a70e5dc59c387eac7c8fd131785b4df11d2)), references [#295](https://github.com/kevinch3/NicotinD/issues/295)
* **i18n:** translate the library tabs + sort options ([#236](https://github.com/kevinch3/NicotinD/issues/236)) ([d646d12](https://github.com/kevinch3/NicotinD/commit/d646d12f01ea70c1333cf89054cc10d9deabce40)), references [#294](https://github.com/kevinch3/NicotinD/issues/294)
* **processing:** yield the window while the shared GPU is busy ([#224](https://github.com/kevinch3/NicotinD/issues/224)) ([94b2e08](https://github.com/kevinch3/NicotinD/commit/94b2e0847b4923567ffb59e70c286b0a68a0a449))
* **storage:** evict orphaned cover-cache files on a grace period ([#311](https://github.com/kevinch3/NicotinD/issues/311)) ([698b670](https://github.com/kevinch3/NicotinD/commit/698b670f636683ee53c94656e61d979f45a101af)), references [#259](https://github.com/kevinch3/NicotinD/issues/259)

### Bug Fixes

* **acquisition:** rescue organized items whose path differs only by accents ([81a8200](https://github.com/kevinch3/NicotinD/commit/81a8200738917b2dbb97dfce24998b5f9f931336)), references [#262](https://github.com/kevinch3/NicotinD/issues/262)
* **artists:** carry curation across an identity fix ([#305](https://github.com/kevinch3/NicotinD/issues/305)) ([88b12f9](https://github.com/kevinch3/NicotinD/commit/88b12f9df814c889dd2679816888102facaf5403))
* **build:** collapse the duplicate typecheck script from the [#278](https://github.com/kevinch3/NicotinD/issues/278) merge ([07c2731](https://github.com/kevinch3/NicotinD/commit/07c2731fd628fd4f97ca6c44a4140ac0622d28b8))
* **e2e:** build web before the suite so it can't test a stale bundle ([#253](https://github.com/kevinch3/NicotinD/issues/253)) ([40948ca](https://github.com/kevinch3/NicotinD/commit/40948ca63a8ce7e673792ba21a05294937e50cea))
* **playlists:** carry membership across a song-id change on prune ([919d069](https://github.com/kevinch3/NicotinD/commit/919d06984e847a6d09df756ec9aa7c416aacd82d))
* **scripts:** check-fragments never ran in Docker (expandHome returned '') ([e71049d](https://github.com/kevinch3/NicotinD/commit/e71049de2ec0784e094d5c671317dddce750e07d))
## [0.1.276](https://github.com/kevinch3/NicotinD/compare/v0.1.275...v0.1.276) (2026-07-27)

### Features

* **db:** prune orphaned per-song side-table rows on a grace period ([#259](https://github.com/kevinch3/NicotinD/issues/259)) ([16c03ed](https://github.com/kevinch3/NicotinD/commit/16c03ed3b5b3086a4278f3bc925c3b28eb1589a0))
## [0.1.275](https://github.com/kevinch3/NicotinD/compare/v0.1.274...v0.1.275) (2026-07-27)

### Bug Fixes

* **hunt:** rank a whole-discography dump below the album folder ([#271](https://github.com/kevinch3/NicotinD/issues/271)) ([fe420d4](https://github.com/kevinch3/NicotinD/commit/fe420d40bedf845dfa2e89d7bdfa0f0b113bc306)), references [#262](https://github.com/kevinch3/NicotinD/issues/262)
## [0.1.274](https://github.com/kevinch3/NicotinD/compare/v0.1.273...v0.1.274) (2026-07-26)

### Bug Fixes

* **acquisition:** close the six open download/cover bugs ([#258](https://github.com/kevinch3/NicotinD/issues/258) [#261](https://github.com/kevinch3/NicotinD/issues/261) [#262](https://github.com/kevinch3/NicotinD/issues/262) [#263](https://github.com/kevinch3/NicotinD/issues/263) [#264](https://github.com/kevinch3/NicotinD/issues/264) [#265](https://github.com/kevinch3/NicotinD/issues/265)) ([fab2a91](https://github.com/kevinch3/NicotinD/commit/fab2a9101dc20ac1cc261f48d12106ffa46c80b0))
## [0.1.273](https://github.com/kevinch3/NicotinD/compare/v0.1.272...v0.1.273) (2026-07-26)

### Bug Fixes

* **test:** type-check the web specs and repair 30 accumulated type errors ([c65d2ac](https://github.com/kevinch3/NicotinD/commit/c65d2acce0bbabd1708d9be71db5507fd3527429))
## [0.1.272](https://github.com/kevinch3/NicotinD/compare/v0.1.271...v0.1.272) (2026-07-26)

### Bug Fixes

* **player:** bound the false-ended recovery loop + salvage [#243](https://github.com/kevinch3/NicotinD/issues/243)/[#244](https://github.com/kevinch3/NicotinD/issues/244) deltas ([245aa4e](https://github.com/kevinch3/NicotinD/commit/245aa4e47f30b1a75496b586173a600dd1aef670)), references [#221](https://github.com/kevinch3/NicotinD/issues/221) [#224](https://github.com/kevinch3/NicotinD/issues/224) [#233](https://github.com/kevinch3/NicotinD/issues/233) [#234](https://github.com/kevinch3/NicotinD/issues/234) [#233](https://github.com/kevinch3/NicotinD/issues/233) [#224](https://github.com/kevinch3/NicotinD/issues/224)
## [0.1.271](https://github.com/kevinch3/NicotinD/compare/v0.1.270...v0.1.271) (2026-07-26)

### Bug Fixes

* **genre:** let the curator choose whether an artist genre fix appends or replaces ([27d5a85](https://github.com/kevinch3/NicotinD/commit/27d5a8584b5221eea5df7824a243a322452e9dc4)), closes [#260](https://github.com/kevinch3/NicotinD/issues/260)
## [0.1.270](https://github.com/kevinch3/NicotinD/compare/v0.1.269...v0.1.270) (2026-07-26)

### Features

* **admin:** expose the compute throttle + analysis sidecar status ([#224](https://github.com/kevinch3/NicotinD/issues/224)) ([6bea80e](https://github.com/kevinch3/NicotinD/commit/6bea80e7fb92e99d6fa51c4a1cf6572969470eb8))
* **genre:** radar visualization of an artist's genre spread ([#222](https://github.com/kevinch3/NicotinD/issues/222)) ([90e9c1d](https://github.com/kevinch3/NicotinD/commit/90e9c1d02c7d4f216257185c76957e7a87cdd96c))

### Bug Fixes

* **genre-radar:** make slices an optional input, not a required one ([0861995](https://github.com/kevinch3/NicotinD/commit/0861995ada3de60042b7c25b7df8e243a200bab7))
* **test:** mock the genre-distribution fetch in the modal spec ([ff0c69f](https://github.com/kevinch3/NicotinD/commit/ff0c69f8845cdd348e6dd55945ed048a2e82fd0f))
## [0.1.269](https://github.com/kevinch3/NicotinD/compare/v0.1.268...v0.1.269) (2026-07-26)

### Features

* **admin:** portable configuration export/import ([#221](https://github.com/kevinch3/NicotinD/issues/221)) ([eeff5f7](https://github.com/kevinch3/NicotinD/commit/eeff5f7854bb02b0a88544d488480f007492117a))

### Bug Fixes

* **player:** a track click replaces the queue it belongs to ([#233](https://github.com/kevinch3/NicotinD/issues/233)) ([37ab44c](https://github.com/kevinch3/NicotinD/commit/37ab44c64be801f78feadfcdc77716bcc376c4b1))
## [0.1.268](https://github.com/kevinch3/NicotinD/compare/v0.1.267...v0.1.268) (2026-07-26)

### Bug Fixes

* **discography:** name-only Lidarr corroboration, no link regressions ([#212](https://github.com/kevinch3/NicotinD/issues/212)) ([880edeb](https://github.com/kevinch3/NicotinD/commit/880edeb93a6af5e57784f06c88cb33165c9fa1f8)), references [211/#217](https://github.com/kevinch3/NicotinD/issues/217)
* **discography:** refuse to provision uncorroborated Lidarr artists ([#212](https://github.com/kevinch3/NicotinD/issues/212)) ([dbd00a0](https://github.com/kevinch3/NicotinD/commit/dbd00a0dff32cb79625058ac4e480ae107406999)), references [211/#217](https://github.com/kevinch3/NicotinD/issues/217)
## [0.1.267](https://github.com/kevinch3/NicotinD/compare/v0.1.266...v0.1.267) (2026-07-26)

### Bug Fixes

* **player:** close false-ended guard gap for tracks with unknown duration ([8a6c84b](https://github.com/kevinch3/NicotinD/commit/8a6c84b2981060ee09022c4420f95014b5ed4ae6)), references [#234](https://github.com/kevinch3/NicotinD/issues/234)
## [0.1.266](https://github.com/kevinch3/NicotinD/compare/v0.1.265...v0.1.266) (2026-07-26)

### Features

* **library:** like button + liked songs playlist; auto-playlist controls ([eaa7d30](https://github.com/kevinch3/NicotinD/commit/eaa7d30677a22a5939f3a68a6b5db96d53f6297d)), closes [#225](https://github.com/kevinch3/NicotinD/issues/225) [#228](https://github.com/kevinch3/NicotinD/issues/228), references [#225](https://github.com/kevinch3/NicotinD/issues/225) [#228](https://github.com/kevinch3/NicotinD/issues/228)
## [0.1.265](https://github.com/kevinch3/NicotinD/compare/v0.1.264...v0.1.265) (2026-07-26)

### Features

* **acquisition:** kill-switch ([#235](https://github.com/kevinch3/NicotinD/issues/235)), acquisition-only Search ([#227](https://github.com/kevinch3/NicotinD/issues/227)), direct-grab fix ([#223](https://github.com/kevinch3/NicotinD/issues/223)) ([4094cf9](https://github.com/kevinch3/NicotinD/commit/4094cf9d191abb4f5059e4ed83684c881711d033))
## [0.1.264](https://github.com/kevinch3/NicotinD/compare/v0.1.263...v0.1.264) (2026-07-26)

### Features

* **share:** artist shares, logged-in redirect, and post-login return URL ([57f98b8](https://github.com/kevinch3/NicotinD/commit/57f98b8b446451605942ea352cccc7f1cba4b11f))
## [0.1.263](https://github.com/kevinch3/NicotinD/compare/v0.1.262...v0.1.263) (2026-07-26)

### Features

* **db:** generalized library_external_ids cache for non-MB provider ids ([#194](https://github.com/kevinch3/NicotinD/issues/194)) ([9266132](https://github.com/kevinch3/NicotinD/commit/9266132a12e129e519ba1d364a78bdc631476216))
* **genre:** album-scoped Discogs genre enrichment task (closes [#194](https://github.com/kevinch3/NicotinD/issues/194)) ([82517b9](https://github.com/kevinch3/NicotinD/commit/82517b92cbaa443cdee1156ca097ed371b3bae9d)), references [#187](https://github.com/kevinch3/NicotinD/issues/187)
* **genre:** map Discogs top-level vocab before splitGenres ([#194](https://github.com/kevinch3/NicotinD/issues/194)) ([e81039c](https://github.com/kevinch3/NicotinD/commit/e81039cf525449486e6164419552d01a0c1f59d4))

### Bug Fixes

* **discogs:** map top-level genres before returning them ([#194](https://github.com/kevinch3/NicotinD/issues/194)) ([e4c3783](https://github.com/kevinch3/NicotinD/commit/e4c37831b32673ecadc8abf2f0b3be9026674a17))
* **scripts:** measure-discogs-coverage opens nicotind.db not library.db ([bf094d0](https://github.com/kevinch3/NicotinD/commit/bf094d0cff28b8c80e948fa02af7c80c88a93f10)), references [#191](https://github.com/kevinch3/NicotinD/issues/191) [#191](https://github.com/kevinch3/NicotinD/issues/191)
## [0.1.262](https://github.com/kevinch3/NicotinD/compare/v0.1.261...v0.1.262) (2026-07-26)

### Bug Fixes

* **web:** invalidate cached artists/genres lists after library mutations ([7e7e549](https://github.com/kevinch3/NicotinD/commit/7e7e549c1eab66bf2924766eab5059868079d507)), references [#237](https://github.com/kevinch3/NicotinD/issues/237) [#210](https://github.com/kevinch3/NicotinD/issues/210)
## [0.1.261](https://github.com/kevinch3/NicotinD/compare/v0.1.260...v0.1.261) (2026-07-25)

### Features

* **scanner:** segment delimiter-less artist mashes ([#212](https://github.com/kevinch3/NicotinD/issues/212)) ([bf86e2a](https://github.com/kevinch3/NicotinD/commit/bf86e2a3aa9a1187446ca0058418d0fd5e89b7e4)), closes [#217](https://github.com/kevinch3/NicotinD/issues/217) [#216](https://github.com/kevinch3/NicotinD/issues/216), references [211/#217](https://github.com/kevinch3/NicotinD/issues/217) [#220](https://github.com/kevinch3/NicotinD/issues/220)
## [0.1.260](https://github.com/kevinch3/NicotinD/compare/v0.1.259...v0.1.260) (2026-07-25)

### Bug Fixes

* **bio:** handle Discogs [a=Name] refs + [b]/[i] tags in artist bios ([4b4a681](https://github.com/kevinch3/NicotinD/commit/4b4a68180c5702a07e76a5ff281bbcb87ccf3c1c)), references [#213](https://github.com/kevinch3/NicotinD/issues/213) [#213](https://github.com/kevinch3/NicotinD/issues/213)
## [0.1.259](https://github.com/kevinch3/NicotinD/compare/v0.1.258...v0.1.259) (2026-07-25)

### Bug Fixes

* **deploy:** decouple analysis GPU opt-in into docker-compose.gpu.yml overlay ([18a4e84](https://github.com/kevinch3/NicotinD/commit/18a4e848fba00546091505939f71f8e1ebb01fbc))
## [0.1.258](https://github.com/kevinch3/NicotinD/compare/v0.1.257...v0.1.258) (2026-07-25)

### Bug Fixes

* **deploy:** pin bgutil-provider + analysis to runtime: runc ([4944270](https://github.com/kevinch3/NicotinD/commit/494427093d9145ed357c3c3eececb11e63d3b684))
## [0.1.257](https://github.com/kevinch3/NicotinD/compare/v0.1.256...v0.1.257) (2026-07-25)

### Bug Fixes

* **api:** apply integrity check to ingest-time Opus transcode ([51478be](https://github.com/kevinch3/NicotinD/commit/51478be0dd90d517d67ceb7ddce26e873d4bbee6))
* **api:** validate transcode cache integrity ([b15161c](https://github.com/kevinch3/NicotinD/commit/b15161cb59cf5854447fa2fd5ed86e94a820cdc4))
* **web:** defend against premature track-end on transcoded playback ([6e07777](https://github.com/kevinch3/NicotinD/commit/6e07777b5288851c584db2ff616273c2f73af6b3))
## [0.1.256](https://github.com/kevinch3/NicotinD/compare/v0.1.255...v0.1.256) (2026-07-24)

### Bug Fixes

* **library:** widen Lidarr MBID resolution for canonical-name drift (issue [#211](https://github.com/kevinch3/NicotinD/issues/211)) ([bf617ec](https://github.com/kevinch3/NicotinD/commit/bf617eca643ea879d0e7508f97bfc4f81e3c24ed)), references [#1](https://github.com/kevinch3/NicotinD/issues/1)
## [0.1.255](https://github.com/kevinch3/NicotinD/compare/v0.1.254...v0.1.255) (2026-07-24)

### Features

* **web:** artist bio polish — auto-fetch, clean markup, Sources, overflow-based show-more ([a5d350e](https://github.com/kevinch3/NicotinD/commit/a5d350e0e958e02ce72e692636b654da4392f9aa)), closes [#213](https://github.com/kevinch3/NicotinD/issues/213), references [#195](https://github.com/kevinch3/NicotinD/issues/195) [#209](https://github.com/kevinch3/NicotinD/issues/209)
## [0.1.254](https://github.com/kevinch3/NicotinD/compare/v0.1.253...v0.1.254) (2026-07-24)

### Bug Fixes

* **web:** invalidate library reads on artist-genre save/clear ([#210](https://github.com/kevinch3/NicotinD/issues/210)) ([aafb074](https://github.com/kevinch3/NicotinD/commit/aafb0741ce8fa740005a52ec071eb7e2644cbb04)), closes [#209](https://github.com/kevinch3/NicotinD/issues/209)
## [0.1.253](https://github.com/kevinch3/NicotinD/compare/v0.1.252...v0.1.253) (2026-07-24)

### Bug Fixes

* **library:** resolve MBID via Lidarr in interactive artist-info refresh ([a9d0840](https://github.com/kevinch3/NicotinD/commit/a9d084014c8e07cd344d7f38132910b219cf9700))
* **web:** reflect artist rename/merge/split and land on the resulting artist ([2efd2f8](https://github.com/kevinch3/NicotinD/commit/2efd2f8ffefdd3be17dc6176a79d4a6644fabb27))
## [0.1.252](https://github.com/kevinch3/NicotinD/compare/v0.1.251...v0.1.252) (2026-07-24)

### Bug Fixes

* **library:** resolve artist MBIDs via Lidarr fallback for artist-info ([#207](https://github.com/kevinch3/NicotinD/issues/207)) ([994b0ee](https://github.com/kevinch3/NicotinD/commit/994b0eeb77ac98d129b9d8710d493a3f5406c4bd))
## [0.1.251](https://github.com/kevinch3/NicotinD/compare/v0.1.250...v0.1.251) (2026-07-24)

### Features

* **discogs:** add mapArtistInfo pure parser ([3005f1c](https://github.com/kevinch3/NicotinD/commit/3005f1c22a8cf21bdfd2bd5662c0923461b05641))
* **discogs:** wire MBID-first artist resolution via MusicBrainz ([a861735](https://github.com/kevinch3/NicotinD/commit/a86173596788b81a7b900c5c6c7dba5d0cef9a99))
* **discogs:** wire the artist-info capability ([f089737](https://github.com/kevinch3/NicotinD/commit/f089737caef6e55a4d069788186a2e996479f334)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)
* **library:** add artist bio attach + refresh-info + manual-edit routes ([013560a](https://github.com/kevinch3/NicotinD/commit/013560acdad082b229d1d6bbc4e48c134d88283e)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)
* **library:** add artist-info enrichment task ([810cca1](https://github.com/kevinch3/NicotinD/commit/810cca1f3471e5f4b33777ceccfd5b6f4d0cd147)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)
* **library:** add library_artist_meta table + store ([2e1e8e0](https://github.com/kevinch3/NicotinD/commit/2e1e8e001502e94abac5c8d4613abe51e8769c73)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)
* **library:** wire artist-info lookup into the processing scheduler ([cceb0d9](https://github.com/kevinch3/NicotinD/commit/cceb0d9ed0a4126b3d72670eb26425829df4f54a))
* **musicbrainz:** add getArtistDiscogsUrl via artist url-rels ([41b6448](https://github.com/kevinch3/NicotinD/commit/41b6448523114bf96b88f8b281a9a08756d9ab9c)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)
* **plugins:** add artist-info metadata capability contract ([f0db680](https://github.com/kevinch3/NicotinD/commit/f0db68017144003e81f8c491407c687822b76867))
* **web:** add artist-info API service methods + shared type ([7ff55c5](https://github.com/kevinch3/NicotinD/commit/7ff55c5e580ee69362b06178bfd5e54a4033bf5a))
* **web:** show artist bio + links on the artist page ([a7c5a29](https://github.com/kevinch3/NicotinD/commit/a7c5a2959988a1700107be65a0ae8de3f54a0bbe)), references [#195](https://github.com/kevinch3/NicotinD/issues/195)

### Bug Fixes

* **library:** return 502 on transient discogs artist-info failure ([cc3cee2](https://github.com/kevinch3/NicotinD/commit/cc3cee23f8cb448e9410ed66e4f6379acb956d72))
## [0.1.250](https://github.com/kevinch3/NicotinD/compare/v0.1.249...v0.1.250) (2026-07-24)

### Bug Fixes

* **library:** confidence-gate key detection (issue [#187](https://github.com/kevinch3/NicotinD/issues/187) B5) ([b1e60a5](https://github.com/kevinch3/NicotinD/commit/b1e60a5cbf173e3be1c3594fd6e67795bda76bd3))
* **radio:** filter-radio genre-blindness in seedCentroid (issue [#187](https://github.com/kevinch3/NicotinD/issues/187) B4) ([12a46c0](https://github.com/kevinch3/NicotinD/commit/12a46c0910ada1dcb28987cbf67aaa96a6d77be4))
* **radio:** re-measure and raise the genre scoring weight (issue [#187](https://github.com/kevinch3/NicotinD/issues/187) B3) ([7157b2b](https://github.com/kevinch3/NicotinD/commit/7157b2b472a47c9329f598aa8638e9bb5a4fa543)), references [#186](https://github.com/kevinch3/NicotinD/issues/186)
## [0.1.249](https://github.com/kevinch3/NicotinD/compare/v0.1.248...v0.1.249) (2026-07-23)

### Features

* **library:** add genre-audio fallback task (issue [#187](https://github.com/kevinch3/NicotinD/issues/187) A2) ([2b31810](https://github.com/kevinch3/NicotinD/commit/2b31810c0710d769301442b2a133612f11e94be2)), references [#202](https://github.com/kevinch3/NicotinD/issues/202)
## [0.1.248](https://github.com/kevinch3/NicotinD/compare/v0.1.247...v0.1.248) (2026-07-23)

### Features

* **analysis:** add genre_discogs400 classification head ([ada5d16](https://github.com/kevinch3/NicotinD/commit/ada5d16981737c8d13200324cc5bd2201952a756)), references [#187](https://github.com/kevinch3/NicotinD/issues/187)
## [0.1.247](https://github.com/kevinch3/NicotinD/compare/v0.1.246...v0.1.247) (2026-07-23)

### Features

* **playlists:** add song autocomplete + playlist proposals endpoints ([de6b45a](https://github.com/kevinch3/NicotinD/commit/de6b45aaf7a21bac3ec9cc2a9c184fcbda1f7dc8))
* **playlists:** add song picker + suggested-songs list to playlist detail ([b4197e4](https://github.com/kevinch3/NicotinD/commit/b4197e4f6514ec73d253e2428e120df2d9dc3e4e))
* **playlists:** merge playlist list into one + remove generate-from-favorites ([3482782](https://github.com/kevinch3/NicotinD/commit/348278270ee8dd43144d3b3289c1af18815789a8))

### Bug Fixes

* **playlists:** rank autocomplete results before slicing ([49ef6c1](https://github.com/kevinch3/NicotinD/commit/49ef6c168816bf3e5ea86463ce677da982626373))
## [0.1.246](https://github.com/kevinch3/NicotinD/compare/v0.1.245...v0.1.246) (2026-07-23)

### Bug Fixes

* **discogs:** don't fail the whole config save on a blank cacheTtlDays ([4f07a15](https://github.com/kevinch3/NicotinD/commit/4f07a15d05eba583b6b02cc8a09422ffc85b18a9))
* **library:** rescan slskd shares after deleting library files ([bf89744](https://github.com/kevinch3/NicotinD/commit/bf8974479f5a1e701a9a43597f85554efffbc507))
* **spotify:** stop artist-image enrichment from calling Spotify while the plugin is disabled ([00ae98a](https://github.com/kevinch3/NicotinD/commit/00ae98ab355514633ad5159d860f46e830e8c244))
## [0.1.245](https://github.com/kevinch3/NicotinD/compare/v0.1.244...v0.1.245) (2026-07-23)

### Features

* **plugins:** Discogs metadata plugin shell — manifest, client, auth, rate limiting ([2ec9849](https://github.com/kevinch3/NicotinD/commit/2ec9849f8f52365d10f71be2f5d3378b0e1f4fb7)), references [#191](https://github.com/kevinch3/NicotinD/issues/191) [#187](https://github.com/kevinch3/NicotinD/issues/187) [#193](https://github.com/kevinch3/NicotinD/issues/193)
## [0.1.244](https://github.com/kevinch3/NicotinD/compare/v0.1.243...v0.1.244) (2026-07-23)

### Features

* **library:** override-capable genre write path + trusted-metadata genre ([238b742](https://github.com/kevinch3/NicotinD/commit/238b74240414395804fc17992e5fc6aff4f8b5b4)), references [#187](https://github.com/kevinch3/NicotinD/issues/187)

### Bug Fixes

* **plugins:** render metadata extensions in the Extensions UI ([13c920f](https://github.com/kevinch3/NicotinD/commit/13c920f36c81d4da0996bf808831117a2ab3a961)), references [#190](https://github.com/kevinch3/NicotinD/issues/190)
* **plugins:** wire the registry into spotdl so it forwards Spotify credentials ([01049b0](https://github.com/kevinch3/NicotinD/commit/01049b037f9750c3da7aa998ac71ee7a70d9afb8)), references [#190](https://github.com/kevinch3/NicotinD/issues/190)
* **web:** improve mobile nav contrast, sign-in rhythm, and home chip hover ([9dee81f](https://github.com/kevinch3/NicotinD/commit/9dee81f48da8c97959a8791b2ce80cbb47a99e49))
## [0.1.243](https://github.com/kevinch3/NicotinD/compare/v0.1.242...v0.1.243) (2026-07-23)

### Bug Fixes

* **radio:** split mashed genre tags and stop rewarding missing genre ([ecc50b2](https://github.com/kevinch3/NicotinD/commit/ecc50b2a4766102d980de26000478dab9f317708)), references [#184](https://github.com/kevinch3/NicotinD/issues/184) [#185](https://github.com/kevinch3/NicotinD/issues/185)
## [0.1.242](https://github.com/kevinch3/NicotinD/compare/v0.1.241...v0.1.242) (2026-07-22)

### Features

* **radio:** developer diagnostic dump + explainSimilarity breakdown ([72210c0](https://github.com/kevinch3/NicotinD/commit/72210c0b7f8ea35d8e39173ce9553884b5b2ae08))
## [0.1.241](https://github.com/kevinch3/NicotinD/compare/v0.1.240...v0.1.241) (2026-07-22)
## [0.1.240](https://github.com/kevinch3/NicotinD/compare/v0.1.239...v0.1.240) (2026-07-22)

### Features

* **feedback:** capture album-hunt recognition feedback → replayable TDD fixtures ([65d2caf](https://github.com/kevinch3/NicotinD/commit/65d2caf1c6a08ee5684a088a0055b9136519af9c)), references [#1](https://github.com/kevinch3/NicotinD/issues/1)
## [0.1.239](https://github.com/kevinch3/NicotinD/compare/v0.1.238...v0.1.239) (2026-07-22)
## [0.1.238](https://github.com/kevinch3/NicotinD/compare/v0.1.237...v0.1.238) (2026-07-22)

### Features

* **library:** album/compilation licence rollup (entirely-Public-Domain) ([5f20492](https://github.com/kevinch3/NicotinD/commit/5f20492612a8fe3c2f1688d124fd20087359e14d))
* **library:** music licence/rights per track (set, auto-retrieve, filter) ([b0de7e5](https://github.com/kevinch3/NicotinD/commit/b0de7e52158c658d27887445c402b22a24f0725c))
## [0.1.237](https://github.com/kevinch3/NicotinD/compare/v0.1.236...v0.1.237) (2026-07-22)

### Bug Fixes

* **desktop:** pin executableName to fix electron-builder 26 Linux packaging failure ([ea5e63d](https://github.com/kevinch3/NicotinD/commit/ea5e63db6adefbb7de255ad7d36d4d2355febd44))
## [0.1.236](https://github.com/kevinch3/NicotinD/compare/v0.1.235...v0.1.236) (2026-07-22)

### Features

* **admin:** consolidate admin telemetry into one polled resource ([8b62e93](https://github.com/kevinch3/NicotinD/commit/8b62e93556c607580b7d7d6a74445987e7f7f416))
## [0.1.235](https://github.com/kevinch3/NicotinD/compare/v0.1.234...v0.1.235) (2026-07-21)

### Features

* quality chip on download cards + spotDL credential/quality wiring ([0d5982a](https://github.com/kevinch3/NicotinD/commit/0d5982a805541ebeed0419594f0a0312b1728345))
## [0.1.234](https://github.com/kevinch3/NicotinD/compare/v0.1.233...v0.1.234) (2026-07-21)
## [0.1.233](https://github.com/kevinch3/NicotinD/compare/v0.1.232...v0.1.233) (2026-07-21)


### Features

* **acquire:** folder-first results + intuitive catalog-miss flow ([5e13dae](https://github.com/kevinch3/NicotinD/commit/5e13dae032175fd2bbe35610943b42c72892d42a))
* **acquire:** remind users lossless picks are stored as Opus ([fbe3c06](https://github.com/kevinch3/NicotinD/commit/fbe3c06df307cbd80248d72bf237469ed459e3fc))
* **hunt:** precise skew queries + shared core query builder ([a8ff991](https://github.com/kevinch3/NicotinD/commit/a8ff991c743970c6ebcca39e6920ac1a93dc1e68))


### Bug Fixes

* **search:** filter fuzzy first-token junk from catalog title search ([bbb888f](https://github.com/kevinch3/NicotinD/commit/bbb888f000c03e4efdda2d311eccca19a43956ef))
* **search:** hide the Soulseek peer lane when it isn't an available source ([d8f0458](https://github.com/kevinch3/NicotinD/commit/d8f0458805d1615614371e256defdf049345ef20))

## [0.1.232](https://github.com/kevinch3/NicotinD/compare/v0.1.231...v0.1.232) (2026-07-21)

## [0.1.231](https://github.com/kevinch3/NicotinD/compare/v0.1.230...v0.1.231) (2026-07-21)


### Features

* **api:** admin audit log for destructive actions ([17969cd](https://github.com/kevinch3/NicotinD/commit/17969cd4aa4d7ddcb6b7de80668dd8482e58fc31))
* **api:** daily backups (DB snapshot + secrets) with admin trigger ([f3e0d3a](https://github.com/kevinch3/NicotinD/commit/f3e0d3af9b2dcac8fea68eb9cb723d435db90f20))
* **api:** server update check + version-history ledger ([913b27b](https://github.com/kevinch3/NicotinD/commit/913b27b21c260c5b0d4f1462195d7e60ea976524))
* **deploy:** publish the analysis sidecar image; pin infra images ([459c627](https://github.com/kevinch3/NicotinD/commit/459c6271fb0330d7e07cb9dc7c2e5830494d2622))

## [0.1.230](https://github.com/kevinch3/NicotinD/compare/v0.1.229...v0.1.230) (2026-07-20)


### Features

* **api:** report the running version from /api/health ([6330539](https://github.com/kevinch3/NicotinD/commit/633053984486043165bb1184ba0f33c00df76adb))
* **deploy:** publish a multi-arch server image to GHCR; compose + deploy pull it ([dda3b78](https://github.com/kevinch3/NicotinD/commit/dda3b78c654adefa71c69229cae7a37978c05e01))


### Bug Fixes

* **docker:** probe /api/health in the image HEALTHCHECK ([e89c16a](https://github.com/kevinch3/NicotinD/commit/e89c16a86a6a7bbe1ed62e5ef60edd51c7141866))

## [0.1.229](https://github.com/kevinch3/NicotinD/compare/v0.1.228...v0.1.229) (2026-07-19)


### Features

* **pairing:** camera-scannable pairing links, working in-app QR scan, multi-server support ([8305b6a](https://github.com/kevinch3/NicotinD/commit/8305b6ad238898411d93f2d8c7afd0d1f622bca0))

## [0.1.228](https://github.com/kevinch3/NicotinD/compare/v0.1.227...v0.1.228) (2026-07-19)


### Features

* **desktop:** per-platform chrome + tray icon ([71ecccd](https://github.com/kevinch3/NicotinD/commit/71ecccd7ebea02b206bccd856e624b0a2b458fff))


### Bug Fixes

* **desktop:** pre-auth title-bar overlay, prod icon staging, use shouldHideOnClose ([bcbdf2f](https://github.com/kevinch3/NicotinD/commit/bcbdf2f4601cc464e60c061bfd6c4f3a4fc03145))

## [0.1.227](https://github.com/kevinch3/NicotinD/compare/v0.1.226...v0.1.227) (2026-07-18)


### Features

* **acquire:** auto-generate native playlists from playlist acquisitions ([8103157](https://github.com/kevinch3/NicotinD/commit/81031579c2eb882781fc59400d798284c9ccc95c))


### Bug Fixes

* **acquire:** make playlist generation actually fire for yt-dlp/spotdl + reuse playlist on retry ([36c7c0e](https://github.com/kevinch3/NicotinD/commit/36c7c0ede4d3cee9fa190c4adad516e632db95d2))

## [0.1.226](https://github.com/kevinch3/NicotinD/compare/v0.1.225...v0.1.226) (2026-07-18)


### Features

* **library:** surface local-album search hits + fragmentation diagnostic ([efb81e2](https://github.com/kevinch3/NicotinD/commit/efb81e240dbf30229d75ef136d071504ba2f2fad))


### Bug Fixes

* **search:** tokenized accent-insensitive matching + calibrate fragment diagnostic ([1e5783e](https://github.com/kevinch3/NicotinD/commit/1e5783e563ea5da5ef401acb12ca709e2fedfe78)), closes [#168](https://github.com/kevinch3/NicotinD/issues/168)

## [0.1.225](https://github.com/kevinch3/NicotinD/compare/v0.1.224...v0.1.225) (2026-07-18)


### Features

* **web:** manual PWA update check for frequent releases ([3716432](https://github.com/kevinch3/NicotinD/commit/3716432fcf985d35c078bf6b975d217dd99f596a))

## [0.1.224](https://github.com/kevinch3/NicotinD/compare/v0.1.223...v0.1.224) (2026-07-18)


### Bug Fixes

* guide through tailscale operator setup instead of raw sudo error ([a12ca7f](https://github.com/kevinch3/NicotinD/commit/a12ca7fd43e25ce712eb9f6bb47d4d2a70cc8eb3))

## [0.1.223](https://github.com/kevinch3/NicotinD/compare/v0.1.222...v0.1.223) (2026-07-18)


### Bug Fixes

* repair broken Linux deb + Android APK release builds ([f7235ea](https://github.com/kevinch3/NicotinD/commit/f7235ead88858d5051f0821b54de496e18891397)), closes [#150](https://github.com/kevinch3/NicotinD/issues/150) [#3](https://github.com/kevinch3/NicotinD/issues/3)

## [0.1.222](https://github.com/kevinch3/NicotinD/compare/v0.1.221...v0.1.222) (2026-07-18)


### Features

* link a phone by QR + remote access via Tailscale Funnel ([76b5bc7](https://github.com/kevinch3/NicotinD/commit/76b5bc7f0578f5217b409c0e7db796a1efede003))

## [0.1.221](https://github.com/kevinch3/NicotinD/compare/v0.1.220...v0.1.221) (2026-07-17)


### Bug Fixes

* **mobile:** prevent offline Android launch crash + detect network live ([c66827f](https://github.com/kevinch3/NicotinD/commit/c66827f4f172f6160d1af892fe5ce87423f094d9))

## [0.1.220](https://github.com/kevinch3/NicotinD/compare/v0.1.219...v0.1.220) (2026-07-17)


### Bug Fixes

* **web:** keep mobile track-row context menu clear of the player/tab bar ([679463e](https://github.com/kevinch3/NicotinD/commit/679463ebf357834544dcd6404eb271c701f589b5))
* **web:** wrap the Library Songs tab toolbar so it doesn't overflow on mobile ([3ae4557](https://github.com/kevinch3/NicotinD/commit/3ae45579467b18ee8b695cdc18aa058d1b3d0f8d))

## [0.1.219](https://github.com/kevinch3/NicotinD/compare/v0.1.218...v0.1.219) (2026-07-17)


### Bug Fixes

* **library:** appendable genres + artist rename, split & appears-on fixes ([17deedd](https://github.com/kevinch3/NicotinD/commit/17deedde32e073addd9103f51516cf5a16bfc119))

## [0.1.218](https://github.com/kevinch3/NicotinD/compare/v0.1.217...v0.1.218) (2026-07-17)


### Bug Fixes

* **docker:** skip lifecycle scripts in the production install ([dc2888f](https://github.com/kevinch3/NicotinD/commit/dc2888fb44c9edf094423b157091689c1dd86cf3))

## [0.1.217](https://github.com/kevinch3/NicotinD/compare/v0.1.216...v0.1.217) (2026-07-17)


### Bug Fixes

* **auth:** reflect current role in admin select + propagate role changes on reload ([adab39c](https://github.com/kevinch3/NicotinD/commit/adab39cbddcfdc8fd07e654f09b3da18999dfc65))

## [0.1.216](https://github.com/kevinch3/NicotinD/compare/v0.1.215...v0.1.216) (2026-07-17)


### Features

* **auth:** add listener + refiner user roles (capability ladder) ([56dad7c](https://github.com/kevinch3/NicotinD/commit/56dad7ccbbf8083eb90552268f194487a9a20838))

## [0.1.215](https://github.com/kevinch3/NicotinD/compare/v0.1.214...v0.1.215) (2026-07-17)


### Features

* **downloads:** show disk availability pill in Downloads header ([0b1e29c](https://github.com/kevinch3/NicotinD/commit/0b1e29c6ee72feed97eaebd0bf040396cc3c09df))
* **player:** resizable now-playing queue + styled lyrics empty state ([b497691](https://github.com/kevinch3/NicotinD/commit/b497691ea64a3ffd308b4e654a977f8341be2dd6))


### Bug Fixes

* **library:** reload artist view when navigating artist-to-artist ([4ddda45](https://github.com/kevinch3/NicotinD/commit/4ddda458462d2476cfcd2353007fb7cdbf3e4093))
* **lyrics:** make the first fetch reliable instead of a false empty ([128f93f](https://github.com/kevinch3/NicotinD/commit/128f93fae8e6cf1ed336f9d18d35de7728505be0))

## [0.1.214](https://github.com/kevinch3/NicotinD/compare/v0.1.213...v0.1.214) (2026-07-17)


### Features

* **web:** auto-preserve queue for PWA lock-screen resilience ([8857f2e](https://github.com/kevinch3/NicotinD/commit/8857f2ee35ac4a5aa4e6eff714c2a05d69d2deb2))
* **web:** songs search plus nav rationalisation ([d082507](https://github.com/kevinch3/NicotinD/commit/d082507a98a5b4cc224ce5daf51bd9f18a3903fe))

## [0.1.213](https://github.com/kevinch3/NicotinD/compare/v0.1.212...v0.1.213) (2026-07-17)


### Bug Fixes

* **acquire:** file tagless archive.org downloads instead of silently losing them ([13af34b](https://github.com/kevinch3/NicotinD/commit/13af34bb6fa74c8430df7e13bf8a85cf25f5a7fb))

## [0.1.212](https://github.com/kevinch3/NicotinD/compare/v0.1.211...v0.1.212) (2026-07-16)

## [0.1.211](https://github.com/kevinch3/NicotinD/compare/v0.1.210...v0.1.211) (2026-07-16)


### Bug Fixes

* **api:** make yt-dlp/spotdl usable from the desktop app ([5015484](https://github.com/kevinch3/NicotinD/commit/5015484c5f2876920cc671d26c7c75d485190ad9))
* **desktop:** ad-hoc sign the mac build so the arm64 app launches ([0db55c4](https://github.com/kevinch3/NicotinD/commit/0db55c472bd4862fca5853a3873b4552e9b703e0))
* **desktop:** restart sidecar after onboarding folder pick so the first session uses it ([31f496e](https://github.com/kevinch3/NicotinD/commit/31f496ea9c45b496c4a6ce5e8d3c7bee81a27575))
* **slskd:** auto-share the music dir and show a not-reachable notice ([3ea9681](https://github.com/kevinch3/NicotinD/commit/3ea9681b23077d604582917014fa66ee5bc40ac3))

## [0.1.210](https://github.com/kevinch3/NicotinD/compare/v0.1.209...v0.1.210) (2026-07-16)


### Features

* **web:** auto-preserve queue for PWA lock-screen resilience ([4565e33](https://github.com/kevinch3/NicotinD/commit/4565e3337ce66957673f0efc9f1f5ee56e22dc91))

## [0.1.209](https://github.com/kevinch3/NicotinD/compare/v0.1.208...v0.1.209) (2026-07-16)


### Bug Fixes

* **desktop:** default-import electron-updater (cjs) so packaged esm app boots ([2fff777](https://github.com/kevinch3/NicotinD/commit/2fff777b689c4e1a462f1bf63995c65d2899c487))

## [0.1.208](https://github.com/kevinch3/NicotinD/compare/v0.1.207...v0.1.208) (2026-07-16)


### Bug Fixes

* **desktop:** version electron-builder from release tag + add deb metadata ([ab6dcc5](https://github.com/kevinch3/NicotinD/commit/ab6dcc57e19b8d6991faf96db1b3da2421667854))

## [0.1.207](https://github.com/kevinch3/NicotinD/compare/v0.1.206...v0.1.207) (2026-07-16)


### Bug Fixes

* **desktop:** build with tsc -b so electron-builder finds dist/main.js ([b3de9c3](https://github.com/kevinch3/NicotinD/commit/b3de9c30ffcd6ff04c890a90a16000570ba670af))

## [0.1.206](https://github.com/kevinch3/NicotinD/compare/v0.1.205...v0.1.206) (2026-07-16)


### Bug Fixes

* **deploy:** stage desktop manifest for frozen install + run electron-builder under node ([a365936](https://github.com/kevinch3/NicotinD/commit/a365936d0270c7d1171a34d18bb7b9519b9c7981))

## [0.1.205](https://github.com/kevinch3/NicotinD/compare/v0.1.204...v0.1.205) (2026-07-16)


### Features

* **api:** allow NICOTIND_WEB_DIST override for packaged builds ([257838c](https://github.com/kevinch3/NicotinD/commit/257838cd23e76a4a3c2e6454774dd4320a570226))
* **api:** bind loopback + emit port handshake line for desktop sidecar ([5ddf75a](https://github.com/kevinch3/NicotinD/commit/5ddf75ad0a496963027a5216e328114641bf0b5a))
* **api:** resolve ffmpeg via NICOTIND_FFMPEG_PATH for packaged builds ([bac8d10](https://github.com/kevinch3/NicotinD/commit/bac8d109d8b8809e953e08871a327786750e0540))
* **desktop:** change music folder from settings + persist musicDir desktop-side ([f9e519b](https://github.com/kevinch3/NicotinD/commit/f9e519b6b99e939e22704704a12669f86fadfaaa))
* **desktop:** electron package scaffold + hardened main window ([addafda](https://github.com/kevinch3/NicotinD/commit/addafda751524a3c3921b828f684a0d17ae5b656))
* **desktop:** electron-builder packaging (AppImage/deb/dmg) with bundled ffmpeg + bun sidecar ([a3eb1a1](https://github.com/kevinch3/NicotinD/commit/a3eb1a1ea7c50adc67872d300c323511038a0f32))
* **desktop:** github-release auto-update (apply on linux, notify on unsigned macos) ([9eb418c](https://github.com/kevinch3/NicotinD/commit/9eb418c4437cc9196bd8d427855d2e22614d1f7d))
* **desktop:** preload native-capabilities bridge + folder-picker IPC ([feed768](https://github.com/kevinch3/NicotinD/commit/feed768ce60bccde91222236c8f1480c0c0b568c))
* **desktop:** supervised Bun sidecar with port handshake + logs ([28ab6c8](https://github.com/kevinch3/NicotinD/commit/28ab6c81d391fe708adfc45ae1c5a6fea5430ea1))
* **web:** disable service worker inside the Electron shell ([7e2af31](https://github.com/kevinch3/NicotinD/commit/7e2af310232bd78b29aef66fee0f44e9214c4f64))
* **web:** native folder picker in onboarding on Electron ([5498d5b](https://github.com/kevinch3/NicotinD/commit/5498d5b3c9fe4c29fe6ec5f204b2098e13d1775d))
* **web:** shared native-capabilities interface + Electron detection ([3d567e7](https://github.com/kevinch3/NicotinD/commit/3d567e79377d076b1180b618a527776c346fb30b))


### Bug Fixes

* **desktop:** guard sidecar restart on health, run desktop tests in CI ([7da1cc8](https://github.com/kevinch3/NicotinD/commit/7da1cc854e582fd1b6722afb66fddc734328f0c0))
* **desktop:** handle sidecar restart failure on music-folder change ([c966bfc](https://github.com/kevinch3/NicotinD/commit/c966bfc28ed4090abfcfd962a727abc4582e1a66))
* **desktop:** pin @types/node override so electron dep doesn't break workspace typecheck ([908d05c](https://github.com/kevinch3/NicotinD/commit/908d05c6452a0f017227ae198aee83e4de4db567))
* **desktop:** stage real version into backend package.json (not 0.0.0) ([d3a44c6](https://github.com/kevinch3/NicotinD/commit/d3a44c6c6cb8ba921567c8df9e08483c85282609))

## [0.1.204](https://github.com/kevinch3/NicotinD/compare/v0.1.203...v0.1.204) (2026-07-15)


### Features

* **radio:** mood/last-track radio landing + filter-seeded radio ([5d85b6f](https://github.com/kevinch3/NicotinD/commit/5d85b6faa8c5eaad5e4a65d1cdd890dfa1046734))

## [0.1.203](https://github.com/kevinch3/NicotinD/compare/v0.1.202...v0.1.203) (2026-07-14)


### Bug Fixes

* **stream:** actually apply the vocal-mute filter server-side ([08a8a32](https://github.com/kevinch3/NicotinD/commit/08a8a32cb27fb453a37edafb144ecabc22df8da8)), closes [#134](https://github.com/kevinch3/NicotinD/issues/134) [-#141](https://github.com/kevinch3/-/issues/141)

## [0.1.202](https://github.com/kevinch3/NicotinD/compare/v0.1.201...v0.1.202) (2026-07-14)


### Bug Fixes

* **web:** remove client-side vocal filter, keep backend-only vocal mute ([ec6cb08](https://github.com/kevinch3/NicotinD/commit/ec6cb0847f3324d3cf36d5008644a52d44d48441))

## [0.1.201](https://github.com/kevinch3/NicotinD/compare/v0.1.199...v0.1.201) (2026-07-14)


### Features

* **web:** promote recently-added to a Library Songs tab; simplify Offline ([a7a7abc](https://github.com/kevinch3/NicotinD/commit/a7a7abcb5d9879ab4c8f649654cc82efcdaebbca))


### Bug Fixes

* **web:** preserve playback position on vocal mute toggle via restoredTime ([49fc466](https://github.com/kevinch3/NicotinD/commit/49fc4660ed8c02c5826aad41f796cd4fb6a6eb9e))

## [0.1.199](https://github.com/kevinch3/NicotinD/compare/v0.1.198...v0.1.199) (2026-07-14)


### Features

* **acquire:** add emitTrack host-context method and shared track-event parsing ([56a8178](https://github.com/kevinch3/NicotinD/commit/56a8178fab15226a9492cbb32639ddbde4b3d679))
* **acquire:** add yt-dlp track markers and wire onTrack ([1fc191c](https://github.com/kevinch3/NicotinD/commit/1fc191c6eb15446dabf3666cd80e3540a2a88a4b))
* **acquire:** emit label and track events from archive plugin ([02557eb](https://github.com/kevinch3/NicotinD/commit/02557eb95fdfc89713567aee38b3b283808e7435))
* **acquire:** expose per-track status for slskd hunts through the job feed ([95f51bd](https://github.com/kevinch3/NicotinD/commit/95f51bd05af7c6e670954a238a784112916bfd02))
* **acquire:** wire spotdl onLabel and onTrack callbacks ([9dc3fe2](https://github.com/kevinch3/NicotinD/commit/9dc3fe21dd3acc85ae68925d273192101c61006b))
* **web:** show current/next track on download job cards ([4aef6fe](https://github.com/kevinch3/NicotinD/commit/4aef6fe5aa36bb97150538d27ec9055bd7dfc7a4))
* **web:** show View N albums for multi-album download jobs ([087aa8a](https://github.com/kevinch3/NicotinD/commit/087aa8a2d93048766b9ae15022df79c9fa822ee7))
* **web:** unify per-track status onto DownloadItem.tracks ([f211d74](https://github.com/kevinch3/NicotinD/commit/f211d747aa0c8fdb188542d3541c98700969d7c1))


### Bug Fixes

* **acquire:** strip file extension from archive track titles ([c249477](https://github.com/kevinch3/NicotinD/commit/c24947779bfc25f22f3ba8c4958ecd6fc327b56b))
* **acquire:** track distinct destination albums per job ([bb82b99](https://github.com/kevinch3/NicotinD/commit/bb82b9918c45b9389840af98d892e3462caf5a74))
* **web:** suppress misleading Now/Next display for slskd hunts ([5897bb0](https://github.com/kevinch3/NicotinD/commit/5897bb05c302ccebeee0ad462dd4ad53309e11ee))

## [0.1.198](https://github.com/kevinch3/NicotinD/compare/v0.1.197...v0.1.198) (2026-07-14)


### Features

* **web:** add VocalFilterService for client-side vocal removal ([eda30f1](https://github.com/kevinch3/NicotinD/commit/eda30f16f4ab16f418029d5d070a05e0748481ac))

## [0.1.197](https://github.com/kevinch3/NicotinD/compare/v0.1.196...v0.1.197) (2026-07-14)


### Bug Fixes

* **web:** preserve playback position across vocal-mute toggle ([53cd51a](https://github.com/kevinch3/NicotinD/commit/53cd51a3d7f62532b59c7460f9fe60573c61cd35))

## [0.1.196](https://github.com/kevinch3/NicotinD/compare/v0.1.195...v0.1.196) (2026-07-14)


### Bug Fixes

* **api:** use pan=c0-c1 (the only ffmpeg filter that actually cancels vocals) ([390cdb6](https://github.com/kevinch3/NicotinD/commit/390cdb63e6a7c055eed88a307a6892bf94802215))

## [0.1.195](https://github.com/kevinch3/NicotinD/compare/v0.1.194...v0.1.195) (2026-07-14)


### Bug Fixes

* **api:** embed filter version in transcode cache key ([34752b3](https://github.com/kevinch3/NicotinD/commit/34752b336d4f79380c37ca76dbf897585d585523))
* **api:** run vocal-removal branch before general transcode ([39d3e35](https://github.com/kevinch3/NicotinD/commit/39d3e359ba42c88bd147238232929574ea5e34a5))
* **web:** preserve playback position across vocal-mute toggle ([a8363e6](https://github.com/kevinch3/NicotinD/commit/a8363e60c5f0880f62dd7746d5689a9aa56c3ca1))

## [0.1.194](https://github.com/kevinch3/NicotinD/compare/v0.1.193...v0.1.194) (2026-07-14)


### Bug Fixes

* **api:** switch vocal removal to stereotools mid/side filter ([d3e101d](https://github.com/kevinch3/NicotinD/commit/d3e101d92fd7bb294443a6fdd0fbcac422981cc3))

## [0.1.193](https://github.com/kevinch3/NicotinD/compare/v0.1.192...v0.1.193) (2026-07-14)


### Features

* **api:** add ?vocals=off stream route param for karaoke ([630daa9](https://github.com/kevinch3/NicotinD/commit/630daa966ec32f997b94cf2de099b8aab8db9c79))
* **api:** add vocal removal filter to transcode pipeline ([242eff2](https://github.com/kevinch3/NicotinD/commit/242eff22ef0f383e66b5b8a0fc5d91ac0df293ad))
* **api:** include vocalRemoval flag in transcode cache key ([a4d7ec4](https://github.com/kevinch3/NicotinD/commit/a4d7ec4bd8050723baf3707bf9ce8d3f421403e6))
* **web:** add vocal mute mic toggle in karaoke overlay ([54b3638](https://github.com/kevinch3/NicotinD/commit/54b3638ca4b3e499f8c053c697b5b04090dad515))
* **web:** add vocalsMuted signal to PlayerService ([6692591](https://github.com/kevinch3/NicotinD/commit/66925918245b8e812cae7aad5e719cae1589c6ad))
* **web:** pass vocalsOff option through streamUrl ([2f7f504](https://github.com/kevinch3/NicotinD/commit/2f7f504ae88bad7fd16380a7249147a6f3b2bfa4))
* **web:** wire vocalsMuted to audio element src and add reload effect ([60c367a](https://github.com/kevinch3/NicotinD/commit/60c367a358033653731966244122502c318ae93d))

## [0.1.192](https://github.com/kevinch3/NicotinD/compare/v0.1.191...v0.1.192) (2026-07-14)


### Features

* **web:** collapse every peer folder of one album into a single download card ([2e68adf](https://github.com/kevinch3/NicotinD/commit/2e68adf581ad373e075d3b238af732c26e6472aa))

## [0.1.191](https://github.com/kevinch3/NicotinD/compare/v0.1.190...v0.1.191) (2026-07-14)


### Features

* **api:** acquisition-job stage tracking through the download pipeline ([f663210](https://github.com/kevinch3/NicotinD/commit/f6632100661071d2cf79cccfe971de39efd0e307))
* **api:** legacy album_jobs readers UNION the unified acquisition_jobs ([17ac6ae](https://github.com/kevinch3/NicotinD/commit/17ac6ae190d84cee2a8519fccf486cf8e237ca4d))
* **api:** pre-fill genre/year from acquisition-job metadata at scan time ([c1047dd](https://github.com/kevinch3/NicotinD/commit/c1047ddfbaaa2f951d9a028cfff65cae8a429d96))
* **api:** unified acquisition jobs — schema, store, enqueue-time recording ([083d08a](https://github.com/kevinch3/NicotinD/commit/083d08a4a90d1b2b3d8131159e66b7bc4c8d788f))
* unified acquisition-job feed — stored-key enrichment, /downloads/jobs, web stage merge ([8e375c1](https://github.com/kevinch3/NicotinD/commit/8e375c13806b734c4a345ff31bc530eb54ce2bf0))

## [0.1.190](https://github.com/kevinch3/NicotinD/compare/v0.1.189...v0.1.190) (2026-07-13)


### Features

* **library:** multi-genre consumers — filters, radio, recipes, enrichment ([f9b0b04](https://github.com/kevinch3/NicotinD/commit/f9b0b0437e1b7b0630a83b7ec982f134f89cab44))
* **library:** reclassify-genres propose/apply script for genre aliases ([92015ed](https://github.com/kevinch3/NicotinD/commit/92015ed37c40e3cabafd995bbf8283647770aa90))
* **library:** scanner populates multi-genre join table from full tag frames ([a8e8285](https://github.com/kevinch3/NicotinD/commit/a8e82855c51dd4156989326adcde51850e0f698a))
* **library:** splitGenres parser + genre alias/join-table schema ([60acec9](https://github.com/kevinch3/NicotinD/commit/60acec9d63a9e1b7528cd3460831734f82aaac6b))
* **web:** genre chips in track-info sheet (full set, primary highlighted) ([1059550](https://github.com/kevinch3/NicotinD/commit/1059550831c2149da904a678754c06c835a83463))

## [0.1.189](https://github.com/kevinch3/NicotinD/compare/v0.1.188...v0.1.189) (2026-07-13)


### Features

* **acquire:** resume truncated jobs in place instead of restarting from scratch ([dc15d2c](https://github.com/kevinch3/NicotinD/commit/dc15d2c2c3d5e7badd4e4f10badd38a150874483))


### Bug Fixes

* **acquire:** clear stale progress column when retryJob resumes a job ([bc1b613](https://github.com/kevinch3/NicotinD/commit/bc1b613033c4234519fb7fa58958cda22c33daa0))
* **acquire:** keep a failed job's staging dir until success or deletion ([c215055](https://github.com/kevinch3/NicotinD/commit/c2150555dea01ad5f3d1ad5fd97356ceef8dbe05))
* correct resume-mechanism doc scope + clear storage_path on retry ([1fda6c7](https://github.com/kevinch3/NicotinD/commit/1fda6c7df2bda5a47e658c816332cc2455728e7b))
* **spotdl:** pass --overwrite skip to make retries idempotent on already-downloaded tracks ([0a8860e](https://github.com/kevinch3/NicotinD/commit/0a8860e89392b7148288addd6fefa50af68712af))

## [0.1.188](https://github.com/kevinch3/NicotinD/compare/v0.1.187...v0.1.188) (2026-07-13)


### Bug Fixes

* **player:** don't autoplay on page load by default; add opt-in user setting ([260f062](https://github.com/kevinch3/NicotinD/commit/260f06271bbb249ffe04aea28526c322a1e32ea7))

## [0.1.187](https://github.com/kevinch3/NicotinD/compare/v0.1.186...v0.1.187) (2026-07-13)


### Bug Fixes

* **docker:** replace curl-based slskd healthcheck with bash /dev/tcp probe ([9379511](https://github.com/kevinch3/NicotinD/commit/9379511c61ab52139f10da0b2b0f3f3af1691966))

## [0.1.186](https://github.com/kevinch3/NicotinD/compare/v0.1.185...v0.1.186) (2026-07-13)


### Bug Fixes

* **web:** suppress stale acquire-job toasts on app open ([eed3120](https://github.com/kevinch3/NicotinD/commit/eed312093c557b1eadbccf489e557c6c54108e39))

## [0.1.185](https://github.com/kevinch3/NicotinD/compare/v0.1.184...v0.1.185) (2026-07-13)


### Bug Fixes

* **acquire:** unblock YouTube-backed downloads and fail restart-orphaned jobs ([0312b92](https://github.com/kevinch3/NicotinD/commit/0312b92ec0d1fab703c4cff2c46daeb7125a579a))

## [0.1.184](https://github.com/kevinch3/NicotinD/compare/v0.1.183...v0.1.184) (2026-07-13)


### Features

* **api:** artist spelling-variant aliases applied before ID minting ([a55a4f5](https://github.com/kevinch3/NicotinD/commit/a55a4f5fbe57b3c594ab7bc0a53f7eada11e6468))
* **api:** hide split-compound artist entities from the artists grid ([96d3343](https://github.com/kevinch3/NicotinD/commit/96d33438164d83887f7bb1efca03df36bd346145))
* user-fixable artist splits & merges (admin, permanent authority) ([e392ad5](https://github.com/kevinch3/NicotinD/commit/e392ad5a34adf2ded65667d3c800690834f99636))

## [0.1.183](https://github.com/kevinch3/NicotinD/compare/v0.1.182...v0.1.183) (2026-07-13)


### Features

* **api:** persist canonical artist identity at acquisition time ([ec78d5f](https://github.com/kevinch3/NicotinD/commit/ec78d5f70c6192924e52af7329ca8aeffe7c1358))

## [0.1.182](https://github.com/kevinch3/NicotinD/compare/v0.1.181...v0.1.182) (2026-07-12)


### Features

* **web:** wire Sync library button to POST /api/library/sync ([c23a758](https://github.com/kevinch3/NicotinD/commit/c23a7589c7881eb62e7019bb325465944b800881))

## [0.1.181](https://github.com/kevinch3/NicotinD/compare/v0.1.180...v0.1.181) (2026-07-12)


### Features

* **library:** confirmation-gated multi-artist splitting ([2fa57c5](https://github.com/kevinch3/NicotinD/commit/2fa57c58a333782edac90f74c5b5a68e70707d5d))

## [0.1.180](https://github.com/kevinch3/NicotinD/compare/v0.1.179...v0.1.180) (2026-07-11)


### Features

* **processing:** quarantine downloads until required steps complete before landing ([5d1a358](https://github.com/kevinch3/NicotinD/commit/5d1a358cd17ece3aa8c55c54360f6b158d974760))

## [0.1.179](https://github.com/kevinch3/NicotinD/compare/v0.1.178...v0.1.179) (2026-07-11)


### Bug Fixes

* **repo:** actually untrack docker-compose.override.yml ([c34dbf7](https://github.com/kevinch3/NicotinD/commit/c34dbf760773ae5a045bec0ca46e821d8f347e92))

## [0.1.178](https://github.com/kevinch3/NicotinD/compare/v0.1.177...v0.1.178) (2026-07-11)

## [0.1.177](https://github.com/kevinch3/NicotinD/compare/v0.1.176...v0.1.177) (2026-07-11)


### Bug Fixes

* **library:** repair BPM octave errors with Essentia sidecar-first detection ([4de68d2](https://github.com/kevinch3/NicotinD/commit/4de68d2029713b0557a99a4cdca8598a0b97033e))

## [0.1.176](https://github.com/kevinch3/NicotinD/compare/v0.1.175...v0.1.176) (2026-07-10)


### Features

* **web:** clear queue + drag-and-drop reorder in Now Playing ([dfd997c](https://github.com/kevinch3/NicotinD/commit/dfd997cad042f8c12b953b1623ff59922c53d4ef))
* **web:** per-row remove from Now Playing queue ([5c36d01](https://github.com/kevinch3/NicotinD/commit/5c36d019f545cddeed594290ff3020d4f337d12d))

## [0.1.175](https://github.com/kevinch3/NicotinD/compare/v0.1.174...v0.1.175) (2026-07-10)


### Bug Fixes

* **download-pipeline:** flag truncated spotdl/ytdlp downloads and stop duplicate acquire jobs ([462f39b](https://github.com/kevinch3/NicotinD/commit/462f39b41825e4487692332c0429873f6a3af2c4))

## [0.1.174](https://github.com/kevinch3/NicotinD/compare/v0.1.173...v0.1.174) (2026-07-10)


### Bug Fixes

* **library-processing:** ledger audio-features (422) + genre failures so the drain can't stall ([4ea0bb2](https://github.com/kevinch3/NicotinD/commit/4ea0bb26e8f6da6ce63eacf5e0810105be517454))

## [0.1.173](https://github.com/kevinch3/NicotinD/compare/v0.1.172...v0.1.173) (2026-07-10)


### Features

* **web:** add SongMenuService as single source of truth for song menus ([7d1cf82](https://github.com/kevinch3/NicotinD/commit/7d1cf8293f5a64474449451b3e5d15742570ce55))
* **web:** add track albumid and playerservice queuenext/startradio ([1423382](https://github.com/kevinch3/NicotinD/commit/1423382c6ed1dd3a0c671fa1bc36428971450ebe))
* **web:** global ConfirmService + confirm dialog ([b6dc86e](https://github.com/kevinch3/NicotinD/commit/b6dc86ee534bf51eb070ac3e957ed2bf8eb988e8))
* **web:** global TrackInfoService + host, delegate now-playing to it ([7b29980](https://github.com/kevinch3/NicotinD/commit/7b29980fb68f30456297ab254446cc70d155abeb))
* **web:** thread albumId through BaseSong/toTrack ([80646d7](https://github.com/kevinch3/NicotinD/commit/80646d7d9f0e5f55cad8c3142495151a58f809d7))


### Bug Fixes

* **web:** downloads recent count/empty-state track the deletedSongIds-filtered list ([dfd80d0](https://github.com/kevinch3/NicotinD/commit/dfd80d0e1137903a31002f470360d06abceb1004))
* **web:** generate missing covers for perceptual-shelf curated playlists ([7589ad3](https://github.com/kevinch3/NicotinD/commit/7589ad300b75ea11cc18746c0e65fce616c5da07))
* **web:** restore ConfirmDialogComponent, put global confirm under app-confirm-host ([0a2f8f7](https://github.com/kevinch3/NicotinD/commit/0a2f8f7510896ac9b0e7824086a61bb4b974c76e))

## [0.1.172](https://github.com/kevinch3/NicotinD/compare/v0.1.171...v0.1.172) (2026-07-09)


### Features

* **api:** standardized library metadata filters on all list routes ([7aec2f2](https://github.com/kevinch3/NicotinD/commit/7aec2f22edcc28664b06ee46a528e19fe32cd4af))
* **web:** metadata filters on the artist Songs tab + e2e filter flow ([f70ca64](https://github.com/kevinch3/NicotinD/commit/f70ca64718cb975817851b720be47c092cfc8eb3))
* **web:** standardized metadata filter panel on the four library tabs ([05321c1](https://github.com/kevinch3/NicotinD/commit/05321c11100b6c9b4299bdeccc19646bdc666e9f))

## [0.1.171](https://github.com/kevinch3/NicotinD/compare/v0.1.170...v0.1.171) (2026-07-09)


### Bug Fixes

* **api:** demote compilation reissues in catalog album ranking ([d91f9a4](https://github.com/kevinch3/NicotinD/commit/d91f9a4f202ad623097416c686b525207a73afb5))

## [0.1.170](https://github.com/kevinch3/NicotinD/compare/v0.1.169...v0.1.170) (2026-07-09)


### Features

* **web:** add Sims-style track stats bars to track info sheet ([c0cde91](https://github.com/kevinch3/NicotinD/commit/c0cde91a3401d33d74c7bd5af14f3fabbcfe78ec))

## [0.1.169](https://github.com/kevinch3/NicotinD/compare/v0.1.168...v0.1.169) (2026-07-09)


### Features

* **web:** add parseLinkIntent to classify pasted URLs by host ([d27282d](https://github.com/kevinch3/NicotinD/commit/d27282d68107606bbdab865936a4b9056c73321e))
* **web:** let the source chip render link-intent hosts ([3661ffe](https://github.com/kevinch3/NicotinD/commit/3661ffe1eba0f71346be963c4c65d36fbbb23d95))
* **web:** merge the URL acquire box into the search omnibox ([ac028de](https://github.com/kevinch3/NicotinD/commit/ac028de496fa99c8a4f1b9a59f5691ecbd5e6985))


### Bug Fixes

* **web:** clear stale results under the link-intent card ([263cc90](https://github.com/kevinch3/NicotinD/commit/263cc9037ac52631f38254c53ed03eec48963a44))

## [0.1.168](https://github.com/kevinch3/NicotinD/compare/v0.1.167...v0.1.168) (2026-07-08)


### Features

* **library:** upload a custom album cover image ([cf29fca](https://github.com/kevinch3/NicotinD/commit/cf29fca51bd56ebf63cc501d1b095605a209c76c))
* **web:** upload a custom album cover image from the Fix-metadata modal ([103707b](https://github.com/kevinch3/NicotinD/commit/103707b0bfc5e98f12e352c07e79f42748c1e574))


### Bug Fixes

* **library:** clear cover negative-cache after album artwork writes ([b74b288](https://github.com/kevinch3/NicotinD/commit/b74b288208d848d68e9acabe39c2fd920ce2756a))

## [0.1.167](https://github.com/kevinch3/NicotinD/compare/v0.1.166...v0.1.167) (2026-07-08)


### Features

* **lyrics:** merge lyrics and karaoke into a single feature ([ad1aee4](https://github.com/kevinch3/NicotinD/commit/ad1aee47b8181dafae346c0c6401564075e13acb))

## [0.1.166](https://github.com/kevinch3/NicotinD/compare/v0.1.165...v0.1.166) (2026-07-08)


### Bug Fixes

* **library-scanner:** strip glued track-number prefix from inferred artist ([a68d131](https://github.com/kevinch3/NicotinD/commit/a68d13184ab489b4417bc2d3aa9294df6e3b1f86))

## [0.1.165](https://github.com/kevinch3/NicotinD/compare/v0.1.164...v0.1.165) (2026-07-08)


### Features

* **downloads:** deep-link completed downloads to their album ([50db5dc](https://github.com/kevinch3/NicotinD/commit/50db5dca3d96e6464c0322459fab932ac4f0ff8c))

## [0.1.164](https://github.com/kevinch3/NicotinD/compare/v0.1.163...v0.1.164) (2026-07-08)


### Features

* **settings:** decouple Admin/Settings/Extensions and add slskd status panel ([8447f99](https://github.com/kevinch3/NicotinD/commit/8447f99afeb0b1c31aaaa15b73f1c4137de51af7))


### Bug Fixes

* **web:** repair AOT build — decorator placement + slskd type re-exports ([ef58a27](https://github.com/kevinch3/NicotinD/commit/ef58a278ea0a21ab30f4e917aac59bf512ef6121))

## [0.1.163](https://github.com/kevinch3/NicotinD/compare/v0.1.162...v0.1.163) (2026-07-08)


### Performance

* **radio:** weight-normalized scoring + embeddings for better matchmaking ([83c2c75](https://github.com/kevinch3/NicotinD/commit/83c2c758b36a6df37d6604eeba3da0b0235ce803))

## [0.1.162](https://github.com/kevinch3/NicotinD/compare/v0.1.161...v0.1.162) (2026-07-08)


### Features

* **analysis:** optional GPU inference via --build-arg GPU=1, with inherent CPU fallback ([dee93da](https://github.com/kevinch3/NicotinD/commit/dee93da24e4688a3619c077f1783a749bad083bf))


### Bug Fixes

* **library-processing:** treat a process restart as a failure-tally session boundary ([6a8ea23](https://github.com/kevinch3/NicotinD/commit/6a8ea23f124b77aa2f8867e3b8f65ea093ca9cf8))

## [0.1.161](https://github.com/kevinch3/NicotinD/compare/v0.1.160...v0.1.161) (2026-07-08)


### Bug Fixes

* **library-processing:** unwedge stuck enrichment backlog + stop stale failure banner ([845f63a](https://github.com/kevinch3/NicotinD/commit/845f63a3ac1950b5bc31d0cf98c2e0790b29c819))

## [0.1.160](https://github.com/kevinch3/NicotinD/compare/v0.1.159...v0.1.160) (2026-07-07)


### Features

* **library-processing:** exclude permanently-broken files + harden the analysis runtime ([520805d](https://github.com/kevinch3/NicotinD/commit/520805d558e916813a6d77b79e24e7b39dae587d))

## [0.1.159](https://github.com/kevinch3/NicotinD/compare/v0.1.158...v0.1.159) (2026-07-07)


### Features

* **library-processing:** diagnose enrichment failures, surface them, report to Sentry ([d3a60b3](https://github.com/kevinch3/NicotinD/commit/d3a60b36bebd8d649e9ffdb952c8aa6ebf3524fa))

## [0.1.158](https://github.com/kevinch3/NicotinD/compare/v0.1.157...v0.1.158) (2026-07-07)


### Bug Fixes

* **api:** detect ALAC hiding in .m4a so it gets standardized to Opus ([b23d2b2](https://github.com/kevinch3/NicotinD/commit/b23d2b220cbcc9b8d64209001284e3fc9294e506))

## [0.1.157](https://github.com/kevinch3/NicotinD/compare/v0.1.156...v0.1.157) (2026-07-07)


### Bug Fixes

* **web:** stop the track-load effect from aborting its own stream loads ([7fc96d1](https://github.com/kevinch3/NicotinD/commit/7fc96d1e5e9d283aee3391e350665b5a1d0b9c3f))

## [0.1.156](https://github.com/kevinch3/NicotinD/compare/v0.1.155...v0.1.156) (2026-07-07)


### Features

* **web:** show success toast when URL acquire job completes ([071a8bf](https://github.com/kevinch3/NicotinD/commit/071a8bf2a6fe693d2127fe6206f2fb5f6eb49584)), closes [#85](https://github.com/kevinch3/NicotinD/issues/85)


### Bug Fixes

* **web:** bypass the Angular service worker for audio stream requests ([034cfab](https://github.com/kevinch3/NicotinD/commit/034cfabe3e15b32e2414dca2d589f01bbad0d5e0)), closes [#87](https://github.com/kevinch3/NicotinD/issues/87)
* **web:** route the standby-preload stream URL through streamUrl too ([7ad07d3](https://github.com/kevinch3/NicotinD/commit/7ad07d377af46e434bb7102014403a8d2e575374))

## [0.1.155](https://github.com/kevinch3/NicotinD/compare/v0.1.154...v0.1.155) (2026-07-07)


### Bug Fixes

* **api:** stop Firefox <audio> from stalling forever on stream requests ([0f1d0b7](https://github.com/kevinch3/NicotinD/commit/0f1d0b7622057bb8427d1100fd29473cfd7fee97))

## [0.1.154](https://github.com/kevinch3/NicotinD/compare/v0.1.153...v0.1.154) (2026-07-07)


### Features

* **web:** add buffered-range segment + gradient helpers ([8923c94](https://github.com/kevinch3/NicotinD/commit/8923c947afd34b50cf35752ed023cf802406fce7))
* **web:** add buffering + bufferedRanges state to PlayerService ([4820888](https://github.com/kevinch3/NicotinD/commit/4820888ec415bae16995d08dd880331961040ddc))
* **web:** current-track indicator with instant click acknowledgment on track rows ([2966053](https://github.com/kevinch3/NicotinD/commit/29660538f28c6a642491f658b4ee5acd2f650b6c))
* **web:** drive buffering state from native audio events ([6f2b728](https://github.com/kevinch3/NicotinD/commit/6f2b728069ee12ae2dc78100c98f5a8dfb3da957))
* **web:** paint buffered ranges band on the seek bar ([29ca727](https://github.com/kevinch3/NicotinD/commit/29ca7275acc162f9679afe281a96cd943ba26322))
* **web:** show buffering spinner on play/pause buttons ([1f96c36](https://github.com/kevinch3/NicotinD/commit/1f96c36c334a704bb2aafb94b04f93effab41254))


### Bug Fixes

* **web:** clear buffering on seeked when the target is already buffered ([c00642c](https://github.com/kevinch3/NicotinD/commit/c00642c6e35a55301f6834915c0485d9bff18918))

## [0.1.153](https://github.com/kevinch3/NicotinD/compare/v0.1.152...v0.1.153) (2026-07-06)


### Bug Fixes

* **web:** pad now-playing sheet header with safe-area-inset-top ([2a46d72](https://github.com/kevinch3/NicotinD/commit/2a46d725227c071f4f39a5dc68820323b8d42aa0))

## [0.1.152](https://github.com/kevinch3/NicotinD/compare/v0.1.151...v0.1.152) (2026-07-06)


### Features

* **api:** opt-in server-side Sentry init helper ([10dd129](https://github.com/kevinch3/NicotinD/commit/10dd129155c45b3173ddc13565bf41b45190ae54))
* **api:** report unknown 500 errors to Sentry ([9ef78b0](https://github.com/kevinch3/NicotinD/commit/9ef78b0d0c3afcac13bed8224e1f41eff3a909c6))
* initialize server Sentry at boot (opt-in via env) ([5414bdc](https://github.com/kevinch3/NicotinD/commit/5414bdc7173e9929edbccccdab4df8c2483cbe70))
* integrate Sentry error tracking and session replay with custom CTA event directive ([6f59143](https://github.com/kevinch3/NicotinD/commit/6f591439ead38be3c279932bd692e007c915ffd6))
* **web:** testable opt-in Sentry init, disabled in dev ([4de7b67](https://github.com/kevinch3/NicotinD/commit/4de7b670fa287c9cf626db65490e69cb4b5093d0))


### Bug Fixes

* preload server Sentry before Hono; drop unused CTA directive ([8a6d3d0](https://github.com/kevinch3/NicotinD/commit/8a6d3d0b5ddce49ae1f9eefe800191a68c30b9c6))

## [0.1.151](https://github.com/kevinch3/NicotinD/compare/v0.1.150...v0.1.151) (2026-07-06)


### Bug Fixes

* resolve circular dependency in AuthService logout ([460aa1a](https://github.com/kevinch3/NicotinD/commit/460aa1af7bdaf6228af48bb8e347e0fdf209d1a1))
* **search:** don't clear query in reset() to preserve advanced toggle ([caa7d87](https://github.com/kevinch3/NicotinD/commit/caa7d87373c663e7f58a469d04564afca1d0f1a7))
* **search:** set networkState to complete on API failure ([315c3a7](https://github.com/kevinch3/NicotinD/commit/315c3a76d79c48f4f451f59245f5786a09dd97c6))
* **web:** clear all user state on logout to prevent data leaks ([abc4f23](https://github.com/kevinch3/NicotinD/commit/abc4f2348605bb96f9d5e5c2a054d007255abc4a))

## [0.1.150](https://github.com/kevinch3/NicotinD/compare/v0.1.149...v0.1.150) (2026-07-06)

## [0.1.149](https://github.com/kevinch3/NicotinD/compare/v0.1.148...v0.1.149) (2026-07-06)


### Bug Fixes

* **web:** migrate dark-island components to themed tokens ([982cc01](https://github.com/kevinch3/NicotinD/commit/982cc018afb23d9693e1cdf089a29971a4c660fc))
* **web:** register unregistered theme utilities (silent no-op classes) ([ea86e51](https://github.com/kevinch3/NicotinD/commit/ea86e511296f525d032d754671c6e5f01ca8ecff))
* **web:** themed status colours for warnings/pills (light-theme contrast) ([b488844](https://github.com/kevinch3/NicotinD/commit/b488844d16476702b38f1b695143e45a7212ec0c))
* **web:** use text-theme-on-accent for text on accent fills ([f6a7d9b](https://github.com/kevinch3/NicotinD/commit/f6a7d9bc9ac8856dbfe4d678ba682e164a621b99))

## [0.1.148](https://github.com/kevinch3/NicotinD/compare/v0.1.147...v0.1.148) (2026-07-06)


### Bug Fixes

* **web:** resolve lyrics overflow, badge contrast, and settings mobile overflow ([d883bbb](https://github.com/kevinch3/NicotinD/commit/d883bbb0a854a8b5d6fd88bf8e1a8255d522b639))

## [0.1.147](https://github.com/kevinch3/NicotinD/compare/v0.1.146...v0.1.147) (2026-07-05)

## [0.1.146](https://github.com/kevinch3/NicotinD/compare/v0.1.145...v0.1.146) (2026-07-04)

## [0.1.145](https://github.com/kevinch3/NicotinD/compare/v0.1.144...v0.1.145) (2026-07-04)


### Performance

* **web:** cache whole-library reads (artists, genres) ([0ebf753](https://github.com/kevinch3/NicotinD/commit/0ebf7533d26faf1c5b8d5bdd38689af85cd73f10))

## [0.1.144](https://github.com/kevinch3/NicotinD/compare/v0.1.143...v0.1.144) (2026-07-04)


### Performance

* **db:** tune SQLite pragmas, add grid index, cache suppression scan ([26545f6](https://github.com/kevinch3/NicotinD/commit/26545f68655e46d3123a7475b710fbd4e1221112))
* **scanner:** incremental tag cache skips re-parsing unchanged files ([03646ea](https://github.com/kevinch3/NicotinD/commit/03646ea618f2d4efb82870ebf7938eafe5624479))
* **web:** render-window large lists + debounce list search ([2edbe59](https://github.com/kevinch3/NicotinD/commit/2edbe5962301fac173b583fa968f71a904a22cb7))

## [0.1.143](https://github.com/kevinch3/NicotinD/compare/v0.1.142...v0.1.143) (2026-07-04)


### Bug Fixes

* **web:** provision CHANGELOG.md into Docker build so changelog modal isn't empty ([ac269ef](https://github.com/kevinch3/NicotinD/commit/ac269ef4ad7fa1959f779a6d03babad177d5d50b))

## [0.1.142](https://github.com/kevinch3/NicotinD/compare/v0.1.141...v0.1.142) (2026-07-03)


### Features

* **presence:** admin-only presence tracking via HTTP heartbeats ([abe9cd2](https://github.com/kevinch3/NicotinD/commit/abe9cd243177c91f0a1f20df5779c2f6caefeb26))

## [0.1.141](https://github.com/kevinch3/NicotinD/compare/v0.1.140...v0.1.141) (2026-07-03)


### Features

* **api:** native auto-acquisition loop over Lidarr wanted/missing ([5cbc6ba](https://github.com/kevinch3/NicotinD/commit/5cbc6ba5a638c318226ef48dcaf808edc80ca2d5))

## [0.1.140](https://github.com/kevinch3/NicotinD/compare/v0.1.139...v0.1.140) (2026-07-03)


### Features

* **analysis:** essentia audio-analysis sidecar (packages/analysis) ([73de8e6](https://github.com/kevinch3/NicotinD/commit/73de8e6c6a43059f86ccb9c7926dae59ffa30089))
* **library:** audio-features enrichment task wired to the analysis sidecar ([721d400](https://github.com/kevinch3/NicotinD/commit/721d4009823e9482e0abea5714074fd66d4e7e7a))
* **library:** perceptual feature storage + ffmpeg energy/loudness enrichment task ([c787c8e](https://github.com/kevinch3/NicotinD/commit/c787c8e5e81fe5881003eea7f34514d0fd56c7e0))
* **radio:** score and sequence on the perceptual features ([18fc725](https://github.com/kevinch3/NicotinD/commit/18fc725fca79dbdab9c63c5b6e0715323eedd024))
* **web:** show key + perceptual features in the track-info drawer ([911fd6c](https://github.com/kevinch3/NicotinD/commit/911fd6c3c93af46a06c42ee0709d30a84ea29210))


### Bug Fixes

* **library:** make Vorbis-family tag writes actually work + opus decode in sidecar ([1319826](https://github.com/kevinch3/NicotinD/commit/13198268979ef5987e7dd89c61e3fa2abbda63b4))

## [0.1.139](https://github.com/kevinch3/NicotinD/compare/v0.1.138...v0.1.139) (2026-07-03)


### Bug Fixes

* **docker:** install libvips-dev for sharp in web-builder stage ([b8d0d58](https://github.com/kevinch3/NicotinD/commit/b8d0d5862ed734cea1ddbaac635e76416db4a89a))
* **docker:** skip postinstall scripts in web-builder stage ([bd9d829](https://github.com/kevinch3/NicotinD/commit/bd9d8298e97f091cacf0c2e14def97fecde853cc))
* **web:** add type assertion for changelog.json import ([c9f10af](https://github.com/kevinch3/NicotinD/commit/c9f10af8e7b21da4f3a5efb219d91861763bc587))
* **web:** wrap artist image menu in positioned container ([88fa5c8](https://github.com/kevinch3/NicotinD/commit/88fa5c8424062967f3f009aa7bf9adfec4d31b7e))

## [0.1.138](https://github.com/kevinch3/NicotinD/compare/v0.1.137...v0.1.138) (2026-07-03)


### Bug Fixes

* **web:** handle missing CHANGELOG.md in Docker build + add OAuth docs ([34572a2](https://github.com/kevinch3/NicotinD/commit/34572a2c7434dc0cc2dd862c1eaef4a4e5dea12c))

## [0.1.137](https://github.com/kevinch3/NicotinD/compare/v0.1.136...v0.1.137) (2026-07-03)


### Features

* **web:** changelog modal on version click + fix hardcoded API version ([db592d7](https://github.com/kevinch3/NicotinD/commit/db592d76e0344435284995a07b0a7a9b777f389f))


### Bug Fixes

* **web:** add pretest hook to generate changelog.json before vitest ([bb9a170](https://github.com/kevinch3/NicotinD/commit/bb9a17070db70a89a1ebfb8f930754f97d56030c))

## [0.1.136](https://github.com/kevinch3/NicotinD/compare/v0.1.135...v0.1.136) (2026-07-02)


### Features

* **onboarding:** expanded setup wizard and first-login welcome banner ([6011a35](https://github.com/kevinch3/NicotinD/commit/6011a355da17dafa38631cf90a76187d0f1e4426))


### Bug Fixes

* **e2e:** add type=button to setup wizard buttons; wait for API 201 response ([9e66be8](https://github.com/kevinch3/NicotinD/commit/9e66be88ba065461f10bc39a74e6771370aee2d0))
* **onboarding:** enter app after setup + isolate wizard e2e on a fresh server ([bba3bdb](https://github.com/kevinch3/NicotinD/commit/bba3bdb48febc1565b07d1685cd958be19e26a74))

## [0.1.135](https://github.com/kevinch3/NicotinD/compare/v0.1.134...v0.1.135) (2026-07-02)


### Bug Fixes

* **artists:** admin delete on the Songs tab for albumless files ([6930a32](https://github.com/kevinch3/NicotinD/commit/6930a32609cadaac038ecf15b6a0ac27c3873b04))

## [0.1.134](https://github.com/kevinch3/NicotinD/compare/v0.1.133...v0.1.134) (2026-07-02)


### Bug Fixes

* **artists:** add hunt loading feedback + cover art timing fix ([b337f57](https://github.com/kevinch3/NicotinD/commit/b337f57951459aee704a4286d24ff2bab3d51ab1))

## [0.1.133](https://github.com/kevinch3/NicotinD/compare/v0.1.132...v0.1.133) (2026-07-02)


### Features

* **downloads:** expose destination albumId for deep-linking downloads ([11313cf](https://github.com/kevinch3/NicotinD/commit/11313cfe3f4d86817f465dacc76014981070e1c4))
* **library:** album-scoped reconcile scan + orphan-row prune ([816b607](https://github.com/kevinch3/NicotinD/commit/816b60743845c48e6855f96670c689b8cde8a6ba))
* **library:** organizer runs tag-aware reconcile, reports deleted paths + album dirs ([f7e5310](https://github.com/kevinch3/NicotinD/commit/f7e53102acaf63bf4a225daf7bf81dd6f450a441))
* **library:** reconcile whole album at download→library seam for both ingests ([4beab80](https://github.com/kevinch3/NicotinD/commit/4beab80bd909355bfe94617edad71fdf2c929e26))
* **library:** tag/title-aware album-folder reconciler (pure core) ([5257a4a](https://github.com/kevinch3/NicotinD/commit/5257a4a1f4827ba2cba37a4289d991948d602087))

## [0.1.132](https://github.com/kevinch3/NicotinD/compare/v0.1.131...v0.1.132) (2026-07-02)


### Features

* **playlists:** recipe-driven auto shelves + Radio-scored seed generator ([088a7ea](https://github.com/kevinch3/NicotinD/commit/088a7ea7db8c2cce6a34a5eff9f2075d49c402f9))

## [0.1.131](https://github.com/kevinch3/NicotinD/compare/v0.1.130...v0.1.131) (2026-07-01)


### Bug Fixes

* **web:** make search source chips & artist pills theme-aware ([5be6da5](https://github.com/kevinch3/NicotinD/commit/5be6da59a4efeb17402c8b208160d35cd08f0f8c))

## [0.1.130](https://github.com/kevinch3/NicotinD/compare/v0.1.129...v0.1.130) (2026-07-01)

## [0.1.129](https://github.com/kevinch3/NicotinD/compare/v0.1.128...v0.1.129) (2026-07-01)


### Features

* **web:** add AutoHuntService — headless hunt with countdown toast ([b5584b8](https://github.com/kevinch3/NicotinD/commit/b5584b88908b17da75b54f676c559fcd5e9766d9))
* **web:** add ToastOutletComponent, mount at app root ([bf7ace1](https://github.com/kevinch3/NicotinD/commit/bf7ace17df281d438289b104d4a2a54e8bfbc350))
* **web:** add ToastService with countdown and auto-dismiss ([36b8b1f](https://github.com/kevinch3/NicotinD/commit/36b8b1f1d2a47b274c25adec19dcb3c240e004ff))
* **web:** wire AutoHuntService into Find Album flow ([545cdfa](https://github.com/kevinch3/NicotinD/commit/545cdfac28b5b461b2fab48efd19093cc584ddb4))


### Bug Fixes

* **web:** dismiss actions close toast; enforce capacity cap with all-countdown toasts ([9c4faca](https://github.com/kevinch3/NicotinD/commit/9c4faca46c7edebea6eb9ea7a03f14004bebab11))
* **web:** never arm a timer for a dropped over-capacity toast ([19f1a2c](https://github.com/kevinch3/NicotinD/commit/19f1a2c780c12b3c21f2ed881afe22e8eb51a2af))

## [0.1.128](https://github.com/kevinch3/NicotinD/compare/v0.1.127...v0.1.128) (2026-07-01)

## [0.1.127](https://github.com/kevinch3/NicotinD/compare/v0.1.126...v0.1.127) (2026-07-01)


### Performance

* **web:** hold cover gradient until image loads, fix empty-state flash on tab switch ([85d42fb](https://github.com/kevinch3/NicotinD/commit/85d42fb1aaa73b7aa70daa3a934ca38bc03d30ae))

## [0.1.126](https://github.com/kevinch3/NicotinD/compare/v0.1.125...v0.1.126) (2026-07-01)


### Features

* multi-artist support with parsing, join tables, and linked UI ([e832c17](https://github.com/kevinch3/NicotinD/commit/e832c179f35f4e2fb5b1dea5c081f0b82cc6b74e))


### Bug Fixes

* lint unused var and e2e strict-mode violation from multi-artist links ([76f1641](https://github.com/kevinch3/NicotinD/commit/76f1641d38d734d895cd96e28b6d56589afa0211))

## [0.1.125](https://github.com/kevinch3/NicotinD/compare/v0.1.124...v0.1.125) (2026-07-01)


### Features

* va compilation handling with detection, per-track artists, and dedicated UI ([a884e51](https://github.com/kevinch3/NicotinD/commit/a884e510b11c5360790b4d3b89d6cc9d50d420d9))

## [0.1.124](https://github.com/kevinch3/NicotinD/compare/v0.1.123...v0.1.124) (2026-06-30)


### Features

* metadata-driven smart radio using BPM, key, and genre scoring ([a441861](https://github.com/kevinch3/NicotinD/commit/a4418616efaf04dd733d4e4e166a2997634bc637))

## [0.1.123](https://github.com/kevinch3/NicotinD/compare/v0.1.122...v0.1.123) (2026-06-30)

## [0.1.122](https://github.com/kevinch3/NicotinD/compare/v0.1.121...v0.1.122) (2026-06-30)


### Features

* real artist portraits with auto-fill + manual override ([90100f3](https://github.com/kevinch3/NicotinD/commit/90100f35a0ec5a0ac97a925b4085450e3d1f17d8))

## [0.1.121](https://github.com/kevinch3/NicotinD/compare/v0.1.120...v0.1.121) (2026-06-29)


### Bug Fixes

* load stored bpm/genre in track info sheet opened from player ([1942788](https://github.com/kevinch3/NicotinD/commit/194278840211cb9eda8a99ea5aee663e7985eab4))

## [0.1.120](https://github.com/kevinch3/NicotinD/compare/v0.1.119...v0.1.120) (2026-06-29)


### Bug Fixes

* stop "Complete Album" duplicating tracks + strengthen per-track hunt ([717e0c4](https://github.com/kevinch3/NicotinD/commit/717e0c472e41c8a814f5fe45fbe408b670257adf))

## [0.1.119](https://github.com/kevinch3/NicotinD/compare/v0.1.118...v0.1.119) (2026-06-29)


### Features

* implement fullscreen karaoke mode with synchronized lyrics display and playback controls ([3f41beb](https://github.com/kevinch3/NicotinD/commit/3f41beb4ded21a411934fc0813878c88c28073e8))

## [0.1.118](https://github.com/kevinch3/NicotinD/compare/v0.1.117...v0.1.118) (2026-06-29)


### Bug Fixes

* prevent app crashes by validating artwork URLs before native processing ([60938fb](https://github.com/kevinch3/NicotinD/commit/60938fb766ceae9dd6fbf5fdd4a64e5e9b72f23a))

## [0.1.117](https://github.com/kevinch3/NicotinD/compare/v0.1.116...v0.1.117) (2026-06-27)


### Features

* **search:** artist pill opens the artist or loads their discography ([9eef0c3](https://github.com/kevinch3/NicotinD/commit/9eef0c3ab9e181915e6d0eff40bf2c5b00778c70))

## [0.1.116](https://github.com/kevinch3/NicotinD/compare/v0.1.115...v0.1.116) (2026-06-26)


### Bug Fixes

* **transcode:** don't crash library migration on a pre-existing opus acquisitions row ([4e1b044](https://github.com/kevinch3/NicotinD/commit/4e1b044a660a38848ba32b7c88790835c786b649))

## [0.1.115](https://github.com/kevinch3/NicotinD/compare/v0.1.114...v0.1.115) (2026-06-26)


### Features

* **scripts:** add --no-trim to repair-album-folders (consolidate without dropping remixes) ([bc52f36](https://github.com/kevinch3/NicotinD/commit/bc52f360b0f6628777b7eb88a65265a4fdf118ac))

## [0.1.114](https://github.com/kevinch3/NicotinD/compare/v0.1.113...v0.1.114) (2026-06-25)


### Features

* **library:** on-disk edition consolidation, in-flight download suppression, default-on Opus ([e84a03a](https://github.com/kevinch3/NicotinD/commit/e84a03a746016f9e69db13037e5f9300ecc7fa4d))

## [0.1.113](https://github.com/kevinch3/NicotinD/compare/v0.1.112...v0.1.113) (2026-06-25)

## [0.1.112](https://github.com/kevinch3/NicotinD/compare/v0.1.111...v0.1.112) (2026-06-25)


### Features

* musical key analyzer + enrichment durability fix ([7adbd46](https://github.com/kevinch3/NicotinD/commit/7adbd4668467e65403973117b80b76a11f93b3c0))

## [0.1.111](https://github.com/kevinch3/NicotinD/compare/v0.1.110...v0.1.111) (2026-06-24)


### Features

* windowed background library enrichment (BPM/genre) ([be35f97](https://github.com/kevinch3/NicotinD/commit/be35f9779a234bcc854a92931575341af945375e))

## [0.1.110](https://github.com/kevinch3/NicotinD/compare/v0.1.109...v0.1.110) (2026-06-24)


### Features

* unify bottom-chrome stacking, scroll-lock full-screen sheets, fold downloads badge into nav ([a724f57](https://github.com/kevinch3/NicotinD/commit/a724f574c68c0febed34e800dc3e3c28dd0c8b89))


### Bug Fixes

* **web:** register bg-theme-muted utility so the grab notch isn't transparent ([176ecf3](https://github.com/kevinch3/NicotinD/commit/176ecf3056614c20e8722c14a1e055991ba15560))

## [0.1.109](https://github.com/kevinch3/NicotinD/compare/v0.1.108...v0.1.109) (2026-06-24)


### Features

* fix playlist sharing + server-side OG link previews ([86216b4](https://github.com/kevinch3/NicotinD/commit/86216b4604cc464f022a152aec75a3fa3aecfdbc))

## [0.1.108](https://github.com/kevinch3/NicotinD/compare/v0.1.107...v0.1.108) (2026-06-24)


### Features

* album cover picker + drop redundant per-track thumbnails ([4fd62c7](https://github.com/kevinch3/NicotinD/commit/4fd62c7fdf946aa98b7eb1642df05d05ad066f73))
* bulk BPM/genre backfill scripts ([6221c7f](https://github.com/kevinch3/NicotinD/commit/6221c7f1761b02cabed2d0ff52118a5547622a96))

## [0.1.107](https://github.com/kevinch3/NicotinD/compare/v0.1.106...v0.1.107) (2026-06-23)


### Features

* on-demand lyrics via a metadata-kind plugin (LRCLIB) ([974aa03](https://github.com/kevinch3/NicotinD/commit/974aa037c6e29e50fe6d9f43f219283d42cc1859))

## [0.1.106](https://github.com/kevinch3/NicotinD/compare/v0.1.105...v0.1.106) (2026-06-23)


### Features

* artist songs tab, playlist sharing, faster thumbnails, viewport-safe menus ([8510b17](https://github.com/kevinch3/NicotinD/commit/8510b1717bcc475a25d133e0b17f9758ee98fd96))

## [0.1.105](https://github.com/kevinch3/NicotinD/compare/v0.1.104...v0.1.105) (2026-06-23)


### Features

* curated playlists with gradient covers ([024ab10](https://github.com/kevinch3/NicotinD/commit/024ab1082e053e5075720e94d14f296600f75c89))

## [0.1.104](https://github.com/kevinch3/NicotinD/compare/v0.1.103...v0.1.104) (2026-06-22)


### Features

* album-hunt-modal ([5e6edc2](https://github.com/kevinch3/NicotinD/commit/5e6edc22c536f44e36a780cbf3126a6cded04da5))


### Bug Fixes

* **web:** add missing hunt-download-outcome module ([5d42dc3](https://github.com/kevinch3/NicotinD/commit/5d42dc3afd78083cf0c8c942b0c43fe9ace65bd9))

## [0.1.103](https://github.com/kevinch3/NicotinD/compare/v0.1.102...v0.1.103) (2026-06-22)


### Features

* **library:** quality auditor with pollution cleanup, re-tag & offline year backfill ([21fc3c9](https://github.com/kevinch3/NicotinD/commit/21fc3c9d36c2a3faf62093b06bd992eb438fc968))

## [0.1.102](https://github.com/kevinch3/NicotinD/compare/v0.1.101...v0.1.102) (2026-06-22)


### Features

* **acquire:** source-agnostic candidate model, blended search + hunt aggregation ([758443d](https://github.com/kevinch3/NicotinD/commit/758443dea4513d072cb9849b51bb1702ae591ed9))
* **hunt:** blend archive.org + Spotify into one chip-labelled list in the album-hunt modal ([6618a54](https://github.com/kevinch3/NicotinD/commit/6618a54f7f8e50c2d2c554824b5cfe2cc50eb140))
* **search:** blended source-agnostic results list with source chips ([e94bd87](https://github.com/kevinch3/NicotinD/commit/e94bd87ad168b9f096f8fed545a7216dccc98b6e))

## [0.1.101](https://github.com/kevinch3/NicotinD/compare/v0.1.100...v0.1.101) (2026-06-21)


### Bug Fixes

* **settings:** return empty config when secrets.json is absent ([9989aed](https://github.com/kevinch3/NicotinD/commit/9989aed2321d61f320d3a38e2d05494bced8ebda))

## [0.1.100](https://github.com/kevinch3/NicotinD/compare/v0.1.99...v0.1.100) (2026-06-21)

## [0.1.99](https://github.com/kevinch3/NicotinD/compare/v0.1.98...v0.1.99) (2026-06-20)


### Bug Fixes

* **ios:** reclaim Now Playing session after an audio interruption ([6c22109](https://github.com/kevinch3/NicotinD/commit/6c22109db1b6154ee8f380619399763ed49dbb49))

## [0.1.98](https://github.com/kevinch3/NicotinD/compare/v0.1.97...v0.1.98) (2026-06-20)


### Bug Fixes

* **ios:** make the lock-screen Now Playing card work via native session ownership ([33c6464](https://github.com/kevinch3/NicotinD/commit/33c64645d820ba50e91a13c7f288f293be4afbcb))

## [0.1.97](https://github.com/kevinch3/NicotinD/compare/v0.1.96...v0.1.97) (2026-06-20)


### Features

* **auth:** sliding 30d sessions + vibrant glassmorphic login ([06b0d06](https://github.com/kevinch3/NicotinD/commit/06b0d066e8a8d78c471a0067a0090b199d0893ed))

## [0.1.96](https://github.com/kevinch3/NicotinD/compare/v0.1.95...v0.1.96) (2026-06-20)


### Bug Fixes

* **ci:** force-fetch tags on deploy so a divergent local tag can't block it ([e066616](https://github.com/kevinch3/NicotinD/commit/e06661627c24fcb0fea38b812175754a76b28f68))

## [0.1.95](https://github.com/kevinch3/NicotinD/compare/v0.1.94...v0.1.95) (2026-06-20)


### Features

* **spotify:** metadata fallback lane with download via spotDL ([259acac](https://github.com/kevinch3/NicotinD/commit/259acac83c3df3eed18dfd091b7ef63c886d1bba))

## [0.1.94](https://github.com/kevinch3/NicotinD/compare/v0.1.93...v0.1.94) (2026-06-18)

## [0.1.93](https://github.com/kevinch3/NicotinD/compare/v0.1.92...v0.1.93) (2026-06-18)


### Bug Fixes

* **web:** truncate long download titles instead of stretching the row ([fc506d6](https://github.com/kevinch3/NicotinD/commit/fc506d6b42bc515d85bba94d2576565f5a8347a6))

## [0.1.92](https://github.com/kevinch3/NicotinD/compare/v0.1.91...v0.1.92) (2026-06-18)

## [0.1.91](https://github.com/kevinch3/NicotinD/compare/v0.1.90...v0.1.91) (2026-06-18)


### Features

* **mobile:** iOS Now Playing card via native MPNowPlayingInfoCenter plugin ([b149d5d](https://github.com/kevinch3/NicotinD/commit/b149d5d9bd34120e238ef55ed73e4d386478a2f4))


### Bug Fixes

* **web:** mobile two-column player, iOS notch safe-area, contained download rows ([b98259c](https://github.com/kevinch3/NicotinD/commit/b98259c18a7926213cf7f1b525d4f166e1ec2830))

## [0.1.90](https://github.com/kevinch3/NicotinD/compare/v0.1.89...v0.1.90) (2026-06-18)


### Features

* **mobile:** brand native app icon and splash with the NicotinD mark ([a765978](https://github.com/kevinch3/NicotinD/commit/a7659781a897470f11469e2cfea2ae2952e643a4))


### Bug Fixes

* **api:** make transcoded streams seekable via a disk cache ([600f763](https://github.com/kevinch3/NicotinD/commit/600f76371fe1099cccb22a0345673de4f4f965b6))
* **web:** disable double-tap zoom and wire the mini-player grab hatch ([468c313](https://github.com/kevinch3/NicotinD/commit/468c3132ac297093f4791b8e31540543a45bc76d))

## [0.1.89](https://github.com/kevinch3/NicotinD/compare/v0.1.88...v0.1.89) (2026-06-18)


### Features

* **api:** tighten archive.org lane and show track count / album-single ([82765e7](https://github.com/kevinch3/NicotinD/commit/82765e770df51fc1e8a9603013fdb1bde2a8d8fb))
* **web:** raw-network fallback when an album isn't in Lidarr discography ([9df6246](https://github.com/kevinch3/NicotinD/commit/9df62467b05f75369bf6b42f5021978f81c75f0e))
* **web:** resolve artist link by name for network-played tracks ([ae52cc1](https://github.com/kevinch3/NicotinD/commit/ae52cc1cd0b9fbce26fcbdfef9f679b58bde9018))


### Bug Fixes

* **metadata:** drop placeholder artist from the fix/optimize query ([3915a8d](https://github.com/kevinch3/NicotinD/commit/3915a8d5c5bc98bb9cd58d18db880b4a9eeb672a))

## [0.1.88](https://github.com/kevinch3/NicotinD/compare/v0.1.87...v0.1.88) (2026-06-17)


### Features

* **mobile:** add iOS app build (Capacitor) + feasibility assessment ([49b0185](https://github.com/kevinch3/NicotinD/commit/49b01856a3c0f6fcf5daa2745be666aa30c37f1a))

## [0.1.87](https://github.com/kevinch3/NicotinD/compare/v0.1.86...v0.1.87) (2026-06-17)


### Bug Fixes

* **web:** artist link resolves to artist page from search-played tracks ([3c71309](https://github.com/kevinch3/NicotinD/commit/3c71309b4723b6bde11fe2e37cdfcd6ee25a791b))

## [0.1.86](https://github.com/kevinch3/NicotinD/compare/v0.1.85...v0.1.86) (2026-06-17)


### Features

* **mobile:** system playback controls + background audio ([9adc65b](https://github.com/kevinch3/NicotinD/commit/9adc65b584fc92b6bc808521fe6416c7aec5b9b8))


### Bug Fixes

* **web:** button/heading contrast on light themes ([4990830](https://github.com/kevinch3/NicotinD/commit/4990830fecac5c5e28980db0a6d9121eb3db1391))

## [0.1.85](https://github.com/kevinch3/NicotinD/compare/v0.1.84...v0.1.85) (2026-06-17)


### Bug Fixes

* **mobile:** resolve gradle versionCode parsing (space-before-paren) ([8e3f238](https://github.com/kevinch3/NicotinD/commit/8e3f23841e947ee8206d1bd766f8b2775a189cdc))

## [0.1.84](https://github.com/kevinch3/NicotinD/compare/v0.1.83...v0.1.84) (2026-06-17)


### Features

* **mobile:** android app via Capacitor wrap of the web UI ([6d6243d](https://github.com/kevinch3/NicotinD/commit/6d6243d61bef6da2fd4cdd48a4ceabf177a90d4d))

## [0.1.83](https://github.com/kevinch3/NicotinD/compare/v0.1.82...v0.1.83) (2026-06-17)


### Bug Fixes

* **archive:** improve archive.org lane precision (exclude non-music, sort by popularity, dedupe) ([b6253df](https://github.com/kevinch3/NicotinD/commit/b6253df56e05cc024363678f909ae810e5128ec9))

## [0.1.82](https://github.com/kevinch3/NicotinD/compare/v0.1.81...v0.1.82) (2026-06-15)


### Features

* **library:** user-driven metadata fix (correct artist/album, confirm candidates) ([5b4b24e](https://github.com/kevinch3/NicotinD/commit/5b4b24e919f1dfcf6732c31c9c483f72ecdac1d7))

## [0.1.81](https://github.com/kevinch3/NicotinD/compare/v0.1.80...v0.1.81) (2026-06-15)


### Bug Fixes

* **web:** keep mini-player controls in a deterministic position ([d0b3fd8](https://github.com/kevinch3/NicotinD/commit/d0b3fd81c458f94021639038ff6c2691f69c8c81))

## [0.1.80](https://github.com/kevinch3/NicotinD/compare/v0.1.79...v0.1.80) (2026-06-15)

## [0.1.79](https://github.com/kevinch3/NicotinD/compare/v0.1.78...v0.1.79) (2026-06-15)


### Features

* **catalog:** load artist discography on demand (A6 deep fix) ([2284483](https://github.com/kevinch3/NicotinD/commit/2284483c39fc5b3f20b28e5ea24c3154ebc3529f))
* **hunt:** per-track hunter as the album-hunt 0-candidate fallback (C1, F2) ([798f151](https://github.com/kevinch3/NicotinD/commit/798f15157e653ccfb27eb0ddcff1d1946888740e))


### Bug Fixes

* **web:** dedupe near-identical network folders across peers (A7) ([4e86a78](https://github.com/kevinch3/NicotinD/commit/4e86a78c1cbcf0581779faa8f6d57e05c3dc8db5))
* **web:** show peer-response progress during network search (C2); assess C3 ([f71afcb](https://github.com/kevinch3/NicotinD/commit/f71afcb3f1ff1a3648ea45dbcfe24278a39a9418))

## [0.1.78](https://github.com/kevinch3/NicotinD/compare/v0.1.77...v0.1.78) (2026-06-15)


### Bug Fixes

* **web:** add visible Track-info button on Now Playing (G4) ([3ce9eda](https://github.com/kevinch3/NicotinD/commit/3ce9eda64fee7523fdb1ac88cf52ab209f02a2ef))
* **web:** clamp track context menu to the viewport (G6) ([a8ace46](https://github.com/kevinch3/NicotinD/commit/a8ace4677b262fe12ba4c2eb6d37e63a873d8aa2))
* **web:** label the library album count + de-crowd mode tabs (G7) ([b83446f](https://github.com/kevinch3/NicotinD/commit/b83446f81f547e8c67eeb696527e71e225d61538))

## [0.1.77](https://github.com/kevinch3/NicotinD/compare/v0.1.76...v0.1.77) (2026-06-15)


### Bug Fixes

* **catalog:** suppress junk album cards for a matched artist, guide to network (A6) ([e49b973](https://github.com/kevinch3/NicotinD/commit/e49b9738084e966a7f662f835eca92d95821b07f))
* **web:** album-detail action row wraps so primary Play isn't clipped (G1) ([48bddc5](https://github.com/kevinch3/NicotinD/commit/48bddc56a6d396256885e803f8e8e498c795491d))
* **web:** now-playing covers use app-cover-art fallback, not broken imgs (G2) ([eba93cd](https://github.com/kevinch3/NicotinD/commit/eba93cd47d7a46d6c14600ab0821e446125e401d))
* **web:** rank network folders + surface format, fix "Unknown bitrate" (A7) ([90a6cad](https://github.com/kevinch3/NicotinD/commit/90a6cad9d5fd2c60d4abaa9ebd7a3cba669e2bd2))
* **web:** track-info sheet shows song identity header (G3) ([1a2279a](https://github.com/kevinch3/NicotinD/commit/1a2279a4570537c85e63d922d39a8f613f0b3416))

## [0.1.76](https://github.com/kevinch3/NicotinD/compare/v0.1.75...v0.1.76) (2026-06-14)


### Features

* **library:** audio standardization, track analysis & metadata optimization ([13aa660](https://github.com/kevinch3/NicotinD/commit/13aa6607dccd750839d5c5afe16d8a5c7ca465f9))


### Bug Fixes

* **acquire:** spotdl progress never advances + premature done state ([e6f30d9](https://github.com/kevinch3/NicotinD/commit/e6f30d908b0e51d3ab1238acc2bfba0903361abb))
* **web:** native-range seek bar, e-ink legibility, branded favicon ([793458f](https://github.com/kevinch3/NicotinD/commit/793458f2d46ba282ff3eecb5ce6a8e0ab3efabcc))

## [0.1.75](https://github.com/kevinch3/NicotinD/compare/v0.1.74...v0.1.75) (2026-06-14)


### Bug Fixes

* **library:** stop duplicated albums in grid during active downloads ([e49f190](https://github.com/kevinch3/NicotinD/commit/e49f1902b27ed7c549e8028898e46d3713761eca))

## [0.1.74](https://github.com/kevinch3/NicotinD/compare/v0.1.73...v0.1.74) (2026-06-14)


### Features

* **downloads:** unified Active feed with method, stage, timing and storage path ([d3111b5](https://github.com/kevinch3/NicotinD/commit/d3111b5565be7d89890e3de6c4d2be9060c6c3d2))
* **search:** demote raw network search behind Advanced, simplify acquire UX ([ef6287d](https://github.com/kevinch3/NicotinD/commit/ef6287db877d52c34be541b07f1544ab8315a6c2))

## [0.1.73](https://github.com/kevinch3/NicotinD/compare/v0.1.72...v0.1.73) (2026-06-14)


### Features

* **acquisition:** track per-file provenance + pipeline stages, surface on tracks ([62a313c](https://github.com/kevinch3/NicotinD/commit/62a313c93cf5c71948d3813cf134d5917c4a62ed))

## [0.1.72](https://github.com/kevinch3/NicotinD/compare/v0.1.71...v0.1.72) (2026-06-14)


### Features

* **web:** song-first 'Songs' lane for network search ([b393984](https://github.com/kevinch3/NicotinD/commit/b3939840c35ad58a4582b4344bac9ea09bdd1948))

## [0.1.71](https://github.com/kevinch3/NicotinD/compare/v0.1.70...v0.1.71) (2026-06-14)


### Bug Fixes

* **web:** surface the server's reason when album-hunt prep fails ([d3ec578](https://github.com/kevinch3/NicotinD/commit/d3ec578481c99b291957e732e0af737d0cb57df0))

## [0.1.70](https://github.com/kevinch3/NicotinD/compare/v0.1.69...v0.1.70) (2026-06-13)


### Bug Fixes

* **acquire:** ingest downloaded tracks on non-zero yt-dlp exit ([1dc8a02](https://github.com/kevinch3/NicotinD/commit/1dc8a02b336f6a8bf36ee320b60154dc94ceac39))

## [0.1.69](https://github.com/kevinch3/NicotinD/compare/v0.1.68...v0.1.69) (2026-06-13)


### Bug Fixes

* **acquire:** keep partly-unavailable playlists instead of failing whole job ([5e0fcfa](https://github.com/kevinch3/NicotinD/commit/5e0fcfa7dedbf9524fcdd32c98f457e319eb2b78))

## [0.1.68](https://github.com/kevinch3/NicotinD/compare/v0.1.67...v0.1.68) (2026-06-13)


### Features

* **acquire:** show playlist name as acquire job label ([265535f](https://github.com/kevinch3/NicotinD/commit/265535f7b3f818393e330afdaa8246ed1c8ae85d))

## [0.1.67](https://github.com/kevinch3/NicotinD/compare/v0.1.66...v0.1.67) (2026-06-13)


### Bug Fixes

* **plugins:** register specific-URL plugins before yt-dlp catch-all ([4a997ba](https://github.com/kevinch3/NicotinD/commit/4a997ba6d8c64f2a35bc31f0f6c2559b99af6601))

## [0.1.66](https://github.com/kevinch3/NicotinD/compare/v0.1.65...v0.1.66) (2026-06-13)

## [0.1.65](https://github.com/kevinch3/NicotinD/compare/v0.1.64...v0.1.65) (2026-06-13)


### Features

* **web:** bulk delete + shift-click range selection in multiselect ([a4030cc](https://github.com/kevinch3/NicotinD/commit/a4030cc44f4ed473b4953717776012f54194b3c0))

## [0.1.64](https://github.com/kevinch3/NicotinD/compare/v0.1.63...v0.1.64) (2026-06-13)


### Bug Fixes

* address E2E playground findings (deletion residue, catalog resolve, archive search) ([953cb08](https://github.com/kevinch3/NicotinD/commit/953cb08e4b4b558b458f73d2f7ef85fe826af0e8))
* **catalog:** scope album cards to matched artist, dedupe artist pills ([d0bc469](https://github.com/kevinch3/NicotinD/commit/d0bc469febec1e1ce504d0ef909c1efc8b91a120))

## [0.1.63](https://github.com/kevinch3/NicotinD/compare/v0.1.62...v0.1.63) (2026-06-13)


### Features

* **plugins:** add archive.org acquisition plugin + hunt/search surfaces ([7ae0170](https://github.com/kevinch3/NicotinD/commit/7ae0170df55c005def5a77d19c9437f0929b81c4))

## [0.1.62](https://github.com/kevinch3/NicotinD/compare/v0.1.61...v0.1.62) (2026-06-13)


### Bug Fixes

* **docker:** copy packages/e2e/package.json in both build stages ([57b4ce3](https://github.com/kevinch3/NicotinD/commit/57b4ce39aea923bbfeb1a9b6b7eee553e2e5c108))

## [0.1.61](https://github.com/kevinch3/NicotinD/compare/v0.1.60...v0.1.61) (2026-06-13)

## [0.1.60](https://github.com/kevinch3/NicotinD/compare/v0.1.59...v0.1.60) (2026-06-13)


### Bug Fixes

* **web:** keep last track loaded at end of queue ([a200235](https://github.com/kevinch3/NicotinD/commit/a200235ab03bb429af40554b023aa95fd4aa9006))
* **web:** mobile bottom chrome layering, safe-area insets, seekable edge bar ([3fc5b94](https://github.com/kevinch3/NicotinD/commit/3fc5b94bcf43286937cabbd8753c31f9279e0bae))

## [0.1.59](https://github.com/kevinch3/NicotinD/compare/v0.1.58...v0.1.59) (2026-06-05)


### Features

* **web:** fillable playlists from any track list + per-collection offline downloads ([56a31e1](https://github.com/kevinch3/NicotinD/commit/56a31e1fffa4e7b62a7426900a8886ba46c822d4))


### Bug Fixes

* **streaming:** bound remote cover fetch and cache cover responses ([e4f78e0](https://github.com/kevinch3/NicotinD/commit/e4f78e0acbfe4ef93f097b99a4dbfaa7b800d0ea))

## [0.1.58](https://github.com/kevinch3/NicotinD/compare/v0.1.57...v0.1.58) (2026-06-04)


### Features

* **web:** re-enable offline downloads for albums, playlists & genres ([7c09eb3](https://github.com/kevinch3/NicotinD/commit/7c09eb33f3aae9a4750f851fa23d5d3985e3964a))

## [0.1.57](https://github.com/kevinch3/NicotinD/compare/v0.1.56...v0.1.57) (2026-06-04)

## [0.1.56](https://github.com/kevinch3/NicotinD/compare/v0.1.55...v0.1.56) (2026-06-04)


### Bug Fixes

* **web:** prevent automatic library refreshes and add discrete lazy loading progress bar ([2493a71](https://github.com/kevinch3/NicotinD/commit/2493a714f02d5633b37fc456b2120c85e5e2631b))

## [0.1.55](https://github.com/kevinch3/NicotinD/compare/v0.1.54...v0.1.55) (2026-06-04)


### Features

* **plugins:** capability-based acquisition plugin architecture ([8367e4b](https://github.com/kevinch3/NicotinD/commit/8367e4be20d44edf439dd5cc038ea9fe77318985))


### Bug Fixes

* mobile layout, adaptive transfer polling, cover art negative cache ([bfe2110](https://github.com/kevinch3/NicotinD/commit/bfe2110990e2fe056f1791b42f141ccdd70e3f93))

## [0.1.54](https://github.com/kevinch3/NicotinD/compare/v0.1.53...v0.1.54) (2026-06-04)


### Features

* show acquire jobs in Downloads and remove Uploads tab ([3da3876](https://github.com/kevinch3/NicotinD/commit/3da38762e04a823e907439ca8285d65f46d8ea59))


### Bug Fixes

* add AcquireJob to web core type shim ([4c7d695](https://github.com/kevinch3/NicotinD/commit/4c7d695b65f6cf5c751a4bf7b68d1cbbc7e9486e))

## [0.1.53](https://github.com/kevinch3/NicotinD/compare/v0.1.52...v0.1.53) (2026-06-04)


### Bug Fixes

* parse artist/title from YouTube video title in yt-dlp ([14cd589](https://github.com/kevinch3/NicotinD/commit/14cd589ecfa35e9ab60e416cc3acb0382fcd5d61))

## [0.1.52](https://github.com/kevinch3/NicotinD/compare/v0.1.51...v0.1.52) (2026-06-04)


### Bug Fixes

* locateOnDisk handles absolute paths from yt-dlp ([ac34684](https://github.com/kevinch3/NicotinD/commit/ac346844e6b7bc13156089136da53da9c9bfe579))

## [0.1.51](https://github.com/kevinch3/NicotinD/compare/v0.1.50...v0.1.51) (2026-06-04)


### Bug Fixes

* playlist schema migration and webm audio support ([7bc8a6d](https://github.com/kevinch3/NicotinD/commit/7bc8a6db7f8d62f2e18223bcfd5755225b8c16d7))

## [0.1.50](https://github.com/kevinch3/NicotinD/compare/v0.1.49...v0.1.50) (2026-06-03)


### Features

* singles & EPs, library song search, and native playlists ([9bb3b5c](https://github.com/kevinch3/NicotinD/commit/9bb3b5c56abdb77beaa6c08bbf1678598965cbef))

## [0.1.49](https://github.com/kevinch3/NicotinD/compare/v0.1.48...v0.1.49) (2026-06-03)


### Bug Fixes

* hunter fixes ([0c6b1c3](https://github.com/kevinch3/NicotinD/commit/0c6b1c3b61049c56ed040914c7f6bd20b32bbaba))

## [0.1.48](https://github.com/kevinch3/NicotinD/compare/v0.1.47...v0.1.48) (2026-06-03)


### Features

* label downloads with canonical hunt metadata ([0b9d53c](https://github.com/kevinch3/NicotinD/commit/0b9d53c3bf6267aeb7c85df6dcec3e2b7bb356b7))
* **web:** show the actual hunt search strings while searching ([597c0c0](https://github.com/kevinch3/NicotinD/commit/597c0c077604d2110030a99d9608a1ad8e50cf0a))


### Bug Fixes

* install yt-dlp/spotdl in image and honor acquire enabled flag ([26146b5](https://github.com/kevinch3/NicotinD/commit/26146b51d59089ac658ee91cc03fe3d704648ff5))
* stop re-downloading on-disk tracks when completing an album ([908c125](https://github.com/kevinch3/NicotinD/commit/908c125c26e2df7856a685b4ab38ff4d41ff05e2))
* **web:** back button returns to the previous view ([2f3029b](https://github.com/kevinch3/NicotinD/commit/2f3029b580e94eb031470a8e75c3867c14ce3be7))
* **web:** make the seek bar respond to taps and drags ([9883a61](https://github.com/kevinch3/NicotinD/commit/9883a6143276ef485ccf4b1436baf8cfefe29e96))

## [0.1.47](https://github.com/kevinch3/NicotinD/compare/v0.1.46...v0.1.47) (2026-06-03)


### Features

* improve acquisition ([54a3c55](https://github.com/kevinch3/NicotinD/commit/54a3c553565898aa671915f100886e18a47564e1))

## [0.1.46](https://github.com/kevinch3/NicotinD/compare/v0.1.45...v0.1.46) (2026-06-02)


### Features

* theme-based fallback for coverless albums/artists ([b182c4e](https://github.com/kevinch3/NicotinD/commit/b182c4e9707f008fa6ee046611456c7b14c63fbf))

## [0.1.45](https://github.com/kevinch3/NicotinD/compare/v0.1.44...v0.1.45) (2026-06-02)


### Features

* targeted per-album artwork lookup for substantial albums ([c01ea9e](https://github.com/kevinch3/NicotinD/commit/c01ea9e72d99fe936323ed7cbc3ac3642f4260d6))

## [0.1.44](https://github.com/kevinch3/NicotinD/compare/v0.1.43...v0.1.44) (2026-06-02)


### Bug Fixes

* **hunt:** prevent duplicate albums from fallback-peer folders and restart replay ([85b1a46](https://github.com/kevinch3/NicotinD/commit/85b1a465a30a47b2065922e89e5e86963f712873))

## [0.1.43](https://github.com/kevinch3/NicotinD/compare/v0.1.42...v0.1.43) (2026-06-02)


### Performance

* backfill-artwork resolves monitored artists only by default ([c1ba818](https://github.com/kevinch3/NicotinD/commit/c1ba8182a142aaebc8c05cd9a13ab03179bf414f))

## [0.1.42](https://github.com/kevinch3/NicotinD/compare/v0.1.41...v0.1.42) (2026-06-02)


### Features

* canonical album artwork + artist thumbnails ([7cb2dbc](https://github.com/kevinch3/NicotinD/commit/7cb2dbc1b66389efac0502da37cae97805035547))

## [0.1.41](https://github.com/kevinch3/NicotinD/compare/v0.1.40...v0.1.41) (2026-06-02)


### Features

* remove navidrome ([ae45d6e](https://github.com/kevinch3/NicotinD/commit/ae45d6e7abb632d8d3911d7710db54096fd11aa4))

## [0.1.40](https://github.com/kevinch3/NicotinD/compare/v0.1.39...v0.1.40) (2026-06-02)

## [0.1.39](https://github.com/kevinch3/NicotinD/compare/v0.1.38...v0.1.39) (2026-06-02)


### Bug Fixes

* **repair:** keep unmatched tracks in canonical trim instead of deleting them ([8b81346](https://github.com/kevinch3/NicotinD/commit/8b813464ea4d47e8a16394983f804b59453e118c))

## [0.1.38](https://github.com/kevinch3/NicotinD/compare/v0.1.37...v0.1.38) (2026-06-02)


### Bug Fixes

* **hunt:** make album acquisition idempotent so one album = one folder = one card ([fb97f3c](https://github.com/kevinch3/NicotinD/commit/fb97f3c6f6b33af38edce2887cd18ce42a908be3))

## [0.1.37](https://github.com/kevinch3/NicotinD/compare/v0.1.36...v0.1.37) (2026-06-02)

## [0.1.36](https://github.com/kevinch3/NicotinD/compare/v0.1.35...v0.1.36) (2026-06-02)


### Bug Fixes

* **library:** canonicalize fragmented albums in syncer so one album = one card ([675ef32](https://github.com/kevinch3/NicotinD/commit/675ef323a45be8499496e971e59d58a5f1e1a7b8))

## [0.1.35](https://github.com/kevinch3/NicotinD/compare/v0.1.34...v0.1.35) (2026-06-01)


### Bug Fixes

* **navidrome:** group albums by artist+name to stop duplicate cards from mixed peer MBIDs ([f167a31](https://github.com/kevinch3/NicotinD/commit/f167a31c6833f5bbed79aba344f7c33a8dca403b))

## [0.1.34](https://github.com/kevinch3/NicotinD/compare/v0.1.33...v0.1.34) (2026-06-01)


### Features

* **hunt:** diacritic-insensitive matching, weak-base skew merge, fresh per-track fallback ([3adc628](https://github.com/kevinch3/NicotinD/commit/3adc628eb19b5a5287e7eaecc1f78e01a77d78bb))
* **library:** format-preference and automatic post-download deduplication ([5e6fa2d](https://github.com/kevinch3/NicotinD/commit/5e6fa2d1035187381c329b0dea009765b3dca27d))
* **service-manager:** retry Navidrome early-exit on startup ([f00480c](https://github.com/kevinch3/NicotinD/commit/f00480c94118f34c4af59077995578339ce67246))
* **web:** untracked-downloads backfill + admin surfaces for incomplete albums ([a1f00d9](https://github.com/kevinch3/NicotinD/commit/a1f00d91cb1ab147e07bb39c602fdb651274f00f))

## [0.1.33](https://github.com/kevinch3/NicotinD/compare/v0.1.32...v0.1.33) (2026-06-01)


### Bug Fixes

* **hunt:** target chosen folder manifest in album fallback to stop duplicate rips ([8e8cc3d](https://github.com/kevinch3/NicotinD/commit/8e8cc3ddf77d6a02299209357c3dfbce5c0ff148))

## [0.1.32](https://github.com/kevinch3/NicotinD/compare/v0.1.31...v0.1.32) (2026-06-01)


### Features

* **hunt:** enable skew search by default ([fda1ec8](https://github.com/kevinch3/NicotinD/commit/fda1ec89035776bae6239b83d95ad2f8a2a4b73e))

## [0.1.31](https://github.com/kevinch3/NicotinD/compare/v0.1.30...v0.1.31) (2026-06-01)


### Features

* **hunt:** add opt-in search-term skew and rework album-hunt filters ([1be31de](https://github.com/kevinch3/NicotinD/commit/1be31de7752e82087786dd00bde3dba835f12250))


### Bug Fixes

* **library:** make album deletion reliable with folder-delete + tombstone guard ([75fcadd](https://github.com/kevinch3/NicotinD/commit/75fcadd905a3eead39db0df1c8105605f71dffb8))

## [0.1.30](https://github.com/kevinch3/NicotinD/compare/v0.1.29...v0.1.30) (2026-05-31)


### Bug Fixes

* **docker:** add docker group (gid 981) to nicotind so logs socket is accessible as uid 1000 ([b09e790](https://github.com/kevinch3/NicotinD/commit/b09e790d35e982e71335e0c8df66b7f8d1aba0d1))

## [0.1.29](https://github.com/kevinch3/NicotinD/compare/v0.1.28...v0.1.29) (2026-05-31)


### Features

* **library:** phase A1b — remove FLAC/MP3 and case-variant duplicates per track ([2d0370b](https://github.com/kevinch3/NicotinD/commit/2d0370b0818569139a0a133bbb20283ef86a7386))


### Bug Fixes

* **library:** fix album deletion failing with 'could not be removed' ([ce9c335](https://github.com/kevinch3/NicotinD/commit/ce9c33595da96d832d4a8102671739cddafc8e8a))

## [0.1.28](https://github.com/kevinch3/NicotinD/compare/v0.1.27...v0.1.28) (2026-05-31)


### Features

* **library:** add Phase A0 — merge empty and 'Artist - Album' top-level folders ([ecaee01](https://github.com/kevinch3/NicotinD/commit/ecaee01ccf21f5dba180f4442a3069bce3c69f46))

## [0.1.27](https://github.com/kevinch3/NicotinD/compare/v0.1.25...v0.1.27) (2026-05-31)


### Features

* **library:** normalize-library script, Singles fix, track provenance UI ([bdc7e6d](https://github.com/kevinch3/NicotinD/commit/bdc7e6d4a19e0ed2884ca633877c764308921fc0))


### Bug Fixes

* deployment skip bump ([38db49e](https://github.com/kevinch3/NicotinD/commit/38db49e1bd7d174a7df7bfabf4ca9709679889ed))
* **docker:** run nicotind, slskd, navidrome as uid 1000 to avoid root-owned music files ([7c4ddb4](https://github.com/kevinch3/NicotinD/commit/7c4ddb4d67ca690345d50190370dc5e391f8052c))
* download indicator update ([7a5f9d4](https://github.com/kevinch3/NicotinD/commit/7a5f9d433f8c69eec4e7c33ec884deb36191076a))
* **lint:** remove unused catch bindings and import in normalize scripts ([de6a8b6](https://github.com/kevinch3/NicotinD/commit/de6a8b6c291a59ca869f4947fd7854e8f7aeab30))
* **streaming:** return 404 instead of forwarding Subsonic XML errors as images ([02657ec](https://github.com/kevinch3/NicotinD/commit/02657ec71caddc4f65e3826a1ba76184c4dbc652))

## [0.1.26](https://github.com/kevinch3/NicotinD/compare/v0.1.23...v0.1.26) (2026-05-31)


### Features

* **library:** normalize-library script, Singles fix, track provenance UI ([bdc7e6d](https://github.com/kevinch3/NicotinD/commit/bdc7e6d4a19e0ed2884ca633877c764308921fc0))
* **search:** metadata-driven search via Lidarr/MusicBrainz with album-hunt flow ([8c79a03](https://github.com/kevinch3/NicotinD/commit/8c79a03121719a8cd8b811bcf17ab99d5579d892))


### Bug Fixes

* deployment skip bump ([38db49e](https://github.com/kevinch3/NicotinD/commit/38db49e1bd7d174a7df7bfabf4ca9709679889ed))
* **docker:** run nicotind, slskd, navidrome as uid 1000 to avoid root-owned music files ([7c4ddb4](https://github.com/kevinch3/NicotinD/commit/7c4ddb4d67ca690345d50190370dc5e391f8052c))
* download indicator update ([7a5f9d4](https://github.com/kevinch3/NicotinD/commit/7a5f9d433f8c69eec4e7c33ec884deb36191076a))
* **lint:** remove unused catch bindings and import in normalize scripts ([de6a8b6](https://github.com/kevinch3/NicotinD/commit/de6a8b6c291a59ca869f4947fd7854e8f7aeab30))
* **web:** unbreak production build — missing computed import + render hunt modal ([8dd8895](https://github.com/kevinch3/NicotinD/commit/8dd8895a7fd2eb616754f0785af1a23b916f0172))

## [0.1.25](https://github.com/kevinch3/NicotinD/compare/v0.1.24...v0.1.25) (2026-05-31)

## [0.1.24](https://github.com/kevinch3/NicotinD/compare/v0.1.23...v0.1.24) (2026-05-31)


### Features

* **search:** metadata-driven search via Lidarr/MusicBrainz with album-hunt flow ([8c79a03](https://github.com/kevinch3/NicotinD/commit/8c79a03121719a8cd8b811bcf17ab99d5579d892))


### Bug Fixes

* **web:** unbreak production build — missing computed import + render hunt modal ([8dd8895](https://github.com/kevinch3/NicotinD/commit/8dd8895a7fd2eb616754f0785af1a23b916f0172))

## [0.1.23](https://github.com/kevinch3/NicotinD/compare/v0.1.22...v0.1.23) (2026-05-31)


### Features

* **player:** drag-to-expand/collapse with mobile UX hardening ([fafa3ac](https://github.com/kevinch3/NicotinD/commit/fafa3acca05b0670ea3b2ea63f1714081bddd15e))

## [0.1.22](https://github.com/kevinch3/NicotinD/compare/v0.1.21...v0.1.22) (2026-05-31)


### Features

* **library:** add minimum track-count filter to album view ([f223aa7](https://github.com/kevinch3/NicotinD/commit/f223aa75689e8f2b1adb6992b8edab434c410a1b))

## [0.1.21](https://github.com/kevinch3/NicotinD/compare/v0.1.20...v0.1.21) (2026-05-31)

## [0.1.20](https://github.com/kevinch3/NicotinD/compare/v0.1.19...v0.1.20) (2026-05-31)


### Features

* **downloads:** add auto-retry and cross-peer fallback for failed transfers ([b36710d](https://github.com/kevinch3/NicotinD/commit/b36710d323b9802269c88d59120e44542b9b6fcd))

## [0.1.19](https://github.com/kevinch3/NicotinD/compare/v0.1.18...v0.1.19) (2026-05-30)


### Bug Fixes

* **lidarr:** pass metadataProfileId when adding an artist ([4bf9144](https://github.com/kevinch3/NicotinD/commit/4bf9144b90309930ab0bdd8614a82d3967a4ebc6))

## [0.1.18](https://github.com/kevinch3/NicotinD/compare/v0.1.17...v0.1.18) (2026-05-30)


### Bug Fixes

* **deploy:** bind real music dir into Lidarr container ([7effe76](https://github.com/kevinch3/NicotinD/commit/7effe76f2352e54f70d9dd8a071572890eb5926a))

## [0.1.17](https://github.com/kevinch3/NicotinD/compare/v0.1.16...v0.1.17) (2026-05-30)


### Bug Fixes

* **auto-playlist:** track post-organize path so resolution doesn't miss ([9c461b0](https://github.com/kevinch3/NicotinD/commit/9c461b089ce67c2193597e0c55a26057a8796474))
* **lidarr:** make root folder auto-provision actually work ([af4dd4d](https://github.com/kevinch3/NicotinD/commit/af4dd4dda1b7b8e56a99673b4cbeff908de17391))

## [0.1.16](https://github.com/kevinch3/NicotinD/compare/v0.1.15...v0.1.16) (2026-05-30)


### Features

* auto-provision Lidarr root folder on startup ([dce844f](https://github.com/kevinch3/NicotinD/commit/dce844f422ec048efa71588dac7a77e2784b5b95))
* **deploy:** add Lidarr to compose stack with auto-wired API key ([84a43dd](https://github.com/kevinch3/NicotinD/commit/84a43ddf51f5316252f554e3e318fbfbd86a75a4))
* **lidarr-client:** add addRootFolder method ([b39c666](https://github.com/kevinch3/NicotinD/commit/b39c66698a2d79c0c9815d685f7ee010d09444b5))

## [0.1.15](https://github.com/kevinch3/NicotinD/compare/v0.1.14...v0.1.15) (2026-05-30)

## [0.1.14](https://github.com/kevinch3/NicotinD/compare/v0.1.13...v0.1.14) (2026-05-30)

## [0.1.13](https://github.com/kevinch3/NicotinD/compare/v0.1.12...v0.1.13) (2026-05-30)


### Bug Fixes

* **sync:** coerce null duration to 0 on album/song upsert ([dfac43c](https://github.com/kevinch3/NicotinD/commit/dfac43ce53bd5fff0addeb1b8edfe4cbe3c748ac))

## [0.1.12](https://github.com/kevinch3/NicotinD/compare/v0.1.11...v0.1.12) (2026-05-30)


### Bug Fixes

* **web:** restore discographyGroups computed and coverArtUrl type ([fcaa1ee](https://github.com/kevinch3/NicotinD/commit/fcaa1ee82f5ad75368d55c495c104f693d2e5045))

## [0.1.11](https://github.com/kevinch3/NicotinD/compare/v0.1.10...v0.1.11) (2026-05-30)

## [0.1.10](https://github.com/kevinch3/NicotinD/compare/v0.1.9...v0.1.10) (2026-05-30)


### Features

* implement the feature itself and their CI and tests ([89f8fb6](https://github.com/kevinch3/NicotinD/commit/89f8fb64403304e332a74b9291a677674dc33cfb))


### Bug Fixes

* test of library-organizer ([c418bab](https://github.com/kevinch3/NicotinD/commit/c418bab0eaa5e49809a9e5404aca29dae57737d9))
* **test:** restore node:fs after library.test to stop global mock leak ([08ac5d5](https://github.com/kevinch3/NicotinD/commit/08ac5d5db5a0c92f9ec03de7844ae8c84e55a307))

## [0.1.9](https://github.com/kevinch3/NicotinD/compare/v0.1.8...v0.1.9) (2026-05-25)


### Features

* **library:** hide synthetic Singles albums from album grid ([743d4ee](https://github.com/kevinch3/NicotinD/commit/743d4ee40f86b8a71ec85f2d1f0ab38f99c49549))

## [0.1.8](https://github.com/kevinch3/NicotinD/compare/v0.1.7...v0.1.8) (2026-05-25)


### Features

* **library:** infer + persist titles for filename-shaped tracks ([0668fea](https://github.com/kevinch3/NicotinD/commit/0668fea20d33ccc55aa90a2d430d97394fc43c23))
* **library:** strip featured-artist suffixes from artist folder names ([9335067](https://github.com/kevinch3/NicotinD/commit/93350672ddffab4815df4b64404950cdd8b91f26))
* **playlists:** one shared list with creator/modifier tracking ([a5beaf1](https://github.com/kevinch3/NicotinD/commit/a5beaf12d810121ca3b760e9ab004b28bd34feec))


### Bug Fixes

* **library:** clean filename-shaped titles on tagged files; reject phantom-dir albums ([455bab2](https://github.com/kevinch3/NicotinD/commit/455bab2bb8b8c9168d231c7d6685bb4c2c535fe1))

## [0.1.7](https://github.com/kevinch3/NicotinD/compare/v0.1.6...v0.1.7) (2026-05-14)


### Features

* **library:** canonical NicotinD library DB with hide/classify curation ([1cb27a6](https://github.com/kevinch3/NicotinD/commit/1cb27a60c2628347b7e17c5ded890e12c3fe2b56))
* **library:** organize new downloads into <Artist>/<Album>/<Track> with AcoustID enrichment ([3fa8287](https://github.com/kevinch3/NicotinD/commit/3fa8287c77a5fa75ec4417fc9c39cd9c7ead8353))

## [0.1.6](https://github.com/kevinch3/NicotinD/compare/v0.1.5...v0.1.6) (2026-05-13)


### Features

* add backfil compilation tags ([0de6391](https://github.com/kevinch3/NicotinD/commit/0de639131888b31dbd1911574f159b30a8a56354))
* **metadata:** add backfill script for existing downloads ([ab5eab9](https://github.com/kevinch3/NicotinD/commit/ab5eab96a3c85b08ac928beb02cb964c4256dace))

## [0.1.5](https://github.com/kevinch3/NicotinD/compare/v0.1.4...v0.1.5) (2026-05-13)


### Features

* **metadata:** replace MetadataFixer with lean compilation tagger ([c18f96a](https://github.com/kevinch3/NicotinD/commit/c18f96a5207490dead7c607673ee256ca9ccffb8))

## [0.1.4](https://github.com/kevinch3/NicotinD/compare/v0.1.3...v0.1.4) (2026-05-11)


### Bug Fixes

* **web:** read app version from root package.json instead of stale workspace one ([128a0d8](https://github.com/kevinch3/NicotinD/commit/128a0d88bd6cd9897820069d95efbc33093a0441))

## [0.1.3](https://github.com/kevinch3/NicotinD/compare/v0.1.2...v0.1.3) (2026-05-11)

## [0.1.2](https://github.com/kevinch3/NicotinD/compare/v0.1.1...v0.1.2) (2026-05-11)


### Bug Fixes

* **api:** return 503 when slskd is unreachable instead of 500 ([308716a](https://github.com/kevinch3/NicotinD/commit/308716a75add196f75bd781c4b2f850efb20df52))

## 0.1.1 (2026-05-11)


### Features

* add ArtistDetailComponent and /library/artists/:id route ([766834e](https://github.com/kevinch3/NicotinD/commit/766834e2a1ff8eb1f0a6f48f725715b55ea49108))
* add ConfirmDialogComponent for destructive action confirmations ([da8cd98](https://github.com/kevinch3/NicotinD/commit/da8cd98a9533e3bb831883adc57eddf73cb4bf2f))
* add entrypoint script to automatically configure slskd music directories ([425f0d2](https://github.com/kevinch3/NicotinD/commit/425f0d218c6bf63c5245201a92c2d22283763cc7))
* add GET /api/library/genres/songs route ([0d80337](https://github.com/kevinch3/NicotinD/commit/0d803374c3f1dcc3440efd72e45be0471435020c))
* add getArtist, getGenres, getSongsByGenre to ApiService ([f9335ac](https://github.com/kevinch3/NicotinD/commit/f9335ac389030314cb9e02409456af75b1061e2b))
* add offline indicator dot to TrackRowComponent ([cb8d6b9](https://github.com/kevinch3/NicotinD/commit/cb8d6b9b80e0642544e2491ba6d7a09bbcfad5c8))
* add playlist offline download toggle and per-track indicator ([e9dfcc6](https://github.com/kevinch3/NicotinD/commit/e9dfcc60a694789f2abb725c722d42af3535cb0a))
* add PlaylistAutocompleteComponent ([8faf995](https://github.com/kevinch3/NicotinD/commit/8faf9957fe338e6c27e8995a1d7de2d89adfea32))
* add Preserved (offline) section to Downloads page with storage bar ([4ea321d](https://github.com/kevinch3/NicotinD/commit/4ea321d6827a79d9fa30a90690d95b669e0e363b))
* add template extraction script ([666a67f](https://github.com/kevinch3/NicotinD/commit/666a67f22252491fe9edb5a21c2c8986a80a81e9))
* add TrackAction interface and context menu to TrackRowComponent ([33a39df](https://github.com/kevinch3/NicotinD/commit/33a39df7183f7de1a710f6200714d738c6209221))
* **admin:** replace polling log viewer with live SSE stream ([cfff402](https://github.com/kevinch3/NicotinD/commit/cfff40227b692bac37df0d85b065d696794306f5))
* **admin:** replace polling log viewer with live SSE stream ([4f5de9d](https://github.com/kevinch3/NicotinD/commit/4f5de9da78f0e2367c5436222f27d9ad5687bd96))
* **api:** add AutoPlaylistService with cleanFolderName and groupByDirectory helpers ([c7ea7a1](https://github.com/kevinch3/NicotinD/commit/c7ea7a1d9d3af072cea1e7e4930f96aec08d6d7f))
* **api:** add GET /api/users/:username/browse route with timeout handling ([e1cbf13](https://github.com/kevinch3/NicotinD/commit/e1cbf13060fb51be5bfa3192e75b8a72c3c88504))
* **api:** add ProviderRegistry.getBrowseProvider() ([240830a](https://github.com/kevinch3/NicotinD/commit/240830a51230102d5fe6dd122cd1189bc763bee1))
* **api:** GET /songs/:id/similar endpoint with multi-signal scoring ([f696494](https://github.com/kevinch3/NicotinD/commit/f6964942631f5796e0623919db084cc7fb57267d))
* **api:** implement AutoPlaylistService.processBatch with song resolution and dedup ([86ac568](https://github.com/kevinch3/NicotinD/commit/86ac568380f3994320c3590cd8c1fe2836efbfe1))
* **api:** SlskdSearchProvider implements IBrowseProvider; poll response includes canBrowse ([fcfe1ac](https://github.com/kevinch3/NicotinD/commit/fcfe1ac7bd7eb37970f30378b6eacc5e4f515ffb))
* **api:** wire AutoPlaylistService into DownloadWatcher after scan debounce ([8302df6](https://github.com/kevinch3/NicotinD/commit/8302df63b192612756952de939d42b5330875596))
* check IndexedDB before streaming in player for offline playback ([5313c00](https://github.com/kevinch3/NicotinD/commit/5313c008702117ff239d95530db29f1fea0312bf))
* **core:** add BrowseDirectory, IBrowseProvider, BrowseUnavailableError types ([70fdb84](https://github.com/kevinch3/NicotinD/commit/70fdb84cb8ab1d1a53e00dffdaecbe181e77259b))
* disable register ([f243371](https://github.com/kevinch3/NicotinD/commit/f24337108bcfac870aef895fbc2446e157e715ce))
* Download Folders — folder-grouped search results and inline user library browser ([ddb54b6](https://github.com/kevinch3/NicotinD/commit/ddb54b6933f10242706a95ac4c0c4cd4d3989eca))
* downloads — autocomplete playlist picker, album remove with confirm, song context menu ([5e28c5c](https://github.com/kevinch3/NicotinD/commit/5e28c5c63c232e3b6d784c712b15e52b554124a4))
* **downloads:** tabs, artist navigation, admin delete guard, retry polling ([c49cdc9](https://github.com/kevinch3/NicotinD/commit/c49cdc952ad98c8cebe76e672a26a4e8f56cd28f))
* enable pwa ([75bd91b](https://github.com/kevinch3/NicotinD/commit/75bd91b1c25055dd085572d6b59109a999f7c0ef))
* expose slskd capabilities in search, downloads, and settings ([5c1b251](https://github.com/kevinch3/NicotinD/commit/5c1b2517a471f67c1272e0d587379fdf43713092))
* extract inline templates to separate .html files ([2c6d32d](https://github.com/kevinch3/NicotinD/commit/2c6d32d10156b4f476c76e57d66f6e3f079fc60b))
* gate remote playback WS on toggle; auto-disable with reason on persistent failure ([6ab054d](https://github.com/kevinch3/NicotinD/commit/6ab054d5719cac068aca25c2fd02123296e72ac0))
* hide device switcher when remote playback disabled; show auto-disable reason in settings ([b669e31](https://github.com/kevinch3/NicotinD/commit/b669e318c83cf053d4b4c467a1936ab3b6427bf1))
* highlight for search term ([d69c225](https://github.com/kevinch3/NicotinD/commit/d69c22569aa3b03fb62b79294542de4ee254cf6f))
* implement bulk song deletion API and update frontend to support batch removal ([d953653](https://github.com/kevinch3/NicotinD/commit/d9536539037183acf5615656110fefcb32dad18b))
* implement fallback for `crypto.randomUUID` for device ID resolution in non-secure contexts ([c6f29cf](https://github.com/kevinch3/NicotinD/commit/c6f29cf1fb46117f12bbdb19a3db9a687f947598))
* Implement individual track download buttons with status in FolderBrowser and ref refactor folder download status management to be internal. ([947c729](https://github.com/kevinch3/NicotinD/commit/947c729f055df127712dd5d7925df9c1397a1980))
* implement shift-click range selection for downloads list ([c1af311](https://github.com/kevinch3/NicotinD/commit/c1af3117ac61788d11a65fd9d3ea5d1194b39326))
* initialize PreserveService on app start ([634172d](https://github.com/kevinch3/NicotinD/commit/634172deadce36fc4dbc491498ef1b992475b6b7))
* **layout:** logo navigates to Downloads; global search bar; offline UI ([c48f41e](https://github.com/kevinch3/NicotinD/commit/c48f41eda993bafcedbeb20a8dcf7245bec97d50))
* library — mode switcher, Artists mode, Genre mode, album/track removal, artist links ([0bcd6db](https://github.com/kevinch3/NicotinD/commit/0bcd6db98b8f20f7292af16dc272c281bb258ecb))
* library — open album from ?album= query param (artist deep-link) ([6cfa96f](https://github.com/kevinch3/NicotinD/commit/6cfa96fefc856c5017b6f77592ebcd2bc14493ea))
* library metadata reprocess and duplicate detection ([ce0dada](https://github.com/kevinch3/NicotinD/commit/ce0dadaae244fd251291e067b72d2300d0038c5e))
* **library:** add organize-library job to rename files to canonical paths ([33d40a1](https://github.com/kevinch3/NicotinD/commit/33d40a11d8e925859e6ea51a71b3b0ea874b7f54))
* **library:** migrate navidrome_id for existing downloads on startup ([eb0ff01](https://github.com/kevinch3/NicotinD/commit/eb0ff01d0cc9f959d70f3e35cefb6e5a4fdeead4))
* **permissions:** restrict song/album deletion to admin role ([295795d](https://github.com/kevinch3/NicotinD/commit/295795d49de4a116aac28d70ac7bafd50005aedf))
* play shuffled ([5db26e8](https://github.com/kevinch3/NicotinD/commit/5db26e8ef31ffbcf39cad528a0c1cae6c4588327))
* **player:** dual-audio preloading for gapless track transitions ([25cc0a7](https://github.com/kevinch3/NicotinD/commit/25cc0a7996460262411b6f0954ccac0b906e971e))
* playlists — rename modal, newest-first, always-visible search, track context menu, confirm on delete ([cac4305](https://github.com/kevinch3/NicotinD/commit/cac4305b17555df67d58abb0a1c47034cbccbe57))
* **playlists:** add personal/global visibility with owner controls ([960ea02](https://github.com/kevinch3/NicotinD/commit/960ea02e17368c6945b91fb4edaa1a75b55cc2d2))
* Refactor API routes to use Hono OpenAPI and Zod for schema definition and validation, and add mobile player design documentation. ([0b37b3c](https://github.com/kevinch3/NicotinD/commit/0b37b3c134e20a6741b35a2a11f6ea20a79f9cfa))
* remove global nav search bar — search lives on the Search page ([58b7589](https://github.com/kevinch3/NicotinD/commit/58b758976904c672ebae51bce326a9ae4d1b8903))
* replace ng test with vitest runner; add template-inliner plugin and TestBed setup ([bbf58ab](https://github.com/kevinch3/NicotinD/commit/bbf58ab0f2dae8006a640dd479cefa4efc1d8329))
* search and folders ([979ea83](https://github.com/kevinch3/NicotinD/commit/979ea83e06d86971d5a93b108a2f21a379d6f3c7))
* **search:** expand audio format support to flac, opus, m4a, aac, wav, and more ([a1f6065](https://github.com/kevinch3/NicotinD/commit/a1f606558666c4454ae1980daf3b7435e1819e99))
* **share:** add Share button to album and playlist detail views ([2723148](https://github.com/kevinch3/NicotinD/commit/272314825019f2e7b564f243b1bc82908f8146b1))
* **share:** add share route — generate and activate endpoints ([158a791](https://github.com/kevinch3/NicotinD/commit/158a7912bbe76de0dd1d8aedfa9f54e14f9502fc))
* **share:** add share_tokens table and extend JwtPayload ([7552387](https://github.com/kevinch3/NicotinD/commit/75523875bf393d936a82f037191a003c5433271a))
* **share:** add ShareSessionService ([f74621c](https://github.com/kevinch3/NicotinD/commit/f74621cc78baefe00f35a13af5d0bfe4479f698c))
* **share:** read-only guard for share JWTs in auth middleware ([4f3e45d](https://github.com/kevinch3/NicotinD/commit/4f3e45d96e6b02b45ce0cc36838731e5dfed6e5e))
* **share:** register share routes in API server ([6a653f3](https://github.com/kevinch3/NicotinD/commit/6a653f3202ee556a7a5b2806bc1d448938105ab7))
* **slskd-client:** add UsersApi with browseUser endpoint ([cffda94](https://github.com/kevinch3/NicotinD/commit/cffda94c25bd456a069a029d8ff246db1340f5b9))
* **system:** add SSE Docker log streaming endpoint ([bf7e87f](https://github.com/kevinch3/NicotinD/commit/bf7e87f16ef6098f3643ba3976c096c5497885b1))
* **tailscale:** persist auth key in secrets and auto-reconnect on startup ([596355d](https://github.com/kevinch3/NicotinD/commit/596355d5c658dff6a0fd21d03b9cf62a2eeb5362))
* **tailscale:** surface auth URL and connected state in Settings UI ([17de2ba](https://github.com/kevinch3/NicotinD/commit/17de2badc65bfa575a1575356c723be479097402))
* **theme:** add E-Ink preset with high contrast and larger base font ([c3c2060](https://github.com/kevinch3/NicotinD/commit/c3c2060199baabbdd5b861bd00422e2501f3cdb0)), closes [#000](https://github.com/kevinch3/NicotinD/issues/000)
* track consecutive WS connection failures in PlaybackWsService ([4264dc9](https://github.com/kevinch3/NicotinD/commit/4264dc9c0db8c84a404a2671368e6cb5ad3a835f))
* **web/Player:** full Media Session API integration with conditional next/prev ([3659717](https://github.com/kevinch3/NicotinD/commit/3659717b972b449e0a102b730a22281a384a3cba))
* **web/Search:** extract executeSearch, auto-search on mount, history dropdown, clickable names ([36103dc](https://github.com/kevinch3/NicotinD/commit/36103dcceb0af4b7e03b6b26b5b07684fe3b11b3))
* **web:** add 'Add to playlist' action to album and genre track lists ([d923ba2](https://github.com/kevinch3/NicotinD/commit/d923ba2179550d0f64f655a7bfefbb6df70d6673))
* **web:** add all page components ([ea0a729](https://github.com/kevinch3/NicotinD/commit/ea0a729b8ea3abc47e6ccf77fbc8a89dbf405e60))
* **web:** add autoSearch + search history to store, useNavigateAndSearch hook ([4525d86](https://github.com/kevinch3/NicotinD/commit/4525d86671df778c1a4fbe35540a87b68987f16c))
* **web:** add bitRate to Track and PreservedTrackMeta; bump IndexedDB to v2 ([7cfa173](https://github.com/kevinch3/NicotinD/commit/7cfa173f57a93d565de26a95723756984d9cd8c8))
* **web:** add browseUser API call and canBrowse to pollNetwork type ([cf3f67d](https://github.com/kevinch3/NicotinD/commit/cf3f67d82cdb002e5a9b6e951a7f4926dbc7ec20))
* **web:** add core services (auth, API, theme, setup) ([19d986b](https://github.com/kevinch3/NicotinD/commit/19d986b8d6f2a347891c7b3cb39e8840ca9dbb91))
* **web:** add CoverArt component with deterministic gradient fallback ([6f12a6e](https://github.com/kevinch3/NicotinD/commit/6f12a6e8cd70a9cf91e94a22ed09f590131f6f28))
* **web:** add CSS theme token system with 6 presets ([08b95cb](https://github.com/kevinch3/NicotinD/commit/08b95cba86c3bbbea2797c7d555f911148c4e090))
* **web:** add downloadStatus helpers with full test coverage (TDD) ([e7e9493](https://github.com/kevinch3/NicotinD/commit/e7e9493890ef80dcf4ea08cab9190dd776f1c67e))
* **web:** add folder utility functions (extract, group, tree builder) ([d41ce4b](https://github.com/kevinch3/NicotinD/commit/d41ce4bb4579da9035540f38069343ac24ad9ab1))
* **web:** add FolderBrowser component with tree nav and download-all ([6143155](https://github.com/kevinch3/NicotinD/commit/6143155dc06bb18c58259b718a7e11acf1280523))
* **web:** add global useTransferStore polling GET /api/downloads every 3s ([8820bdd](https://github.com/kevinch3/NicotinD/commit/8820bddb8f0c19680bdbea3ccf5e2b1477a58c67))
* **web:** add libraryDirty flag to transfer store on download completion ([07f6898](https://github.com/kevinch3/NicotinD/commit/07f6898f4c6ce32d3b7837db24561745806c339c))
* **web:** add player and remote playback services ([29ff4ae](https://github.com/kevinch3/NicotinD/commit/29ff4ae6f5849a54e76653ef7638c89b58b93eb2))
* **web:** add player, layout and playback UI components ([cad7b15](https://github.com/kevinch3/NicotinD/commit/cad7b15147fb951d14cb0141001b0591e8ed225d))
* **web:** add search, transfer, list-controls and preserve services ([d30d8f8](https://github.com/kevinch3/NicotinD/commit/d30d8f81c8fb1349905058e700b4aa0021a2cae8))
* **web:** add shared UI components ([4c1e4b1](https://github.com/kevinch3/NicotinD/commit/4c1e4b101574419b8118c31975ee0dd8bbac545a))
* **web:** add shared utility libs ([b45815b](https://github.com/kevinch3/NicotinD/commit/b45815b9c939baa6211bbef82b7f9a06acacbab7))
* **web:** add theme picker to Settings with system preference toggle ([8c88178](https://github.com/kevinch3/NicotinD/commit/8c881785b49e015da77e1577b1cbe529a661b689))
* **web:** add theme Zustand store with 6 presets + system preference ([468fc3a](https://github.com/kevinch3/NicotinD/commit/468fc3a7913dbd9d71179d2d505c7e90d5df78e3))
* **web:** add Tracks/Folders toggle and inline FolderBrowser to search results ([db068fd](https://github.com/kevinch3/NicotinD/commit/db068fd2e2fcdd54f5748bb487940a410953d07b))
* **web:** always show filter/sort toolbar in Library, Downloads, and Playlists ([cbd1458](https://github.com/kevinch3/NicotinD/commit/cbd1458ade6afe9bb4de83e1bc10868e391186d5))
* **web:** auto-refresh Library when a download completes ([9253385](https://github.com/kevinch3/NicotinD/commit/9253385b2d2b908001316a526634f115e8867f48))
* **web:** extract TransferEntry type to lib/transferTypes.ts for bun:test compat ([3e7ec5a](https://github.com/kevinch3/NicotinD/commit/3e7ec5a0f9898015d71543676024a2777c924ebb))
* **web:** folder download size=0 filter + live status on folder and FolderBrowser buttons ([7a03e25](https://github.com/kevinch3/NicotinD/commit/7a03e25f55c357b5800bba7f9a96874a9708d0ad))
* **web:** initialise theme store on app mount ([a5fc26a](https://github.com/kevinch3/NicotinD/commit/a5fc26a24dcc987f313f84dacb8ef1f0df7f5abb))
* **web:** inline download progress states on Search track cards ([6cc853d](https://github.com/kevinch3/NicotinD/commit/6cc853d3c94f933a66527a3cd8bb7591c6e9d61a))
* **web:** migrate hardcoded zinc classes to CSS theme variable utilities ([19827cc](https://github.com/kevinch3/NicotinD/commit/19827cceb4e9ee4a37fa323af50db24a8eaaba19))
* **web:** persist downloadedFolders to localStorage, survive reset and reload ([ed76694](https://github.com/kevinch3/NicotinD/commit/ed76694a8b2a8216805ec1db823f694f990b59fa))
* **web:** saved offline — multiselect, bulk actions, bitrate/duration/date columns ([328d9f9](https://github.com/kevinch3/NicotinD/commit/328d9f9c67cf17c53ebe1fe2237cc9c9a739411d))
* **web:** Search similar tracks — context menu, similar results section, API integration ([501c9b2](https://github.com/kevinch3/NicotinD/commit/501c9b2938b998510795f22f657515e2bf869051))
* **web:** TrackContextMenu with artist search, clickable artist names in Player/NowPlaying/Downloads ([3df12a4](https://github.com/kevinch3/NicotinD/commit/3df12a415007a402e83e70838db1272ae46c664a))
* **web:** UI/UX overhaul — 6 themes, inline download progress, CoverArt, legibility fixes ([fe864ff](https://github.com/kevinch3/NicotinD/commit/fe864ffa6dbcd864dcaf4acd267211ddfa312ffc))
* **web:** use CoverArt component in Player and TrackRow ([9910089](https://github.com/kevinch3/NicotinD/commit/99100895ef628a721638dd970934dbc3d8d2b58c))


### Bug Fixes

* **admin:** add docker CLI to image and stop log stream retry on 503 ([4b55173](https://github.com/kevinch3/NicotinD/commit/4b55173ff8d07f45b54885192aa1b25d4e8d8625))
* **admin:** move effect to field initializer and guard null token in log stream ([d275c80](https://github.com/kevinch3/NicotinD/commit/d275c80dd8b7c75d96829f1e1ea790c2d3601b09))
* **api:** align REGISTER remoteEnabled server default to opt-in (=== true) ([4a0760e](https://github.com/kevinch3/NicotinD/commit/4a0760e3c87311835f409b2b71afdb03bdddc5e7))
* **api:** flush pending playlist files on DownloadWatcher stop ([8077d35](https://github.com/kevinch3/NicotinD/commit/8077d35fa0b24da41306f9d8e4d54cca1f14452b))
* **api:** isolate library.recent-songs test from shared db.js module mock ([6067e61](https://github.com/kevinch3/NicotinD/commit/6067e61120ee56b87334914e9ba2e3ff09e5a02a))
* **api:** preserve BrowseUnavailableError through Promise.race catch wrapper ([2988870](https://github.com/kevinch3/NicotinD/commit/2988870d8efb99f869c178ffa7007880298c14c4))
* **api:** waitForScan do-while; add resolveSongId V1 comment; minor polish ([28aeffb](https://github.com/kevinch3/NicotinD/commit/28aeffba60aad030ef31a7675c0be15da13c55e2))
* auto-playlist ([37deddc](https://github.com/kevinch3/NicotinD/commit/37deddc050d05f4d864d1b61928a5ead2420465b))
* **auto-playlist:** pass expanded musicDir to AutoPlaylistService ([3172850](https://github.com/kevinch3/NicotinD/commit/317285024256b1c3e789f2a0fc9efd7588eedc58))
* **auto-playlist:** prevent basename collisions from causing duplicate covers ([b880015](https://github.com/kevinch3/NicotinD/commit/b880015dd2cb0f099b5c69c6500071ba07f043c1))
* **auto-playlist:** resolve songs via recent-album basename index ([02d49e0](https://github.com/kevinch3/NicotinD/commit/02d49e01c69c3c31cd57afc2a0dba17b6ce65ede))
* **auto-playlist:** strip Navidrome absolute path prefix when resolving song IDs ([2ab5ab8](https://github.com/kevinch3/NicotinD/commit/2ab5ab8c96712e2d5177102214f2400f92928cb7))
* browse folder timeouts ([2699faf](https://github.com/kevinch3/NicotinD/commit/2699faf852a58e82b91f8475ddf0dd0556b41401))
* build failed ([256aa02](https://github.com/kevinch3/NicotinD/commit/256aa022561c985c76e7a78a15333f3d03d9808e))
* bulk delete status ([af64cf1](https://github.com/kevinch3/NicotinD/commit/af64cf12e699003a256a676116c80c779530b0ee))
* clear cancel downloads ([11b98f8](https://github.com/kevinch3/NicotinD/commit/11b98f8b8d6ce614ac1ffc3a3fa9ea382c02b956))
* device switcher position bugs ([3f0df93](https://github.com/kevinch3/NicotinD/commit/3f0df9384f415765430afdf40a79211e1482bbef))
* docker deploy route ([c627d5e](https://github.com/kevinch3/NicotinD/commit/c627d5ee848ca986ecae431c7cdeeca0390a165f))
* **docker:** exclude nested node_modules from build context ([2b83995](https://github.com/kevinch3/NicotinD/commit/2b839958d96e2924e4aff6b423f9eeb8ffbbad7f))
* **docker:** explicit web workspace install to guarantee devDependencies ([d7fb20c](https://github.com/kevinch3/NicotinD/commit/d7fb20cffcf8529d02862ce62af0f82cff76d31b))
* **docker:** force slskd to rescan shares on every startup ([b7becba](https://github.com/kevinch3/NicotinD/commit/b7becbaaf105cd8a57f9c6dce2db09ddb28f2929))
* **docker:** support slskd 0.25.1 entrypoint layout ([e344a68](https://github.com/kevinch3/NicotinD/commit/e344a68a47ff286fe7328d009db466379d14828f))
* download auto playlist ([076a49f](https://github.com/kevinch3/NicotinD/commit/076a49f2eb944a8e94d233b9b4023f9c0df7ae8a))
* downloads — theme tokens in menu, async confirm callback, bulk delete confirmation ([3437e9e](https://github.com/kevinch3/NicotinD/commit/3437e9eeb099d1847cb978556a96ed941dd3bc66))
* **downloads:** hide transfers on cancel-all, parallelize group removal ([9a3ee48](https://github.com/kevinch3/NicotinD/commit/9a3ee4880fa4e13441f42fecb018f127c61d0a22))
* getSong extension ([6b30b68](https://github.com/kevinch3/NicotinD/commit/6b30b68a916bd32b5b0f4a7148f2af187bde5f80))
* horizontal scroll ([d473be3](https://github.com/kevinch3/NicotinD/commit/d473be37652f27feac85a114def0b66d9f7cd37d))
* library — genre track artist action, cast cleanup, artist toolbar toggle ([58b7644](https://github.com/kevinch3/NicotinD/commit/58b7644e9b33935bad4a7469c7ed4ee09dca9478))
* library empty dirs ([9f575e2](https://github.com/kevinch3/NicotinD/commit/9f575e23c1157df075eaa9ed148c71b98925e9f8))
* **library:** add basename fallback for pre-upgrade downloads without navidrome_id ([15a0636](https://github.com/kevinch3/NicotinD/commit/15a063612e295afb7f00c9081cceab7b42a11d91))
* **library:** fuzzy-find file on disk when stored path is stale ([3a45f77](https://github.com/kevinch3/NicotinD/commit/3a45f771743412e7e98c37a106461a06fb4e92b6))
* **library:** treat ghost Navidrome records as successful deletions ([68d2a8b](https://github.com/kevinch3/NicotinD/commit/68d2a8b8d360905be73cfe2f6bdb16adced19aba))
* **library:** trigger Navidrome scan on watcher startup to clear ghost records ([e975aa7](https://github.com/kevinch3/NicotinD/commit/e975aa7c1b6511bc59db572e0a49d1e8e45f9d09))
* login prunes storage ([b78abdd](https://github.com/kevinch3/NicotinD/commit/b78abdd8ba850f9065246406289849e4643ac715))
* **metadata-fixer:** elevate per-file errors to warn and log reprocess start ([60050d7](https://github.com/kevinch3/NicotinD/commit/60050d71d0e50cfa2068c91e20ab41ca2a0ce325))
* misleading statuses of services ([54fad93](https://github.com/kevinch3/NicotinD/commit/54fad93091e067d236693f7d14ab450a6cd016e8))
* move constant declaration ([0057215](https://github.com/kevinch3/NicotinD/commit/00572159c2a51fdde5885cf7d9721ab414f34927))
* navidrome admin ([7c178c1](https://github.com/kevinch3/NicotinD/commit/7c178c1b53cfb83a0232158b395e01c17b497f7b))
* **offline:** add 3s timeout to setup check; redirect to Downloads when offline ([712e11f](https://github.com/kevinch3/NicotinD/commit/712e11f9054546de46f99a7ac452314f77eaec4f))
* payer component update tests ([4707b20](https://github.com/kevinch3/NicotinD/commit/4707b201bc160a0347239aafc8dfd3183415efa7))
* persist search folder browser state in SearchService across navigation ([a8047b9](https://github.com/kevinch3/NicotinD/commit/a8047b97c7f5ca65259431e982f8eb19866f3265))
* player component test mock removal ([a36f2c2](https://github.com/kevinch3/NicotinD/commit/a36f2c20093d40d0fa8aae84976d9b5084c3e3e4))
* player fix for background attempt 1 ([50bb753](https://github.com/kevinch3/NicotinD/commit/50bb7535c9fd34597b907109980c02f426c11146))
* **player:** advance queue correctly when Android screen is locked ([2aacbbf](https://github.com/kevinch3/NicotinD/commit/2aacbbfe1ddc627783a0959c50a4df275466749a))
* **player:** move playNext() inside else branch to avoid double-advancing on repeat-one ([b13df55](https://github.com/kevinch3/NicotinD/commit/b13df55cf175b56c96f999f63ed40649bb597c53))
* **player:** prevent playback restart when preserving tracks offline ([5f7f8aa](https://github.com/kevinch3/NicotinD/commit/5f7f8aa514420770c54cd9f97d176202d08ffa58))
* **player:** resume playback after PWA returns from background on Android ([46ce4d5](https://github.com/kevinch3/NicotinD/commit/46ce4d5c5841d0f18f368a9c8ea8ca2c49a2fe5f))
* playlists — theme tokens in modal, dynamic confirm label, always-visible grid search ([d3a03d7](https://github.com/kevinch3/NicotinD/commit/d3a03d720d3180171845a054f2afc61e960755d3))
* prepend directory path to bare filenames from slskd browse API ([ba38073](https://github.com/kevinch3/NicotinD/commit/ba38073074e1495516f1e3b62127ab527ef66e7c))
* **pwa:** persist player queue and restore state on app restart ([adacca3](https://github.com/kevinch3/NicotinD/commit/adacca36fbd58ad14252bbc821e07202cb8272a1))
* **pwa:** write full snapshot on pagehide to close state-loss race ([3f44af9](https://github.com/kevinch3/NicotinD/commit/3f44af93c9355281b5b4e38bf09a2c9363862206))
* **remote-playback:** WebSocket stability, health endpoint, cleaner UI ([0433f3d](https://github.com/kevinch3/NicotinD/commit/0433f3da8fab1d0bf69a44bce95e4d81522196a0))
* remove dependency from test ([93b2307](https://github.com/kevinch3/NicotinD/commit/93b23077cc1fc8baecc3f3261947ad964f95c8a8))
* remove unused dbModule import in downloads.test.ts ([18b339b](https://github.com/kevinch3/NicotinD/commit/18b339b91a45b6f94e6a2820240d6ae833c90a06))
* replace bun image ([62a0984](https://github.com/kevinch3/NicotinD/commit/62a098454933ac4588e79d31a56697f6ed4ebebb))
* reset full failure state in clearPersistentFailure and disconnect ([45d4450](https://github.com/kevinch3/NicotinD/commit/45d445055115c70e2d21fe4533269c762ff3ab5c))
* search error handling and logs ([bba8e26](https://github.com/kevinch3/NicotinD/commit/bba8e26ab1fdfa52e50b439541070d02a37f62c6))
* **security:** shell injection, open CORS, unbounded Set, and type safety ([9f7d2b0](https://github.com/kevinch3/NicotinD/commit/9f7d2b09f2362d514780e51fcf9b35b2ff1b806c))
* serveStatic path relative ([d9b9c88](https://github.com/kevinch3/NicotinD/commit/d9b9c889bcd34f1f4c46b24d135c6fce794e4059))
* **share:** add ON DELETE CASCADE to share_tokens.created_by ([60264c3](https://github.com/kevinch3/NicotinD/commit/60264c391442369393b679dc1190bf0b5f31fcb0))
* **share:** fold static classes into [class] binding on share buttons ([84294c1](https://github.com/kevinch3/NicotinD/commit/84294c10ab54ce035ffa317413d44de48b6aa046))
* **share:** interceptor header passthrough, stable audio ref, readonly signals ([46a1d11](https://github.com/kevinch3/NicotinD/commit/46a1d1102fd700632a6b3b79d351789318a30df8))
* **share:** test isolation cleanup and remove non-null assertion ([115b4d7](https://github.com/kevinch3/NicotinD/commit/115b4d7094150a449fd35f5b379175fb25e4ece9))
* **slskd-client:** handle slskd 0.25 shares API response format ([545c528](https://github.com/kevinch3/NicotinD/commit/545c5287ee7abd6b30ebfe3fb65031a2673d70fb))
* **slskd:** retry browse on 5xx to mitigate flaky peer connections ([3cc1f01](https://github.com/kevinch3/NicotinD/commit/3cc1f01eea25bc9d66b113bab21085f1adf3af57))
* **slskd:** retry download enqueue on 5xx peer connection failures ([07bf41c](https://github.com/kevinch3/NicotinD/commit/07bf41ca2bf19b34cc2916c393ff810bf0d4228c))
* start transfer polling from layout shell so active downloads and progress are visible ([6d20323](https://github.com/kevinch3/NicotinD/commit/6d203236fc80e3d6917caf52e5d643bde764aaca))
* stuck queued ([f843ec1](https://github.com/kevinch3/NicotinD/commit/f843ec1aed67fb933e5d0cbeb193d0562c377276))
* **system:** drain findProc stderr pipe and make SSE write handler synchronous ([141d0c2](https://github.com/kevinch3/NicotinD/commit/141d0c2c2c2e95d3d2a7e0f4741f2e35a7ae5e63))
* **system:** handle missing docker CLI in log stream endpoint ([0e0b362](https://github.com/kevinch3/NicotinD/commit/0e0b362eef8a3d43410094bdea51b645bdd92fb0))
* **system:** validate service name allowlist in log stream endpoint ([3fe3d11](https://github.com/kevinch3/NicotinD/commit/3fe3d11c310bad2b6579c50d5e98ee9ad5fce202))
* **tailscale:** runtime type guard on AuthURL and resume polling after disconnect ([04ef4b4](https://github.com/kevinch3/NicotinD/commit/04ef4b4aad646999979950ad9de8b1d8c8d2cec6))
* **tailscale:** single service instance, safe secrets write, clear key on disconnect ([eff8d52](https://github.com/kevinch3/NicotinD/commit/eff8d52c9372d62a003459d3c7ad79cf0a703e85))
* test for now-playing ([f93fdee](https://github.com/kevinch3/NicotinD/commit/f93fdee860f73c3f55182d1f4b6aa5e5df29ffb0))
* theme contrast dark ([3607832](https://github.com/kevinch3/NicotinD/commit/36078325eb0096877a45082c0dbf270e9e31388c))
* unsubscribe router.events on LayoutComponent destroy with takeUntilDestroyed ([a6044eb](https://github.com/kevinch3/NicotinD/commit/a6044eb6eb9c4ba541b23ccedd1563985d23b321))
* use HostListener for Escape key in ConfirmDialogComponent ([339fd1c](https://github.com/kevinch3/NicotinD/commit/339fd1cbc240b043fd4a859eeabfd2b9972977b4))
* use theme tokens in TrackRow context menu dropdown ([a430cfc](https://github.com/kevinch3/NicotinD/commit/a430cfcb42a3fea26e15e03da3e6d2e87895cbcf))
* **watcher:** use full scan and leaf-only path for slskd downloads ([9859bb5](https://github.com/kevinch3/NicotinD/commit/9859bb5eac61dc208f386ad02e0d2631e2a8f84f))
* **web/api:** type getDownloads() return as SlskdUserTransferGroup[] ([512d7ee](https://github.com/kevinch3/NicotinD/commit/512d7ee00f17a77e526b53519e88398b50c41ee1))
* **web/downloadStatus:** guard empty-files edge case + add disabled assertions in tests ([552f40b](https://github.com/kevinch3/NicotinD/commit/552f40b39ac4cfa11b1936d00d63af50b51fcb30))
* **web/FolderBrowser:** add optimistic Queued state to Download all button ([49cc63f](https://github.com/kevinch3/NicotinD/commit/49cc63f0aef139867ba51929b4cc291501927394))
* **web/search:** filter size=0 stubs + wire track download buttons to live transfer status ([8ac095a](https://github.com/kevinch3/NicotinD/commit/8ac095abd80c862f6a4c2cb8f91065f1cf751a5b))
* **web:** add type guard on downloadedFolders localStorage hydration ([1c6acc8](https://github.com/kevinch3/NicotinD/commit/1c6acc8d20e033fdfcf0545a0e69c04ad7dc773b))
* **web:** align REGISTER remoteEnabled default with store — opt-out by default ([454cb2c](https://github.com/kevinch3/NicotinD/commit/454cb2cc47df3d21cf353e3f9ccd5d2016e263d5))
* **web:** complete theme var migration for playlists text elements ([0ccef6a](https://github.com/kevinch3/NicotinD/commit/0ccef6a790ab815647297267004896e81dc9a192))
* **web:** filter size=0 stubs from folderFiles before getFolderDownloadLabel ([2ab8b91](https://github.com/kevinch3/NicotinD/commit/2ab8b91c8ee8f07d99a55fed50956c88b91b4d1e))
* **web:** guard onPause handler against store-driven and inactive-device pauses ([dfc2095](https://github.com/kevinch3/NicotinD/commit/dfc2095c26ad58167969f531b0ed1896aae383ae))
* **web:** guard remote playback provider against disabled-device auto-play ([9fd051a](https://github.com/kevinch3/NicotinD/commit/9fd051a12a08dc055ee9dac2d6aade418926862a))
* **web:** keep playlist picker open when library add-to-playlist fails ([979cf19](https://github.com/kevinch3/NicotinD/commit/979cf19652bdcd2eeb6eed44cc9fc44cc653fcb0))
* **web:** legibility — raise min text size to 12px, fix page padding and player height ([9b4c48a](https://github.com/kevinch3/NicotinD/commit/9b4c48ab543eaa36232e9d8e84b2240b8d17b89a))
* **web:** normalise path separators in isPathEffectivelyQueued ([dd138ee](https://github.com/kevinch3/NicotinD/commit/dd138ee93374bfaa1e0d294a913ffad068d5b1f7))
* **web:** offline tab — error handling in removeOfflineTracks and picker dismiss ([f1cadbd](https://github.com/kevinch3/NicotinD/commit/f1cadbd1e2703f66511cb6413588f9a69ec4d728))
* **web:** render TrackContextMenu via portal to escape NowPlaying stacking context ([2d0f1d4](https://github.com/kevinch3/NicotinD/commit/2d0f1d4f4f6417bb91f381f11d9c92d63331baa2))
* **web:** strict null check and hoist remoteEnabled read in RemotePlaybackProvider ([abb0ae5](https://github.com/kevinch3/NicotinD/commit/abb0ae59302959451e6792ac587f66332dde0602))
* **web:** suppress TS6 baseUrl deprecation warning in Docker build ([fdf9eb9](https://github.com/kevinch3/NicotinD/commit/fdf9eb9f799d6df5a38bd02daf8481ab5d8e66da))
* **web:** sync isPlaying store flag from audio play/pause events ([fa10429](https://github.com/kevinch3/NicotinD/commit/fa10429449e6c63eb5da409302a6e8f7f3b88f1a))
* **web:** theme-aware buttons/cards in library+playlists; fix offline select-all under active filter ([395c0ee](https://github.com/kevinch3/NicotinD/commit/395c0eee8b00b938b122d677486c86145fb94634))
* **web:** use folder-level optimistic state to prevent cross-folder download bleeding ([7737ce8](https://github.com/kevinch3/NicotinD/commit/7737ce808ae9201c22f44875735ccadc5988e75e))
* **web:** use prefix matching for isFolderQueued — covers sub-folder navigation ([2383531](https://github.com/kevinch3/NicotinD/commit/23835314c37d4432f91f512fa7d4b608ce9bf268))
* **web:** use removeItem instead of clear() in remote-playback test ([d99b9ee](https://github.com/kevinch3/NicotinD/commit/d99b9ee7c0cdd6efbe18330ecbc4e3d6a2194f55))
* **web:** use theme vars for track-row and playlist title colors ([397f1cd](https://github.com/kevinch3/NicotinD/commit/397f1cd0de180236c723d7a50412392f4af28942))
