# Phase 4 validation scaffold

Branch: `feat/phase4-motion-accessibility`. Workstream 3 (final visual refinement
and parity) + validation scaffolding.

Status values used below: `Pending` (not yet measured), `Pass` (verified by an
automated/computed check recorded here), `Fail`, `N-A manual` (only decidable on
a physical device). Phase 4 device cells are intentionally `TBD` — this
workstream ran no emulator/Gradle build and invented no measurements.

> Line numbers in §5–§6 were taken from the working tree at scaffold time.
> Parallel workstreams are editing `MiniAppRenderer.tsx`, `SettingControl.tsx`,
> `ProductHeader.tsx`, `runner-navigation.ts`, and
> `responsive-loading-title.ts` on this branch, so those lines may shift at
> integration; symbol names are given alongside lines for that reason.

---

## 1. Acceptance checklist per workstream

### Workstream 1 — Motion / haptics / reduce-motion

| #   | Item                                                                                                                                   | Status     |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1.1 | Motion tokens/`motion.ts` consumed by animated surfaces; no animation bypasses a central duration/easing token                         | Pending    |
| 1.2 | `prefers-reduced-motion` / in-app reduce-motion setting disables non-essential animation (fade/slide/scale) and haptics where required | N-A manual |
| 1.3 | No animation causes layout shift (CLS) or jank (§2 protocol)                                                                           | Pending    |
| 1.4 | Haptics fire only on committed actions, never on press-down speculation                                                                | N-A manual |

### Workstream 2 — Accessibility / navigation

| #   | Item                                                                                                                     | Status                                                                   |
| --- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| 2.1 | Runner Back/Previous: visible label and accessibility label agree; voice control can invoke by the visible word (see §7) | Pending                                                                  |
| 2.2 | Hardware Back mirrors the on-screen Back/Previous behaviour at every stack depth (§7)                                    | N-A manual                                                               |
| 2.3 | All touch targets ≥ 48dp or documented exception; hit-slop accounted                                                     | Pending                                                                  |
| 2.4 | TalkBack traversal order on Library, Runner, Editor, Settings in both color schemes                                      | N-A manual                                                               |
| 2.5 | Text contrast ≥ 4.5:1 (small text) / ≥ 3:1 (large text & UI boundaries that carry meaning) in light **and** dark         | Pass* (computed pairs in §5; device screenshot spot-check still Pending) |
| 2.6 | Loading headers remain readable and wrap whole-word at maximum font/display scale (§7)                                   | N-A manual                                                               |

### Workstream 3 — Visual refinement / Light-Dark parity (this document)

| #   | Item                                                                                                                                   | Status                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| 3.1 | All existing theme token **names** preserved (`ThemeColors`, `palettes`, `colors`, `radii`, `spacing`, `typography`); additions only   | Pass (additive diff to `theme.ts`, §9)                       |
| 3.2 | No purple/blue gradients, no new dependencies, Phase 2 identity recognisable (brand `#173b78`/`#8bb8ff` unchanged)                     | Pass                                                         |
| 3.3 | Light `textSubtle` small-text contrast fixed (was 4.17:1 on `surfaceMuted`)                                                            | Pass (computed §5)                                           |
| 3.4 | Hard-coded colors bypassing theme: none in `src/ui` outside `theme.ts` and the legacy light-only `NOTIFICATION_STATUS_PALETTE` (§5 G5) | Pass                                                         |
| 3.5 | Parity gaps in non-owned files documented with file:line + recommended token fix (§5 G1–G12)                                           | Pass (documented; fixes owned by other workstreams)          |
| 3.6 | Bathroom Pay idle/active, confirmation dialogs, Notifications settings, restore flow, expanded licenses checked in both schemes (§5)   | Pass (static/token audit; rendered screenshot check Pending) |
| 3.7 | Dependency audit recorded verbatim (§4)                                                                                                | Pass (recorded 2026-12-10)                                   |
| 3.8 | Phase 3 baseline numbers sourced, Phase 4 cells left TBD (§3)                                                                          | Pass                                                         |

### Integration / release

| #   | Item                                                                                                                  | Status            |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------- |
| I.1 | `pnpm check` (format, lint, typecheck, tests, docs/generated checks) green on integrated head                         | Pass (§9)         |
| I.2 | Expo Doctor pass on an installed tree (§9)                                                                            | Pass — 20/20 (§9) |
| I.3 | Debug + release APKs build for `armeabi-v7a`, `arm64-v8a`, `x86`, `x86_64`; each APK contains only its advertised ABI | Pending           |
| I.4 | Release APK inspection (signature, checksum, SBOM/notices) per `docs/RELEASE_VERIFICATION.md`                         | Pending           |
| I.5 | Performance protocol (§2) executed; Phase 4 column of §3 filled from device measurements                              | Pending           |

---

## 2. Performance measurement protocol

Measure on a named physical device (record model, Android version, build
flavour/commit). Emulator numbers are not a substitute for §3 Phase 4 cells.

### 2.1 What is timed — three separate clocks, never conflated

1. **React commit latency** — existing instrumentation:
   `startInputPerformanceTrace()` in `apps/mobile/src/runtime/input-performance.ts`
   records `inputToRenderMs` (input → trace `commit()`, i.e. after render),
   plus `debounceMs`, `sqliteMs`, `quickJsMs`, `reactCommitMs` breakdowns.
   Summaries via `summarizeInputPerformance()` (p50/p95 by linear-interpolation
   percentile over the sample window, max 100 retained samples).
2. **rAF frame time** — in the same run, register a `requestAnimationFrame`
   callback immediately after the commit and record its timestamp as
   `commit → next rAF`. **A rAF timestamp is not pixel presentation:** rAF
   fires before the vsync/compositing step finishes drawing to the display
   surface; the painted frame reaches the screen one or more vsyncs later.
   Report rAF numbers labelled as such, never as "time to screen".
3. **Actual pixel presentation** — ground truth from the platform: Perfetto /
   Android Studio GPU frame timeline (or `dumpsys gfxinfo framestats`
   jank/frame-time dump) for the same interaction, or a high-capture-rate
   screen recording diffed frame-by-frame. Report the first frame in which
   the new value is actually visible.

### 2.2 Procedure

- 30 trials per scenario (matches the Phase 3 benchmark in §3); discard the
  first 3 as warm-up and report n=27, or state explicitly if all 30 are kept.
- Scenarios: (a) Tip Splitter number input edit → result metric updates;
  (b) Bathroom Pay Start/End trip → timer/metric update; (c) Library search
  typing → filtered list; (d) cold start → Library first frame (for §3).
- Same device, same charge/thermal state class, app data seeded identically,
  automation harness overhead measured and reported separately (Phase 3
  recorded ≈696 ms/action of agent-harness overhead — do not fold it into
  product latency).
- Report per scenario: n, p50, p95, max for clocks (1) and (2); p50/p95 for
  clock (3) where captured; plus the component breakdown from (1).

### 2.3 Reporting template (fill per scenario)

| Scenario | n   | Commit p50/p95 (ms) | rAF-after-commit p50/p95 (ms) | Pixel-present p50/p95 (ms) | Harness overhead (ms) |
| -------- | --- | ------------------- | ----------------------------- | -------------------------- | --------------------- |
| TBD      | 30  | TBD                 | TBD                           | TBD                        | TBD                   |

---

## 3. APK size / startup / memory — Phase 3 baseline vs Phase 4 (TBD)

Phase 3 baseline sources actually found in-repo (`docs/`, PRs #130/#131/#132/#140
via `gh pr view`). **No Phase 3 APK byte size, cold-start time, or memory
figure exists in repo docs or those PR bodies** — those cells therefore say
"Not recorded" rather than reusing an invented number. The one Phase 3
performance series is the on-device input benchmark quoted in PR #140.

| Metric                                                             | Phase 3 baseline (sourced)                                                                                                                                                                                                                                                                                          | Phase 4               |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Input → React commit, 30 trials (pre-dependency-refresh benchmark) | p50 **115.23 ms** / p95 **120.79 ms**; debounce 64.72/65.13 ms; SQLite 7.04/8.15 ms; QuickJS 23.26/24.41 ms; React commit 19.98/22.61 ms. Harness overhead ≈696 ms/action. Source: PR #140 body ("Existing on-device benchmark (before this dependency refresh)… has not been rerun after the dependency refresh"). | TBD (§2)              |
| APK size per ABI                                                   | **Not recorded** in `docs/` or PRs #130–#132/#140. PR #140 records only an inspected signed ARM64 APK from `1df3a482…`, SHA-256 `c7ffd5d936ad1bf1879fbeb1839f28efd7972e49a2345df48efd8a223d12a4f7` (no byte size); `gh release list` returns no releases.                                                           | TBD (measure per ABI) |
| Cold startup (process start → first Library frame)                 | **Not recorded** anywhere in repo/PRs searched.                                                                                                                                                                                                                                                                     | TBD (§2 clock 3)      |
| Memory (PSS after startup / after scenarios)                       | **Not recorded** anywhere in repo/PRs searched.                                                                                                                                                                                                                                                                     | TBD                   |
| Expo Doctor                                                        | 20/20 checks passed (PR #140 validation).                                                                                                                                                                                                                                                                           | TBD (§4)              |
| `pnpm check`                                                       | Passed, 405 tests (PR #140).                                                                                                                                                                                                                                                                                        | TBD                   |

Historical note (not a Phase 3 baseline — different protocol): PR #132
(Phase 2 identity) reported agent-mediated input→visible-result latency over
30 edits at p50 458 ms / p95 643 ms against a 150 ms target, explicitly
including harness overhead and with no separately observable pipeline costs.
Do not trend it against the §2 protocol.

---

## 4. Dependency audit (Workstream 3, 2026-12-10)

Commands run from repo root in this environment (`pnpm` itself is not on PATH;
`corepack pnpm` 12.28.0 was used; network was available — corepack and
`expo-doctor` downloaded successfully). No packages were installed into the
repo and nothing was closed or merged by this workstream.

### 4.1 `pnpm audit` — result verbatim (summary lines)

```
19 vulnerabilities found
Severity: 7 moderate | 12 high
EXIT:1
```

Distinct packages (severity, vulnerable → patched, advisory):

| Severity | Package                          | Vulnerable                            | Patched                 | Advisory                                                                                                                                                               |
| -------- | -------------------------------- | ------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| high     | `nanoid`                         | `<3.3.18`                             | `>=3.3.18`              | GHSA-2v37-7h3g-55p8                                                                                                                                                    |
| high     | `@xmldom/xmldom` (×7 advisories) | `>=0.7.0 <=0.8.14`                    | `>=0.8.15`              | GHSA-w2rr-34g9-rvrj, GHSA-4w3w-2rp5-g8jm, GHSA-c7q8-3ch8-vqpv, GHSA-27p8-2357-5qqv, GHSA-8344-3jmq-59r6, GHSA-x4fp-j954-r2f4, GHSA-965w-775f-mr7g, GHSA-93r5-fhx6-vmg9 |
| moderate | `@xmldom/xmldom` (×2)            | `>=0.7.0 <=0.8.14`                    | `>=0.8.15`              | GHSA-6gmq-8vp8-gcm6, GHSA-6h8r-xr42-gp59                                                                                                                               |
| high     | `js-yaml`                        | `>=4.0.0 <4.3.2`                      | `>=4.3.2`               | GHSA-2883-xcg3-v3hh                                                                                                                                                    |
| high     | `ws` (×2 ranges)                 | `>=8.0.0 <8.23.0`, `>=7.0.0 <7.5.14`  | respective patched      | GHSA-37g9-w4hg-h9qr                                                                                                                                                    |
| moderate | `minimatch` (×2)                 | `>=7.0.0 <11.0.1`, `>=7.4.0 <=11.0.7` | `>=11.0.1` / `>=11.0.8` | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4                                                                                                                               |
| moderate | `css-what` (×3)                  | `>=2.0.0 <8.1.0` / `>=3.0.0 <8.1.0`   | `>=8.1.0`               | GHSA-4x64-245j-54h4, GHSA-2xp8-p559-r942, GHSA-9j36-46c5-8qff                                                                                                          |

Path analysis (`pnpm audit --json` findings): `css-what` enters only via
`apps/docs` (Astro/Starlight → svgo) — docs tooling, not the APK. The other
six packages enter the mobile workspace transitively via `expo` /
`expo-dev-client` / `@expo/ui` / `@react-native-vector-icons/lucide`. Whether
a patched release exists inside Expo SDK 58's verified compatibility set must
be decided with `expo install --check` at integration (cf. Phase 3 policy in
`docs/DEPENDENCY_REFRESH_2026-12.md`); do not bump SDK-pinned versions on
audit output alone.

### 4.2 Expo Doctor — attempted, blocked honestly

From repo root (`corepack pnpm dlx expo-doctor`, downloaded expo-doctor 1.21.9):

```
Error: Cannot determine the project's Expo SDK version. This usually means the
`expo` package is not installed. Install it with `npx expo install expo` and try again.
EXIT:1
```

From `apps/mobile` (no `node_modules` in this worktree):

```
Error: npx expo config --json --full exited with non-zero code: 1
EXIT:1
```

Result: **not run to completion in this environment** (dependencies are not
installed here and this workstream must not run builds). PR #140 recorded
Expo Doctor 20/20 on an installed tree; re-run at integration (I.2).

### 4.3 Dependabot PRs

`gh pr list --state open --limit 50 --json number,title,headRefName,author`
returned verbatim:

```
[]
```

There are therefore **no open (superseded or otherwise) Dependabot PRs to
resolve**. For the record, recent closed Dependabot PRs #133–#139 and
#125–#129 were already superseded/closed by the Phase 3 dependency refresh
(`docs/DEPENDENCY_REFRESH_2026-12.md`, PR #140 body); this workstream closed
and merged nothing.

### 4.4 Unused-dependency check (`apps/mobile/package.json`)

| Dependency                                                                                   | Usage found                                                                                       | Verdict                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@expo/ui`                                                                                   | `SettingControl.tsx:1` (`@expo/ui/community/datetime-picker`)                                     | Used                                                                                                                                                                                                    |
| `@react-native-vector-icons/lucide`                                                          | `HostIcon.tsx`                                                                                    | Used                                                                                                                                                                                                    |
| `expo`, `expo-sqlite`, `expo-status-bar`, `expo-clipboard`, `react-native-safe-area-context` | Direct imports across `src/` + `App.tsx`                                                          | Used                                                                                                                                                                                                    |
| `expo-build-properties`, `expo-dev-client`, `expo-font`                                      | Plugins in `app.json`                                                                             | Used (config, not imports)                                                                                                                                                                              |
| `expo-system-ui`                                                                             | **No import, no `app.json` plugin, no other repo reference** outside lockfile/license inventories | **Candidate unused direct dependency** — confirm nothing in the Expo template/native build requires it, then remove with lockfile + license inventory regeneration (integration task; not removed here) |
| `@pocket-tools/*` workspace deps                                                             | Imported across `src/`                                                                            | Used                                                                                                                                                                                                    |

---

## 5. Light/Dark parity audit

Method: every color reference in `apps/mobile/src/ui` is a `ThemeColors` token
via `useThemeStyles`/`useTheme` (grep for hex literals finds only `theme.ts`
and §5 G5). Contrast ratios below were computed from the palettes (WCAG
relative luminance, same formula as `status-badge.ts:contrastRatio`).
Pairs asserted by the existing test `status-badge.test.ts:27-41`
(`text/background`, `textMuted/surface`, `onBrand/brand`, `onBrand/danger`)
pass in both schemes before and after the §9 changes.

Computed pairs (light / dark) after §9 changes — all ≥4.5:1 unless noted:
`textSubtle` on `surfaceMuted` 5.11/5.88 · `textMuted` on `surfaceMuted`
5.35/8.54 · `brand` on `surface` 10.86/7.84 · `brand` on `brandTint` 9.39/5.97
(keyboard-results strip) · `success`/`successBackground` 5.40/7.28 ·
`warning`/`warningBackground` 6.63/7.28 · `info`/`infoBackground` 5.57/7.05 ·
`danger`/`dangerBackground` 5.98/8.09 · `codeText`/`codeBackground` 15.64/16.47 ·
`text` on `surfaceMuted` (inputs) 13.07/12.54 · `accent` on `surface` 4.70/8.54
(non-text active border).

### Gaps (non-owned files: document-only, recommended fix given)

- **G1 — `SettingControl.tsx:822` (`applyActionText`)**: text on the brand
  "Apply" button uses `colors.surface` instead of `colors.onBrand`. Contrast
  is coincidentally acceptable today (dark: `surface` on `brand` = 7.84 vs
  `onBrand` on `brand` = 7.75; light: both `#ffffff`), but the token is
  semantically wrong and will break if either palette's brand/surface moves.
  Fix: `color: colors.onBrand`.
- **G2 — `MiniAppRenderer.tsx` metric/timer sizes are hard-coded**:
  `timer.fontSize: 38` (:714), `metricValue.fontSize: 26` (:736),
  `metricValueProminent.fontSize: 34` (:740), plus headings 28/20/17 and
  `pageTitle: 30` (:~590s). All colors are theme tokens, so parity holds; the
  sizes now exist as `typography.timer/metric/metricProminent` (§9) for the
  renderer owner to adopt with zero visual change.
- **G3 — Confirmation dialogs**: `ConfirmationDialog.tsx` is fully token-based
  (`overlay` backdrop :91, `surface` dialog :97, `brand`+`onBrand` primary
  :139/:156, `danger`+`onBrand` destructive :143/:159) — **passes both
  schemes** (destructive pair 6.57 light / 9.22 dark). Note the separate
  native `Alert.alert` confirmations (`MiniAppRenderer.tsx:223`,
  `HostBackupEditor.tsx:89`, `MiniAppBackupEditor.tsx:106`,
  `ToolNotificationSettings.tsx:45`, `App.tsx` ×8) follow the **system**
  dialog theme, not host tokens; acceptable platform behaviour, but they
  will not match the brand accent — decide at integration whether any of
  these should move to `ConfirmationDialog`.
- **G4 — `ActivityIndicator` has no `color` prop** at
  `DatabaseBootstrap.tsx:45`, `LifecycleDiagnostics.tsx:132,194`,
  `ToolNotificationSettings.tsx:88`, `NotificationSettings.tsx:79`,
  `MiniAppRuntimePanel.tsx:97`, `App.tsx:317`. The spinner falls back to the
  platform default in both schemes (visible on dark, off-brand in light).
  Fix (each owner): `color={colors.brand}` from the local themed styles.
  `NotificationSettings.tsx` is otherwise fully token-based (**pass**).
- **G5 — Legacy light-only palette**: `status-badge.ts:3-8`
  `NOTIFICATION_STATUS_PALETTE` hard-codes light hex values. Production code
  does **not** use it — `StatusBadge.tsx` uses
  `statusBadgePalette(colors)` (both schemes, test-asserted ≥4.5:1,
  `status-badge.test.ts:16-25`); only the test consumes the legacy export
  (`status-badge.test.ts:8`). Risk is future misuse. Fix (owner):
  delete the export and its test block, or rename to `*_LIGHT_FIXTURE`.
- **G6 — Bathroom Pay** (`examples/bathroom-pay.miniapp.js`, SDK 1.2; fixture
  `sdk11-bathroom-pay.miniapp.js`, SDK 1.1): no colors in the mini-app at
  all — rendering is entirely host-token based, so idle vs active parity is
  a renderer property. Idle: prominent metric (`text` on card `surface`),
  primary button `brand`/`onBrand`. Active trip: secondary button
  (`surface`/`border`/`text`, `MiniAppRenderer.tsx` secondary styles) +
  `activeAction` 2px `accent` border (:781). The SDK 1.1 fixture omits
  `emphasis`/`tone`/`active` by design (added in Phase 3 for the 1.2 example)
  and renders normal metric + default primary — still token-based in both
  schemes. **Pass**, subject to rendered screenshot check (§8). The one
  former light-mode failure touching this screen — `metricLabel`
  (`textSubtle`, was 4.17:1 on `surfaceMuted`) — is fixed by §9.
- **G7 — "Successful restore" notices do not exist**: on success,
  `MiniAppBackupEditor`/`HostBackupEditor` call `onRestored`, and `App.tsx`
  silently routes (`handleSaved` :283-290 → runner; `handleHostRestored`
  :292-296 → library). There is no success banner to parity-check.
  `FeedbackNotice` itself (the component such a banner would use) is
  token-parity-clean (`success`/`successBackground` 5.40 light / 7.28 dark)
  and is only used for runtime feedback in `MiniAppRuntimePanel.tsx:125`.
  Decide at integration whether a restore confirmation banner is wanted.
- **G8 — Expanded license entries** (`OpenSourceLicenses.tsx`): expanded card
  (`licenseCard` `surface` :238-244, `licenseText` `text` monospace :245-250)
  is token-based in both schemes — **pass**. Cosmetic only: `fontSize: 12` /
  `lineHeight: 18` hard-coded instead of `typography.caption`, chevron 24px
  unTokenized.
- **G9 — `surfaceRaised` is dead and flat in light**: zero consumers outside
  `theme.ts`, and light `surfaceRaised === surface === #ffffff`, so the saved
  hierarchy tier does nothing in light (dark tiering
  `background < surface < surfaceMuted < surfaceRaised` is monotonic and
  sensible). Token name preserved per §9 constraint; renderer/screens owners
  should either adopt it for raised cards/menus or remove it in a later
  cleanup. Light hierarchy currently comes from `background` vs `surface`
  plus the (strengthened) `border`.
- **G10 — Border contrast < 3:1 in both schemes** even after §9
  (light `border`/`surface` = 1.53, dark = 1.98). Borders here are decorative
  dividers/grouping, with filled controls (`surfaceMuted` inputs) carrying
  their own boundaries; chasing 3:1 would visibly coarsen the Phase 2
  identity. Recorded as a known, accepted gap — re-check at device review
  (§8) rather than by token change.
- **G11 — Static light export**: `theme.ts:99` `export const colors =
  palettes.light` is retained for native-independent modules. No screen
  consumes it today (all screens use `useTheme()`), verified by grep (§8
  integration check: keep it that way).
- **G12 — `typography.display` (30) has zero consumers**; host screens
  hard-code 28 (`ProductHeader`), 20 (`ConfirmationDialog`, runner toolbar),
  15 (loading text ×3), etc. Screen owners may adopt tokens opportunistically;
  no parity impact.

---

## 6. Inconsistent styling / whitespace inventory (concrete)

1. `paddingBottom: 48` hard-coded in 10 screens (`MiniAppLibrary.tsx:176`,
   `NotificationSettings.tsx:221`, `OpenSourceLicenses.tsx:150`,
   `InstalledMiniAppRunner.tsx:99`, `HostSettings.tsx:144`,
   `MiniAppManagement.tsx:122`, `MiniAppBackupEditor.tsx:224`,
   `HostBackupEditor.tsx:206`, `ToolNotificationSettings.tsx:156`,
   `LifecycleDiagnostics.tsx:274`) — now available as `spacing.screenBottom`.
2. `fontSize` literals dominate: 146 across `src/ui/*.tsx` + `App.tsx`
   (counted at scaffold time; concurrent edits may shift it), vs 37
   `typography.*` uses.
   New `badge/input/metric/metricProminent/timer` tokens (§9) cover the
   common literals (13/17/26/34/38).
3. Radius literals duplicate tokens: `borderRadius: 999` (`MiniAppRenderer`
   badge/progress), `18` (renderer card = `radii.card`), `14` (renderer
   primary/secondary buttons, `HostIcon` chip, `ProductHeader` settings
   button) vs `radii.button` = 12 elsewhere — buttons therefore differ by
   2dp between host screens (12) and mini-app renderer (14). Decide one
   value at integration and express via `radii.button`.
4. Gap literals duplicate `spacing.*`: e.g. `gap: 8` (= `spacing.compact`/
   new `spacing.field`) in `SettingControl.tsx:613` (field stack),
   `ErrorNotice` (fixed in §9), `ListItemControl.tsx:173,199,212`;
   `gap: 12` (= `spacing.control`) in `InstalledMiniAppRunner.tsx:105`,
   `ConfirmationDialog` actions use `gap: 10` (no token) at :121.
5. Screen padding is `spacing.screen` (18) almost everywhere, but cards pad
   16/18/20 ad hoc (`ErrorNotice` 16 kept, `ConfirmationDialog` content 20,
   `DatabaseBootstrap` 24/20, editors 13/14) — visually minor, worth one
   pass with `spacing.control/screen/section` at integration.
6. `lineHeight` literals (18/19/20/22/24) have no token family; values are
   consistent per component but not derivable from `typography` sizes.
7. No global margin reset / gradient anywhere (RN) — verified by grep; the
   only `rgba()` literals outside `theme.ts` are the transparent text/caret
   resets in `MiniAppEditor.tsx:532` and `SettingControl` transparent fills.

---

## 7. Previous → Back navigation & loading-header behaviour (read-only)

Verified by reading current code (parallel-workstream edits included):

- **Labels**: `runner-navigation.ts` `runnerBackButtonLabels(canGoBack)` →
  in-stack: visible `Previous`, accessibility `Previous: back to previous
  tool screen` (contains the visible word, for voice control); at root:
  visible `Back`, accessibility `Back to tools`.
- **Press behaviour**: `InstalledMiniAppRunner.tsx:58-68` — `canGoBack` →
  `backInTool.current()` (previous tool screen); otherwise flushes pending
  setting updates then `leaveTool(onBack)` (library). Hardware Back mirrors
  this in `MiniAppRuntimePanel.tsx:74-90` (`BackHandler`: in-stack `goBack()`
  returns true; root flushes then `onBack()`).
- **Runner title**: `runner-title.ts` `shouldShowRunnerTitle` hides the
  toolbar app-name when the page title equals it
  (`InstalledMiniAppRunner.tsx:69-71`); while loading, `pageTitle` is still
  `null`, so the app name correctly shows instead of a blank header.
- **Loading headers**: app-start loading text (`App.tsx:505-509`) and
  `DatabaseBootstrap.tsx:77-82` title both spread
  `responsiveLoadingTitleStyle` (stretch + shrink + center; current tree adds
  `minWidth: 0` and a `layoutTitleLines` planner in
  `responsive-loading-title.ts`). `ProductHeader.tsx` (concurrent edit) sets
  `accessibilityRole="header"` on the title and drops the 160dp `minWidth`
  floor so "Pocket Tools" wraps whole-word at max font scale; settings
  button is now `minHeight/minWidth: 48` instead of fixed 48×48.
- **Not verified here**: actual wrap behaviour and Back transitions at
  maximum Android font/display scale — emulator-unreliable, see §8.
  Status: Pending (device), code inspection Pass.

---

## 8. Physical-device checklist (emulator-unreliable items)

- [ ] §2 protocol: 30-trial runs on a named device; commit / rAF / pixel-present
      reported separately; Phase 4 column of §3 filled.
- [ ] Cold start → first Library frame captured with pixel-presentation clock;
      PSS memory after cold start and after §2 scenarios.
- [ ] Light + Dark rendered screenshots: Bathroom Pay idle **and** active
      trip, Tip Splitter prominent metric, confirmation dialog (primary +
      destructive), Notifications settings (all badge tones), licenses with
      an expanded entry, restore flow, library with timer indicators.
- [ ] System appearance toggle (Light/Dark/System) while app is in foreground
      and after relaunch; appearance preference persists.
- [ ] Maximum font scale + largest display size: ProductHeader, runner
      toolbar (Back/Previous + title + Manage), loading titles wrap
      whole-word without clipping or mid-word breaks; no horizontal scroll.
- [ ] Keyboard: cursor preservation in single/multi-line inputs, compact
      (keyboard-visible) fields, keyboard-results strip legible in both
      schemes; steppers remain reachable.
- [ ] TalkBack full traversal (Library → Runner → Editor → Settings →
      Notifications) in both schemes; Previous/Back invocable by voice
      control using the visible label; hardware Back at root and in-stack.
- [ ] Reduce-motion on/off: fades/slides/haptics behaviour matches setting.
- [ ] Notifications permission/exact-alarm flows against real Android
      settings screens; reminder delivery after app close.
- [ ] Backup restore (single + host) end-to-end on device, incl. the
      no-notice routing behaviour (G7) being the intended UX.
- [ ] APKs installed per ABI from the exact release assets; startup +
      §2 scenarios re-run on the signed build (not a dev build).

---

## 9. Workstream 3 changes made in this phase

`apps/mobile/src/ui/theme.ts` (token names all preserved; additions only):

- Light `textSubtle` `#65758b → #55657d` — small text now ≥4.5:1 on
  `surfaceMuted` (5.11) and `background` (5.47); was 4.17/4.34. Dark unchanged.
- Light `surfaceMuted` `#edf2f8 → #e8eff6` — one step deeper recessed tier
  (inputs/summary chips); all text pairs on it remain ≥5.1:1.
- Light `border` `#d4deeb → #c4d2e6`; dark `border` `#35465d → #3d526c` —
  modestly stronger card/input separation in both schemes (still decorative,
  see G10).
- `spacing`: added `fieldLabel: 4`, `field: 8` (stacked-input gaps),
  `screenBottom: 48` (the 10× hard-coded scroll padding in §6.1).
- `typography`: added `badge: 13`, `input: 17`, `metric: 26`,
  `metricProminent: 34`, `timer: 38` — exactly the sizes already hard-coded
  in `StatusBadge`/`SettingControl`/`MiniAppRenderer`, so adoption by those
  owners is zero-visual-change.
- Brand palette (`brand`, `brandPressed`, `brandTint`, `accent`, `onBrand`)
  unchanged — Phase 2 identity preserved; no gradients, no new dependencies.

Token-usage cleanups in owned components (no visual change):
`StatusBadge.tsx` (`radii.pill`, `typography.badge`), `FeedbackNotice.tsx`
(`typography.label/badge`), `ErrorNotice.tsx` (`spacing.compact`,
`typography.body/label/badge/caption`).

Nothing else was edited by this workstream: no commits, branches, PRs,
emulator/Gradle runs, or dependency changes.

## 9. Integration results (2026-12-11, integrated head)

Executed on the final integrated tree by the integrator (not a device run):

| Check                                                                          | Result                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check` (sync/schema/docs/legal/licenses/SBOM/format/lint/typecheck/test) | **Pass** — 434 tests, 0 fail                                                                                                                                                                                                                                                                                                   |
| Expo Doctor (`apps/mobile`, installed tree)                                    | **Pass — 20/20**                                                                                                                                                                                                                                                                                                               |
| `pnpm audit`                                                                   | 19 vulnerabilities (7 moderate / 12 high); Expo/Astro transitive + docs-only chains; bumps gated on Expo SDK 58 compatibility — not force-upgraded                                                                                                                                                                             |
| Dependabot open PRs                                                            | **None** (`gh pr list --state open` → `[]`); superseded PRs were already resolved in Phase 3                                                                                                                                                                                                                                   |
| Unused dependency `expo-system-ui`                                             | **Removed** (no import or config plugin anywhere); lockfile, legal notices,pnpm license inventory, and SPDX SBOM regenerated; `licenses:check`/`sbom:check`/`legal:notices:check` pass                                                                                                                                         |
| Touch-target audit                                                             | Original 25-entry ratchet **cleared**: `minWidth`/`minHeight: 48` declared on all flagged base styles; `KNOWN_VIOLATIONS` is now empty and any new violation fails `touch-target-audit.test.ts`                                                                                                                                |
| Haptic wiring (integration)                                                    | Steppers + select/multi-select `selection` in `SettingControl.tsx`; `timerStart`/`timerCancel` in `useMiniApp.ts` fired **after** the serialized SQLite transaction commits (never inside it). `timerComplete` has no host completion detector (the mini-app decides via its stop action) — left unwired by design             |
| Performance wiring (integration)                                               | `useMiniApp` layout-effect commit now calls `trace.scheduleFrame()`; the committed sample carries a live reference so the later rAF callback fills `frameSchedulingDelayMs` (metric b) without disturbing the commit timestamp (metric a). Pixel presentation remains unobserved and unclaimed (`presentationObserved: false`) |
| Parity fixes adopted at integration                                            | G1 `applyActionText` → `colors.onBrand`; G2 metric/timer sizes → `typography` tokens; G4 brand-colored `ActivityIndicator` at all 7 sites                                                                                                                                                                                      |
| Android release builds                                                         | Verified by CI `android-smoke` on the PR for both `arm64-v8a` and `x86_64` (no Android SDK/emulator in the integration environment). CI now also uploads each ABI's inspected intermediate APK as a workflow artifact (SHA-pinned `actions/upload-artifact`)                                                                   |
| Authored Android instrumentation tests                                         | Not executed (no emulator/SDK in this environment); unchanged Phase 3 Java — compilation/execution requires `connectedAndroidTest` on a device or emulator (see §8)                                                                                                                                                            |

### Still pending (requires a physical device or emulator — see §8 )

- On-device ≥30-trial p50/p95 for clocks (a) and (b); target p50 ≤130 ms / p95 ≤220 ms remains **unverified on device** for Phase 4.
- APK size per ABI, cold startup, and memory vs Phase 3 (Phase 3 baselines for these were not recorded — §3).
- Native-resolution Light/Dark screenshots and a genuine real-time video walkthrough.
- Signed evaluation APKs: production signing runs only from `main` with a release tag via the protected `release-draft` workflow (secrets-gated); test-key-signed evaluation builds require the Android SDK toolchain. PR CI artifacts are therefore the unsigned inspected intermediates.
- Manual TalkBack traversal, maximum font/display scaling checks, soft-keyboard cursor/result-visibility checks on hardware.

## 10. Final validation pass (PR #144, pre-device)

- **Baseline correction:** the Phase 3 input-latency baseline used for Phase 4
  comparison is the final rerun **p50 130 ms / p95 237 ms** (per coordinator),
  superseding the pre-refresh 115.23/120.79 ms figures cited in §3 from the
  PR #140 body. §3's Phase 3 column is retained as history; §8/§2 comparisons
  must use 130/237.
- **Dependency triage:** see `docs/PHASE4_VULN_TRIAGE.md`. Headline: **0/19
  production-exposed** in the shipped app. Range-legal lockfile updates
  (`nanoid`, `@xmldom/xmldom`, `js-yaml`, `ws`) were applied at integration;
  `pnpm audit` now reports **5 moderate** remaining (`minimatch` via
  `@expo/fingerprint` pin — Expo-aligned update required; `css-what` docs-only
  via Astro/svgo). Legal/license/SBOM inventories regenerated; `pnpm check`
  green (441 tests).
- **Keyboard result visibility:** the live results strip is now docked in the
  `ScreenScrollView` footer directly above the soft keyboard (single polite
  live region, signature-guarded updates), suppressed inline in the runner;
  closed-keyboard layout and editor preview are unchanged
  (`keyboard-results-visibility.ts`). On-device confirmation pending (§8).
- **Device harness:** `scripts/phase4-device-validation.sh` +
  `docs/PHASE4_DEVICE_CHECKLIST.md` (startup trials, memory, instrumentation,
  native-resolution screenshots, genuine `screenrecord`, perf-logcat clocks).
- **Signed evaluation APKs:** produced with the repo's disposable test-key flow
  (`release:android:test-key` + `release:android:sign`) over the CI-inspected
  intermediates. This does **not** modify production signing: the production
  keystore, alias, and `release-draft` workflow from `main`+tag are untouched,
  and test-key APKs must not be published as releases.
- **Device results (latency/startup/memory/rendering, TalkBack, scaling,
  touch-target dimensions, Light/Dark screenshots, video):** filled in §11
  from the emulator/device run when executed; anything the emulator cannot
  verify stays checked against `docs/PHASE4_DEVICE_CHECKLIST.md` on hardware.
