# Dependency refresh (December 2026)

This change refreshes the application, documentation, workspace tooling, Android SDK configuration, and GitHub Actions as one isolated dependency-only change. It does not change the mini-app SDK contract, SQLite schema or backup format, sandbox limits, application identity, signing configuration, or supported Android ABIs.

## Direct dependency changes

| Area                   | Previous                                    | Updated                                                                    | Compatibility note                                                                                                 |
| ---------------------- | ------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Expo                   | SDK 57 (`expo ~57.0.9`)                     | SDK 58 (`expo ~58.1.2`)                                                    | Latest stable Expo SDK; packages resolved with Expo's SDK 58 compatibility metadata.                               |
| React Native           | 0.86.2                                      | 0.88.2                                                                     | Expo SDK 58's paired React Native release.                                                                         |
| React                  | 19.2.3                                      | 19.3.0                                                                     | Kept at Expo SDK 58's supported version; npm has 19.3.1, which is outside the SDK's verified pairing.              |
| Expo modules           | `@expo/ui ~57.0.7`; Expo modules `~57.0.x`  | `@expo/ui ~58.1.1`; module versions recorded in `apps/mobile/package.json` | Matched to Expo SDK 58.                                                                                            |
| Vector icons           | `@react-native-vector-icons/lucide 13.1.2`  | 14.0.0                                                                     | Peer requirements accept Expo, React Native, and React.                                                            |
| React Native safe area | 5.7.0                                       | 5.11.1                                                                     | Latest compatible minor line.                                                                                      |
| TypeScript (mobile)    | 7.0.2                                       | 6.0.3                                                                      | Expo SDK 58's supported TypeScript version. npm TypeScript 7.0.2 remains in the root and native module workspaces. |
| React/Node types       | React types `~19.2.2`; Node types 26.1.2    | React types `~19.3.3`; Node types 26.6.11                                  | Aligned to the current React/Node release lines.                                                                   |
| Documentation          | Starlight 0.41.4, Astro 7.1.5, Sharp 0.35.3 | Starlight 0.43.2, Astro 7.4.14, Sharp 0.35.6                               | Starlight's Astro 7 peer range is satisfied.                                                                       |
| Workspace format/lint  | Oxfmt 0.61.0; Oxlint 1.76.0                 | Oxfmt 0.82.0; Oxlint 1.97.0                                                | Updated direct tooling dependencies.                                                                               |
| Package manager        | pnpm 11.17.0                                | pnpm 12.28.0                                                               | Lockfile regenerated and supply-chain policy checked with pnpm 12.28.0.                                            |
| CI Node                | 24.18.0                                     | 26.14.0                                                                    | CI uses the current LTS release; the documented minimum remains Node 24.16.0.                                      |

The complete resolved transitive dependency changes are in `pnpm-lock.yaml`.

## Android and CI tooling

| Area                | Updated configuration                                                                                                                                          | Reason                                                                                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android compile SDK | 36 → 37                                                                                                                                                        | Matches the SDK 58 Android compile target.                                                                                                         |
| Android target SDK  | 36                                                                                                                                                             | Retained to preserve the current target behavior; compile API can advance independently.                                                           |
| Android Build Tools | 36.0.0 → 37.0.0                                                                                                                                                | Matches the compile SDK and release inspection tooling.                                                                                            |
| Android min SDK     | 24                                                                                                                                                             | Preserves supported Android 7.0 devices.                                                                                                           |
| Android NDK         | 27.1.12297006                                                                                                                                                  | Retained from Expo's SDK 58 EAS image/toolchain pairing; upgrading NDK independently is not covered by Expo's SDK matrix.                          |
| CMake               | 3.22.1                                                                                                                                                         | Retained because it is the SDK 58/QuickJS native build toolchain currently exercised by the project.                                               |
| Java                | 17                                                                                                                                                             | Retained; required by the Expo SDK 58 Android build environment.                                                                                   |
| GitHub Actions      | setup-node 7.2.0; setup-java 6.3.0; pnpm/action-setup 6.1.1; upload-artifact 7.0.2; download-artifact 8.0.2; deploy-pages 5.0.1; attest-build-provenance 4.2.2 | Updated to current stable releases and pinned to immutable commit SHAs. Existing current checkout and upload-pages-artifact pins remain unchanged. |

The Expo-generated Gradle wrapper and Android Gradle Plugin versions remain the SDK 58 template versions. Expo SDK 58 and React Native ship their Android Gradle integration against those versions; moving independently to a newer Gradle/AGP pair is deferred until Expo declares and validates that pairing. The four supported release ABIs remain `armeabi-v7a`, `arm64-v8a`, `x86`, and `x86_64`.

## Phase 3 compatibility audit

Expo's current stable release remains SDK 58. The project uses Expo 58.1.2, React Native 0.88.2, and React 19.3.0. `expo install --check` confirms these SDK-compatible versions. The next React Native release, 0.89.0, is not the React Native line paired with SDK 58. React 19.3.1 is available but Expo's compatibility check requires 19.3.0. No newer stable Expo SDK was available during this audit.

Expo Doctor found that the application declared `expo-modules-core` directly. That app-level dependency was removed; the two local native module workspaces keep `expo-modules-core ~58.2.1` as a development dependency for type-checking, while the installed Expo package provides the SDK-matched runtime copy. Expo Doctor and `expo install --check` both pass after the change.

The mobile workspace keeps TypeScript 6.0.3 because Expo SDK 58's compatibility check requires `~6.0.3`. TypeScript 7.0.2 remains in the root and local native-module workspaces; using it in the mobile app causes Expo Doctor to report a major version mismatch.

The following transitive packages were refreshed to the compatible stable versions requested by open Dependabot updates:

| Package           | Previous | Updated | Notes                                                   |
| ----------------- | -------- | ------- | ------------------------------------------------------- |
| `brace-expansion` | 5.0.9    | 5.1.4   | Compatible with the repository's Node 24+ runtime.      |
| `compression`     | 1.8.1    | 1.8.2   | Includes the upstream CVE-2026-87776 fix.               |
| `cross-spawn`     | 7.0.6    | 7.1.2   | Transitive dependency update.                           |
| `node-forge`      | 1.4.0    | 1.4.4   | Includes upstream security and correctness fixes.       |
| `shell-quote`     | 1.10.0   | 1.12.0  | Transitive dependency update.                           |
| `source-map-js`   | 1.2.1    | 1.3.0   | Consolidates consumers on the newer compatible release. |
| `terser`          | 5.49.0   | 5.51.4  | Transitive dependency update.                           |

The workspace dependency audit found no other direct updates compatible with the Expo SDK matrix. The remaining npm updates reported by `pnpm outdated`—React 19.3.1, React Native 0.89.0, and TypeScript 7.0.2 in the mobile app—are intentionally held at Expo's verified versions above. Android Gradle, Android Gradle Plugin, Kotlin, NDK, and CMake remain on the Expo SDK 58 native template/toolchain versions; they are updated with the next Expo-supported toolchain instead of independently.

GitHub Actions were checked against their upstream releases and remain pinned to immutable commits at their latest compatible stable versions. The outstanding deploy-pages, pnpm/action-setup, and Astro Dependabot updates were already superseded by the Expo SDK 58 dependency refresh commit `e9d1292`. The seven transitive upgrades above replace Dependabot PRs #133–#139 in Phase 3 dependency commit `5305333`; those PRs are closed after the replacement commit and checks are in place.

The Android instrumentation-only dependencies use stable AndroidX Test releases: runner 1.7.0, core 1.7.0, and ext:junit 1.3.0. They are added to the generated `androidTest` configuration only, so they do not enter the application runtime dependency graph.

## Preserved public and native boundaries

- Mini-app SDK versions 1.0, 1.1, and 1.2 and generated declarations remain unchanged.
- QuickJS sandbox limits, virtual imports, isolation behavior, and native module responsibilities remain unchanged.
- SQLite user data, ordered migrations, transaction behavior, and published v2 backup/restore format remain unchanged.
- Android package name `com.darbyjack.pockettools`, signing configuration/lineage, and ABI outputs remain unchanged.

## Validation record

Validation commands and results are recorded in the pull request description after the dependency checks, Android instrumentation, ABI builds, and release APK inspection complete.
