# Phase 4 vulnerability triage — `pnpm audit` (Workstream A)

Branch: `feat/phase4-motion-accessibility` (PR #144). Fresh run
2026-12-10 from `/root/dev/Pocket-Tools`, `pnpm` 12.28.0 on PATH,
Node v24.19.0, Expo SDK 58 (`expo` ~58.1.2, `react-native` 0.88.2).

**This document is the only file created by this triage.** No
dependency, lockfile, `package.json`, or code was modified, no
`pnpm audit --fix` was run (pnpm has no safe dry-run for it), and
nothing was committed. Read-only commands wrote only to
`/tmp/opencode/` (`audit.json`, `prod.json`, `outdated.json`,
`why-*.json`).

## Refreshed count

```
$ pnpm audit --json > /tmp/opencode/audit.json   # exits 1 by design when vulns exist
$ pnpm audit
19 vulnerabilities found
Severity: 7 moderate | 12 high
```

Identical to `docs/PHASE4_VALIDATION.md` §4: **19 advisory entries,
7 moderate / 12 high, 0 critical/low/info, 6 distinct packages**.
One counting subtlety: the two `ws` entries are the _same_ GHSA
(`GHSA-37g9-w4hg-h9qr`) reported for two version ranges
(`8.21.1` and `7.5.13`), so there are 18 distinct GHSA IDs behind
pnpm's 19-entry count. `pnpm audit --json` lists no CVE identifiers
(only GHSA IDs/URLs and CWE), so none are claimed here.

Audit metadata for this run: 482 dependencies, 392 devDependencies,
204 optionalDependencies, 933 total.

## How “shipped in the APK” was determined (the trap)

`pnpm audit` reports the whole workspace install set. Two different
questions must not be conflated:

1. **Is the package in the Node install set of a production
   dependency?** For five of the six packages, yes in the pnpm
   sense: `expo` (a production dependency of `apps/mobile`) declares
   `@expo/cli`, `@expo/metro-config`, `@expo/fingerprint`, etc. as its
   own `dependencies`, so `pnpm list --prod --depth=Infinity --json`
   and `pnpm why <pkg> --prod` reach them. Audit finding paths are
   rooted at `apps__mobile`, `modules__pocket-notifications`, and
   `modules__pocket-quickjs` for these five.
2. **Does it reach the shipped app — reachable from the Metro entry
   (`apps/mobile/index.ts` → `App.tsx`/`src/**`) into the Hermes
   bundle or native APK?** For all six packages, **no evidence of
   inclusion, and positive evidence of exclusion**:
   - No import/require of `nanoid`, `@xmldom/xmldom`, `js-yaml`,
     `ws`, `minimatch`, or `css-what` exists in `apps/mobile/src`,
     `apps/mobile/App.tsx`/`index.ts`, `modules/*/src`, or
     `packages/sdk-contract/src` (the only textual hits are package
     names in the generated workspace-wide legal-notice inventory
     `apps/mobile/src/generated/legal-notices.json`, which inventories
     the install set, not APK contents).
   - The immediate parents are Node-side tooling entry points, not
     the runtime `expo` entry: `expo/metro-config.js`,
     `expo/fingerprint.js`, and `expo/config-plugins.js` are three-line
     Node shims (`module.exports = require('@expo/metro-config')`
     etc.) loaded by Metro/CLI/prebuild on the developer/CI machine,
     whereas the app imports only the main `expo` entry
     (`registerRootComponent`).
   - `css-what` is not reachable from production at all:
     `pnpm why css-what --prod` returns nothing; its only chain is
     `apps/docs` (devDependencies: `astro` 7.4.14,
     `@astrojs/starlight` 0.43.2) → `svgo`/`css-select`.

Remediation classes used below:

- **(a)** Patched version lies inside the current parent semver
  range(s) — a lockfile-only update is _range-legal_ (still needs its
  own PR, `pnpm check`, Expo Doctor, and a build smoke test; this
  triage did not execute any update).
- **(b)** Patched version lies outside the current parent range —
  requires an Expo SDK 58-aligned parent release
  (`npx expo install --check` territory). Must not be forced with an
  override.
- **(c)** Docs/dev-only — can move independently of the mobile app
  (via its own parent stack, not by overriding the package).
- **(d)** No fix listed. **No package is in class (d)** — every
  advisory lists a patched version.

## Summary table

| Package (installed)     | Severity (entries)       | Shipped in APK?                                                                                                          | Exploitability note                                                                                                                                                                         | Fix version               | Class | Recommendation                                                                                             |
| ----------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----- | ---------------------------------------------------------------------------------------------------------- |
| `nanoid` 3.3.16         | high (1)                 | No — Node build tooling only (pnpm-prod transitive via `expo>@expo/cli>@expo/metro-config>postcss`)                      | Infinite loop only for custom generators called with size 0; postcss calls `nanoid(6)`; no app call site                                                                                    | `>=3.3.18`                | (a)   | Lockfile-only candidate in a dedicated update PR (see §nanoid)                                             |
| `@xmldom/xmldom` 0.8.13 | high (8), moderate (2)   | No — Node build tooling only (via `expo>@expo/config(-plugins)>@expo/plist`)                                             | Injection/ReDoS/quadratic parsing of crafted XML; in-tree use parses local plist XML on the build machine; app parses no XML/plist                                                          | `>=0.8.15`                | (a)   | Lockfile-only candidate; test plist/config/prebuild path                                                   |
| `js-yaml` 4.3.1         | high (1)                 | No — Node build tooling only (via `expo>@expo/cli>@expo/xcpretty`)                                                       | CPU exhaustion from crafted YAML merge keys; in-tree use parses local `Podfile.lock` when formatting Xcode logs                                                                             | `>=4.3.2`                 | (a)   | Lockfile-only candidate                                                                                    |
| `ws` 8.21.1 and 7.5.13  | high (2 entries, 1 GHSA) | No — Node dev-server tooling only (via `@expo/cli`/`@expo/ws-tunnel`; RN `dev-middleware`/`metro`/`react-devtools-core`) | Memory exhaustion via unbounded automatic pongs against a _server_; would require network access to the developer's Metro/dev server; shipped app has no `ws` code (RN WebSocket is native) | `>=8.23.0` / `>=7.5.14`   | (a)   | Lockfile-only candidate; smoke-test Metro/dev server                                                       |
| `minimatch` 10.2.6      | moderate (2)             | No — Node build tooling only (via `expo>@expo/fingerprint`)                                                              | Glob-amplification DoS from crafted patterns; `escape()` mismatch path not called by fingerprint (no call found). Inputs are local paths/ignore patterns at fingerprint time                | `>=11.0.1` and `>=11.0.8` | (b)   | **Defer to Expo-aligned `@expo/fingerprint`/SDK update.** Do not override to 11; accepted risk meanwhile   |
| `css-what` 7.0.0        | moderate (3)             | No — **docs dev-only** (`apps/docs` Astro/Starlight → `svgo` → `css-select`)                                             | CSS-injection / stack-overflow from crafted selectors in SVGs processed at docs-build time on the build machine                                                                             | `>=8.1.0`                 | (c)   | Bump via Astro/`svgo`/`css-select` update in docs workspace; do not override to 8 against `^7.0.0` parents |

## Per-package detail

### nanoid — 3.3.16 (high, 1 entry) — class (a)

| GHSA                | CWE     | Vulnerable | Patched    |
| ------------------- | ------- | ---------- | ---------- |
| GHSA-2v37-7h3g-55p8 | CWE-835 | `<3.3.18`  | `>=3.3.18` |

- **Chain / exposure:** `expo>@expo/cli>@expo/metro-config>postcss>nanoid`
  (also rooted at both `modules__pocket-*` workspaces). pnpm-prod in
  the install-set sense; PostCSS runs in Node during Metro bundling —
  it transforms author CSS on the build machine and its code is not
  part of the RN bundle. A second, already-patched copy exists in
  tree: docs `postcss@8.5.34` → `nanoid@3.3.20` (not flagged).
- **Exploitability:** Advisory title: “custom generators can loop
  indefinitely when size is zero” — i.e. a caller must invoke a
  _custom_ generator with size 0. In-tree call site found:
  PostCSS `input.js` calls `nanoid(6)` (non-secure, fixed size 6),
  so that path does not exercise the vulnerable condition. No app or
  module source calls `nanoid` at all.
- **Remediation (a):** Installed parent `postcss@8.5.25` requires
  `nanoid ^3.3.16` (verified in
  `node_modules/@expo/metro-config/node_modules/postcss/package.json`),
  which admits `>=3.3.18`. Its parent `@expo/metro-config@58.0.26`
  requires `postcss ^8.5.23`, which also admits the already-in-tree
  `postcss@8.5.34` (carrying `nanoid ^3.3.20`). Candidate for a
  lockfile-only update PR; no `package.json`/SDK pin change implied
  by the ranges themselves.

### @xmldom/xmldom — 0.8.13 (8 high, 2 moderate) — class (a)

| GHSA                | Sev      | CWE               | Vulnerable         | Patched    |
| ------------------- | -------- | ----------------- | ------------------ | ---------- |
| GHSA-w2rr-34g9-rvrj | high     | CWE-91            | `>=0.7.0 <=0.8.13` | `>=0.8.15` |
| GHSA-4w3w-2rp5-g8jm | high     | CWE-91            | `>=0.7.0 <=0.8.13` | `>=0.8.15` |
| GHSA-c7q8-3ch8-vqpv | high     | CWE-91            | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-27p8-2357-5qqv | high     | CWE-91            | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-8344-3jmq-59r6 | high     | CWE-407           | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-x4fp-j954-r2f4 | high     | CWE-400, CWE-1333 | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-965w-775f-mr7g | high     | CWE-770           | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-93r5-fhx6-vmg9 | high     | CWE-400, CWE-407  | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-6gmq-8vp8-gcm6 | moderate | CWE-116           | `>=0.7.0 <=0.8.14` | `>=0.8.15` |
| GHSA-6h8r-xr42-gp59 | moderate | CWE-1286          | `>=0.7.0 <=0.8.14` | `>=0.8.15` |

(Full GHSA URLs are `https://github.com/advisories/<id>` for every
row in this document.)

- **Chain / exposure:** `expo>@expo/config>@expo/config-plugins>@expo/plist>@xmldom/xmldom`
  (shortest audit path; longer paths via `@expo/cli`/`prebuild-config`
  are the same install amplified by the circular Expo graph — the
  “100 paths” per advisory are graph paths, not 100 installs).
  In-tree use found: `@expo/plist/build/parse.js` does
  `new DOMParser().parseFromString(xml)` to parse plist XML for
  Expo config/prebuild on the Node build machine. The shipped
  Android app parses no plist/XML. A second, already-unflagged copy
  exists: `@xmldom/xmldom@0.9.12` via `simple-plist>plist`.
- **Exploitability:** Two families per the titles: (i) element/
  attribute/PI/DocType `name` injection and entity-reference
  fragment injection bypassing `requireWellFormed` during
  serialization — requires code constructing XML from
  attacker-influenced names and relying on well-formedness checks;
  no such use was found in the `@expo/plist` build code inspected
  (its xmldom use is parsing). (ii) Quadratic-time/memory and ReDoS
  parser DoS — requires feeding crafted malformed XML to the parser.
  On a developer/CI machine that input would be a local plist file
  in a checked-out project; it is not input to the shipped app
  (mini-apps are JS, backups are JSON — no XML parsing in app source).
- **Remediation (a):** `@expo/plist@0.10.2` requires
  `@xmldom/xmldom ^0.8.8`, which admits `0.8.15` (`<0.9.0`). A
  lockfile-only move of the 0.8.13 copy to `>=0.8.15` is range-legal;
  validate the config/prebuild path in the update PR. (The 0.9.12
  copy sits outside this parent's range and is not a reason to jump
  ranges.)

### js-yaml — 4.3.1 (high, 1 entry) — class (a)

| GHSA                | CWE              | Vulnerable       | Patched   |
| ------------------- | ---------------- | ---------------- | --------- |
| GHSA-2883-xcg3-v3hh | CWE-400, CWE-407 | `>=4.0.0 <4.3.2` | `>=4.3.2` |

- **Chain / exposure:** `expo>@expo/cli>@expo/xcpretty>js-yaml`.
  `@expo/xcpretty` (“Parse and format xcodebuild logs”, CLI bin
  `excpretty`) is Node/iOS build-log tooling. In-tree use found:
  `parsePodfileLock.js` calls `load(str)` from `js-yaml` to parse a
  `Podfile.lock`. This project builds Android; no YAML from app
  users reaches this code, and it is not bundled.
- **Exploitability:** Title: “`maxTotalMergeKeys` does not limit CPU
  use for empty merge sources” — CPU exhaustion requires a crafted
  YAML document with many empty merge sources fed to `load()`. Here
  that would mean a crafted local `Podfile.lock` processed by Expo
  CLI log formatting on a developer machine.
- **Remediation (a):** `@expo/xcpretty@4.4.7` requires
  `js-yaml ^4.1.0`, which admits `>=4.3.2`. Lockfile-only candidate.

### ws — 8.21.1 and 7.5.13 (high, 2 entries / 1 GHSA) — class (a)

| GHSA                | CWE              | Vulnerable (installed)     | Patched    |
| ------------------- | ---------------- | -------------------------- | ---------- |
| GHSA-37g9-w4hg-h9qr | CWE-400, CWE-770 | `>=8.0.0 <8.23.0` (8.21.1) | `>=8.23.0` |
| GHSA-37g9-w4hg-h9qr | CWE-400, CWE-770 | `>=7.0.0 <7.5.14` (7.5.13) | `>=7.5.14` |

- **Chains / exposure:** `ws@8` via `expo>@expo/cli>ws` and
  `expo>@expo/cli>@expo/ws-tunnel>ws` (the tunnel is a Node proxy
  between the Expo dev server on the developer machine and tunnel
  endpoints — tunnel code inspected is bundled server-side JS
  requiring `ws` in Node). `ws@7` via `react-native@0.88.2`
  (`@react-native/community-cli-plugin>@react-native/dev-middleware`,
  `metro`, `react-devtools-core`) — all Node dev-server/inspector/
  DevTools server code (`@react-native/dev-middleware` dist files
  `require('ws')`; Metro bin is a Node server). The app's own
  WebSocket API is React Native's native-backed
  `Libraries/WebSocket` (`NativeWebSocketModule`), not the npm `ws`
  package, and no app/module source imports `ws`. `expo-dev-client`
  being a mobile dependency does not pull npm `ws` into the APK; the
  tunnel/server side runs on the dev machine.
- **Exploitability:** “Memory exhaustion DoS via unbounded automatic
  pong responses” — a _server-side_ flaw: a peer must be able to
  connect to the WebSocket server and drive pong responses. The
  reachable servers here are localhost developer-machine services
  (Metro/dev-middleware/`@expo/cli`, React DevTools). That is a
  developer-environment exposure while the dev server runs, not an
  exposure of the shipped app to its users.
- **Remediation (a):** Both patched lines are inside every current
  parent range: `ws@8` — `@expo/cli@58.1.24` requires `^8.12.1`,
  `@expo/ws-tunnel@2.1.1` peers `^8.0.0` ⇒ `>=8.23.0` admitted;
  `ws@7` — `react-native@0.88.2`, `@react-native/dev-middleware@0.88.2`,
  `metro@0.87.3`/`0.88.1` require `^7.5.10`, `react-devtools-core@6.1.5`
  requires `^7` ⇒ `>=7.5.14` admitted. Lockfile-only candidate;
  smoke-test Metro startup in the update PR.

### minimatch — 10.2.6 (moderate, 2 entries) — class (b), deferred

| GHSA                | CWE     | Vulnerable         | Patched    |
| ------------------- | ------- | ------------------ | ---------- |
| GHSA-g3hv-75wg-m249 | CWE-405 | `>=7.0.0 <11.0.1`  | `>=11.0.1` |
| GHSA-c859-jr93-m5j4 | CWE-116 | `>=7.4.0 <=11.0.7` | `>=11.0.8` |

- **Chain / exposure:** `expo>@expo/fingerprint>minimatch`.
  `@expo/fingerprint@0.22.0` (required by `expo@58.1.2` as
  `^0.22.0`; subpath shim `expo/fingerprint.js`) is a Node CLI/library
  that hashes project files. In-tree use found:
  `fingerprint/build/utils/Path.js` constructs
  `new Minimatch(filePath, options)` to match local file paths
  against local ignore patterns. Not imported by the app entry;
  not in the bundle.
- **Exploitability:** (i) globparts-amplification DoS requires a
  crafted glob pattern/path combination complex enough to amplify;
  here patterns/paths come from the local project being
  fingerprinted on a developer/CI machine. (ii) `minimatch.escape()`
  output matching more/less than literal input — no call to
  `minimatch.escape` was found in `@expo/fingerprint`'s build output
  (only an unrelated comment), so that specific path appears
  unexercised by this parent.
- **Remediation (b):** `@expo/fingerprint@0.22.0` requires
  `minimatch ^10.2.6` (`<11.0.0`). Both fixes (`>=11.0.1`,
  `>=11.0.8`) are **outside** that range — no lockfile-only move
  within the current parent exists. Fix requires an Expo-aligned
  `@expo/fingerprint` release (or SDK update) adopting minimatch 11,
  confirmed with `expo install --check`/Expo Doctor at that time per
  the Phase 3 policy in `docs/DEPENDENCY_REFRESH_2026-12.md`.
  **Do not** force this with a pnpm override to `^11` (that would put
  the parent out of its declared range and outside Expo's verified
  SDK 58 set). Accepted risk until then: build-machine-only,
  local-input-only, moderate severity.

### css-what — 7.0.0 (moderate, 3 entries) — class (c), docs-only

| GHSA                | CWE     | Vulnerable       | Patched   |
| ------------------- | ------- | ---------------- | --------- |
| GHSA-4x64-245j-54h4 | CWE-116 | `>=3.0.0 <8.1.0` | `>=8.1.0` |
| GHSA-2xp8-p559-r942 | CWE-674 | `>=2.0.0 <8.1.0` | `>=8.1.0` |
| GHSA-9j36-46c5-8qff | CWE-674 | `>=3.0.0 <8.1.0` | `>=8.1.0` |

- **Chain / exposure:** Exclusively
  `apps__docs>astro>svgo>(css-select>)css-what` in audit paths;
  `pnpm why css-what` shows only `astro@7.4.14` /
  `@astrojs/starlight@0.43.2` (both **devDependencies** of
  `@pocket-tools/docs`) and `pnpm why css-what --prod` is empty.
  Docs tooling is never shipped in the APK. In-tree use: `svgo`
  `lib/style.js` calls `csswhat.parse(selector)` while optimizing
  SVGs during the Astro docs build.
- **Exploitability:** (i) accepting/re-emitting raw CSS structural
  delimiters in selectors (scope-escape/CSS injection in consumers)
  and (ii)/(iii) deeply nested selectors overflowing/exhausting the
  parser/serializer call stack — all require crafted selector/CSS
  input. Here the input is the repository's own docs/SVG assets at
  docs-build time on the build machine; the published static output
  contains no `css-what` code.
- **Remediation (c):** Parents `svgo@4.1.0` and `css-select@6.0.0`
  both require `css-what ^7.0.0`, so `>=8.1.0` is outside current
  ranges — but this stack is independent of Expo/mobile. Fix rides
  an Astro/Starlight/`svgo`/`css-select` update in `apps/docs` when
  upstream adopts `css-what` 8. Do not override `css-what` to 8
  against the `^7.0.0` parents.

## Cross-check against `docs/PHASE4_VALIDATION.md` §4

Agrees exactly: 19 entries, 7 moderate / 12 high, the six package
names, severities, installed vulnerable versions, patched versions,
and GHSA list. §9's integration line (“19 vulnerabilities
(7 moderate / 12 high); Expo/Astro transitive + docs-only chains;
bumps gated on Expo SDK 58 compatibility — not force-upgraded”) is
also consistent on the count.

Discrepancies / imprecisions found (none change the count):

1. §4 table labels the `@xmldom/xmldom` high row “(×7 advisories)”
   but lists **8** GHSA IDs; fresh audit confirms **8 high + 2
   moderate = 10** for this package. The row data is right; the
   “×7” label is not.
2. §4 prose says “the other **six** packages enter the mobile
   workspace…” after discussing `css-what`. There are **five**
   non-docs packages (`nanoid`, `@xmldom/xmldom`, `js-yaml`, `ws`,
   `minimatch`) and **six distinct packages total** including
   `css-what`.
3. §4 summarises all `@xmldom/xmldom` high advisories as
   `<=0.8.14`; the audit JSON gives `<=0.8.13` for GHSA-w2rr-34g9-rvrj
   and GHSA-4w3w-2rp5-g8jm. Immaterial: installed 0.8.13 is in every
   range and the patched floor `>=0.8.15` is unchanged.
4. §4's path attribution (“via `expo` / `expo-dev-client` /
   `@expo/ui` / `@react-native-vector-icons/lucide`”) describes the
   `pnpm why` circular graph. Audit finding paths are actually
   rooted at `apps__mobile`, `modules__pocket-notifications`, and
   `modules__pocket-quickjs`, with shortest chains through
   `expo>@expo/cli`, `expo>@expo/config(-plugins)`, or
   `expo>@expo/fingerprint`; `expo-dev-client`/`@expo/ui`/
   vector-icons appear only as circular dependents/alternate longer
   paths, not as entry roots.
5. §4/§9 “bumps gated on Expo SDK 58 compatibility” is over-broad as
   a blanket statement: with the range evidence above, only
   `minimatch` is actually SDK/range-gated (class b). `nanoid`,
   `@xmldom/xmldom`, `js-yaml`, and both `ws` lines have patched
   versions inside their current parent ranges (class a, still
   requiring test validation), and `css-what` is gated by the
   Astro/`svgo` stack, not by Expo (class c).
6. Minor/environmental: §4 notes pnpm was not on PATH (corepack was
   used) and Expo Doctor could not complete in that environment;
   §9 later records Doctor 20/20 on the integrated installed tree.
   This triage re-ran neither Doctor nor any build (out of scope);
   `pnpm outdated` (read-only) reports no direct-dependency updates
   available (only `pnpm` itself, 12.28.0 → 12.29.0, in dev).

## Bottom line

- **Production-exposed in the shipped mobile app: none — 0 of 19
  entries, 0 of 6 packages.** Every finding is either Node-side
  Expo/React-Native dev-and-build tooling (16 entries: `nanoid`,
  `@xmldom/xmldom`, `js-yaml`, `ws`, `minimatch`) running on the
  developer/CI machine, or docs-only dev tooling (3 entries:
  `css-what`). Five packages are present in the pnpm _install set_
  of the production `expo` dependency — that is precisely the trap:
  install-set presence via `@expo/cli`/`@expo/metro-config`/
  `@expo/fingerprint` does not put their code in the Hermes bundle
  or APK, and no app/module source imports any of them.
- **Residual real-world surface** is the developer/CI machine while
  Metro/Expo tooling runs (dev servers, log formatting, plist/YAML
  parsing of local project files, docs build). That is worth fixing
  via the update path below, but it is not a shipped-app
  vulnerability and there is no evidence any vulnerable path is
  exercised with attacker-controlled input in this repo today.

Recommended action order (separate PRs, not done here):

1. **Lockfile-only update PR (class a)** for `nanoid` (via
   `postcss`), `@xmldom/xmldom`, `js-yaml`, and `ws` (both lines) —
   patched versions are inside current parent ranges. Land only
   after `pnpm check`, Expo Doctor, a Metro/dev-server smoke test,
   re-running `pnpm audit` (expected to drop to the 5 remaining
   entries if the update takes), and regenerating any affected
   license/SBOM inventories.
2. **Docs stack bump (class c)** — update Astro/`svgo`/`css-select`
   in `apps/docs` when upstream adopts `css-what >=8.1.0`; verify
   with `pnpm docs:build` and a re-audit. Independent of mobile.
3. **Defer `minimatch` (class b)** — accepted risk (moderate,
   build-machine-only) until an Expo SDK 58-aligned
   `@expo/fingerprint` adopts `minimatch >=11.0.8`; re-check with
   `expo install --check` on each Expo patch release. Do not force
   an override.

**Explicitly not changed by this triage:** no dependency,
lockfile, `package.json`, application code, or test was modified;
`pnpm audit --fix` and `pnpm update` were not run; no commit was
made. The sole created file is this document,
`docs/PHASE4_VULN_TRIAGE.md`. All other working-tree changes
present during the run belong to parallel workstreams and were not
touched.

## Evidence commands (reproducible, read-only)

```bash
pnpm audit --json > /tmp/opencode/audit.json   # exit 1 expected; metadata: 7 moderate / 12 high
pnpm list --prod --depth=Infinity --json       # install-set reachability (see trap note above)
pnpm list expo react-native --depth=0          # SDK 58 pins: expo 58.1.2, react-native 0.88.2
pnpm why nanoid|@xmldom/xmldom|js-yaml|ws|minimatch|css-what [--prod]
pnpm outdated                                  # direct deps only: nothing outdated except pnpm itself
grep -rn "nanoid|@xmldom|js-yaml|minimatch|css-what|require('ws')" apps/mobile/src modules/*/src
# parent ranges: node_modules/@expo/{plist,xcpretty,fingerprint,cli,metro-config,ws-tunnel}/package.json,
# node_modules/@expo/metro-config/node_modules/postcss/package.json, node_modules/{react-native,@react-native/dev-middleware,metro,react-devtools-core,svgo,css-select}/package.json
# lockfile copies: pnpm-lock.yaml packages nanoid@{3.3.16,3.3.20}, @xmldom/xmldom@{0.8.13,0.9.12}, ws@{7.5.13,8.21.1}
```

## Addendum — re-audit 2026-12-11 (finalization)

Fresh `pnpm audit` on `main` after #144 merged: **5 vulnerabilities
found — Severity: 5 moderate** (0 high/critical). This matches the §10
prediction exactly: the 14 class-(a) entries (nanoid, @xmldom/xmldom,
js-yaml, ws×2 lines) were remediated by the range-legal lockfile updates
in #144 and are verified resolved in `main`'s lockfile
(nanoid@3.3.20, @xmldom/xmldom@0.8.15, js-yaml@4.3.3, ws@7.5.15 +
ws@8.23.2). The 5 remaining entries are unchanged and still blocked
upstream, with no parameter change since the triage above:

| Package            | Entries    | Class | Blocker (verified 2026-12-11)                                                                                                      |
| ------------------ | ---------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `minimatch@10.2.6` | 2 moderate | (b)   | `@expo/fingerprint@0.22.0` requires `^10.2.6`; fixes need `>=11.0.8`. Awaits Expo-aligned fingerprint/SDK update; do not override. |
| `css-what@7.0.0`   | 3 moderate | (c)   | Docs-only (Astro→svgo→css-select, both `^7.0.0`); fix `>=8.1.0` rides an Astro/svgo stack bump. Never shipped.                     |

Exposure conclusion unchanged: **0 production-exposed in the shipped
app**; residual surface is developer/CI tooling only. Supporting checks,
also 2026-12-11: Expo Doctor 20/20, `expo install --check` up to date,
`pnpm outdated` shows only `pnpm` itself (12.28.0 → 12.29.0 available;
repo pins 12.28.0). Dependabot PRs #141/#143 auto-closed after #144;
#142 closed as superseded (target version already in `main`). No
lockfile change was needed for finalization, so license inventories and
the SPDX SBOM were not regenerated (their checks pass unchanged).
