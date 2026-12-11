# Phase 4 finalization — hillclimb results and remaining limitations

Branch: `feat/phase4-finalization` (PR #145, based on `main` after PR #144
merged as squash `e46cb48`). This document records the targeted
finalization pass requested after independent review. It does not start a
Phase 5 and adds no features.

## Score context (as reported by the reviewer)

Neon completed Phase 4 with a final score of **83.90/100, fourth place,
improving 25.10 points from baseline**. Those figures are the reviewer's;
they are recorded here as reported, not independently recomputed. PR #144
was confirmed green on current-head CI (`ab1db7c`: fast gate, CodeQL, and
Android smoke for both ABIs), its description was updated with the §11
validation record, and it was merged (squash `e46cb48`). Independent
verification confirmed `d5458a9..ab1db7c` changed only validation
documentation and the device-validation harness.

## Corrective changes (this PR)

1. **Cold-start light-palette flash eliminated (JS-rendered surfaces).**
   `ThemeProvider` now renders nothing until the persisted appearance
   settles (`ready`), reusing the existing ready flag and the
   module-singleton DB promise — no new dependency or storage. Verified on
   the signed release build with persisted Dark on a light system:
   native splash → **dark** “Preparing Pocket Tools” card → dark
   “Opening Pocket Tools…” → dark Library. No light themed frame occurs.
   Residual: the native splash/window background still follows the system
   DayNight scheme (static native assets cannot read the persisted JS
   preference); closing that needs a separate native splash task.
2. **Docked keyboard results only when inline results are obscured.**
   The dock now appears only when a majority of the live-metric range
   (first metric value top → last metric value bottom, measured with
   `measureLayout` against the page root) is outside the visible
   viewport. Unknown measurements keep the previous dock-always fallback.
   Two implementation findings from device verification, both fixed:
   probing the whole results _section_ (which also contains the Breakdown
   summary) could never fit with the keyboard up, hence the metric-range
   probe; and the docked footer shrinks the measured ScrollView viewport,
   so the runner compensates by adding the measured dock height back
   while docked. Verified on device in both states (normal font, results
   readable inline → no strip; max font, majority obscured → strip
   docked with live values).
3. **Balanced summary grids.** Count-aware basis (`summary-layout.ts`):
   4 items render 2×2 (was 3+1), 1/2/3 stay single-row, 5+ wrap at three
   columns. Verified in Light and Dark (Tip Splitter Breakdown 2×2;
   Bathroom Pay “Today” 3-in-a-row unchanged).
4. **Redundant bundled back controls removed.** Bathroom Pay’s in-page
   “Back to timer” buttons (history/settings) are deleted from
   `examples/` and the generated catalog regenerated. Host
   Previous/Back and hardware Back are unchanged, as are generic
   navigation contracts. Seeding is once-ever (`INSERT OR IGNORE`), so
   existing installs — including customized scripts — are byte-untouched;
   only fresh databases get the trimmed script. The SDK 1.1 acceptance
   fixture (a compatibility snapshot, not a bundle copy) is frozen.
5. **CI inspection artifacts + provenance workflow.** Android-smoke now
   uploads `<apk>.inspection.json` siblings next to the intermediate APKs
   (two-pattern upload path, mirroring `release-draft.yml`). Verified
   end-to-end in three cycles: from CI artifacts, checked out at the
   exact commit named in `inspection.sourceCommit`, the provenance
   wrapper signs with a disposable test key and writes provenance-bound
   signed inspections (`release:android:sign` + `release:android:inspect`).
   Operational note: PR CI builds at GitHub’s ephemeral merge commit, so
   `sourceCommit` is that merge SHA, not the branch head SHA; signing
   must be done from a clean checkout of the merge commit (its tree is
   identical to the head tree). Test-key APKs are evaluation artifacts
   only and must not be published as releases; production signing is
   untouched.

## Dependencies and security (re-audit, 2026-12-11)

- `pnpm audit`: **5 moderate, 0 high** (down from the original 19
  entries / 6 packages triaged in `docs/PHASE4_VULN_TRIAGE.md`). The
  class-(a) range-legal updates (nanoid, @xmldom/xmldom, js-yaml, ws)
  landed in #144’s lockfile and are verified present in `main`. Remaining:
  `minimatch` ×2 (class b — fix `>=11.0.8` is outside
  `@expo/fingerprint@0.22.0`’s `^10.2.6`; needs an Expo-aligned SDK /
  fingerprint release, no override forced) and `css-what` ×3 (class c —
  docs-only via Astro/svgo, both parents pin `^7.0.0`; rides an
  Astro-stack update). **0 of the original 19 are reachable from the
  shipped APK** (unchanged exposure analysis); residual surface remains
  developer/CI-machine tooling only. See the addendum in
  `PHASE4_VULN_TRIAGE.md`.
- Expo Doctor: **20/20** (`pnpm dlx expo-doctor` from `apps/mobile`).
  `expo install --check`: up to date. `pnpm outdated`: only `pnpm` itself
  (12.28.0 → 12.29.0 available; repo pins 12.28.0 — not applied).
- Dependabot: #141 and #143 auto-closed after #144; #142 closed as
  superseded (its target `@xmldom/xmldom@0.8.15` already resolves in
  `main`’s lockfile). Zero open Dependabot PRs at time of writing.
- No lockfile changes in this PR, so license inventories and the SPDX
  SBOM need no regeneration; `licenses:check`, `sbom:check`, and
  `legal:notices:check` pass inside `pnpm check`.

## Final validation (emulator, API 36 AVD — same device class as §11)

All repository checks pass (`pnpm check`: 450 tests on final `main`).
Test-count reconciliation: 441 tests at the #144 head; finalization added
9 net new tests (+4 summary-layout, +5 docked-visibility; the
bundled back-button absence is an assertion inside an existing test) = 450. An intermediate count of 451 existed briefly within this PR when a
now-removed probe-index helper still had its own test; removing that
helper (superseded by the metric-range probe) returned the count to 450.
Both 450 and 451 were correct at their respective commits.

| Item                                                                                             | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authored instrumentation (`PocketToolsAcceptanceTest`, fresh prebuild)                           | **2/2 PASSED**                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Host Diagnostics (signed release)                                                                | Immediate suite **PASSED ×4**; force-stop recovery **PASSED** (no PID while stopped; 9.3 s reconstructed)                                                                                                                                                                                                                                                                                                                                                      |
| Cold startup (signed release, `am start -W` TotalTime — process→display, not pixel presentation) | n=10 **p50 479.50 ms / p95 562.90 ms / max 571 ms** on the finalization-head build (prior cycle same class: 500.50/533.65 — emulator run variance, do not trend)                                                                                                                                                                                                                                                                                               |
| Memory (signed release)                                                                          | **TOTAL PSS 85,015 KB**                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Input latency clock (a), debug+Metro, same §2 method                                             | kept n=30: **p50 130.45 ms / p95 146.51 ms / max 150.46 ms** (breakdown p50: debounce 65.92, SQLite 20.18, QuickJS 29.45, React commit 11.28). Against target p50 ≤130 / p95 ≤220: p50 sits 0.45 ms over on this emulator run, p95 inside. Still emulator class — physical verdict (checklist §5) remains required; clock (b) remains sparse/null at commit-time logs (0 non-null), clock (c) pixel presentation never claimed                                 |
| Input latency, release build (end-to-end, harness-mediated)                                      | Release emits no `[PocketToolsInputPerf]` lines (`__DEV__`-gated), so release was measured as agent fill→UI-quiet settle time, n=30: **p50 556 ms / p95 629 ms** — dominated by harness polling granularity (compare debug pilot settle ≈ 554–628 ms by the same method; no material JS-path change). Not comparable to clock (a) and not reported as one                                                                                                      |
| APK sizes (signed, test-key, provenance-verified at `23346b4`)                                   | arm64-v8a **27,960,408 B**, SHA-256 `e5458dc4…dbad`; x86_64 **28,603,420 B**, SHA-256 `49935cb2…eef4`. Unsigned intermediates: arm64 27,900,045 B (`19ec8328…`), x86_64 (`08f9aa47…` per its inspection)                                                                                                                                                                                                                                                       |
| Corrective changes in both appearance modes                                                      | Theme flash (Dark persisted/light system, § above); docked visibility both states (Light, debug bundle; logic identical in release); summary 2×2 (Light + Dark, signed); Bathroom sub-screens without redundant back buttons (Light, host Previous intact); native-resolution screenshots captured per mode (1440×3120)                                                                                                                                        |
| Walkthrough                                                                                      | Genuine live-driven `screenrecord` (final take): 40.34 s container, 209 frames (≈5.2 fps VFR average), 720×1280 (encoder refused native 1440×3120, err −22; Android `screenrecord` encodes only on display change). Segments verified by extracted frames: trip Start/tick/End, History (no back button), Tip typing with live metrics, summary 2×2, Appearance toggle to Light, Diagnostics. A sparser first take (160 frames) is retained locally superseded |

Signed evaluation APKs for this PR were re-produced through the
provenance wrapper at the final head (post-docs commit) and are attached
to the T3 thread with the walkthrough and screenshots. Production signing
was not modified at any point.

## Remaining limitations

Emulator results above do not close the physical-device items in
`docs/PHASE4_DEVICE_CHECKLIST.md`. In particular: the latency target
verdict, pixel-presentation clock, rAF-after-commit numbers from logs,
Restore-via-file-picker (clipboard round-trip verified), single-tool
restore destination, native splash theming, and smooth constant-frame-rate
video all remain open exactly as listed in `PHASE4_VALIDATION.md` §11.5.

## Concise physical-device checklist (finalization)

Run on one named device; record model / Android version / commit / APK
SHA-256 first. Suggested order (~25 min):

1. **Install + cold start:** install the signed APK; 10× force-stop cold
   starts (TotalTime p50/p95, labelled process→display), `dumpsys
   meminfo` TOTAL PSS. With Appearance=Dark persisted on a light system,
   cold-start and confirm no light themed card flashes (native splash
   may still be light — note it if seen).
2. **TalkBack:** traverse Library → Tip Splitter runner → Bathroom
   History → Settings → Notifications in both schemes; check roles,
   states, and labels match what is seen. In Tip Splitter with keyboard
   up, confirm the docked strip announces each settled result **once**
   when (and only when) results are off-screen, and stays silent while
   results are visible inline. Invoke **Previous**/**Back** by voice
   using the visible word; mirror with hardware Back at root and in-stack.
3. **Haptics:** feel steppers, select changes, pin, Bathroom Start/End,
   and a destructive confirmation on the device motor (patterns are
   committed-action ticks only; timer completion has no extra buzz by
   design).
4. **Reduce Motion:** toggle Android “Remove animations” ON mid-run
   (no relaunch): transitions should resolve to final state; toggle OFF
   and confirm animation returns immediately.
5. **Keyboard:** decimal cursor placement mid-value (insert between
   digits — caret must stay); scroll a field mid-page with keyboard up
   and confirm the docked strip (when results are off-screen) updates
   live above the keys and steppers stay reachable; confirm no strip
   duplication while results are visible inline; check compact fields
   legible in Light and Dark.
6. **Max font/display:** largest font + largest display size — headers
   and loading titles wrap whole-word, 3-digit steppers complete, runner
   toolbar usable, no horizontal scroll or clipped targets (≥48dp).
7. **Latency (if measuring):** §2 protocol on this device with a
   debug build for clock (a)/(b); report pixel presentation only from
   Perfetto/`gfxinfo framestats`, never from rAF timestamps.

## Closeout (2026-12-11)

- **Final Neon score: 84.85/100, fourth place, improving 26.05 points
  over baseline.** This supersedes the interim 83.90/100 (+25.10) recorded
  at the top of this document, which was the score after PR #144; the
  finalization PR (#145) was then approved with no release-blocking
  defects, closing the hillclimb at 84.85. Ranking held at fourth in
  both readings. Scores are the reviewer's and are recorded as reported.
- PR #145 merged to `main` as squash `b642a9d` after all required checks
  passed at `0dceaaf`. This closeout section was then committed directly
  to `main` (documentation only).
- **`main` verification at closeout:** `pnpm check` 450/450 (see the
  reconciliation above — 441 at #144, +4 summary-layout, +5
  docked-visibility, −1 removed probe-index test = 450; the intermediate
  451 was correct at its commit); Expo Doctor 20/20 run from
  `apps/mobile` (invoking it from the repo root checks the wrong project
  and misleadingly reports one failure); `expo install --check` up to
  date; `pnpm audit` 5 moderate / 0 high (unchanged, upstream-blocked —
  see limitations); **zero open Dependabot PRs**.
- **Signed ARM64 evaluation APK from final `main`:** built from the
  closeout head's CI intermediates and signed through the provenance
  wrapper with the disposable test key (`CN=Pocket Tools Test Release`),
  then provenance-inspected; SHA-256 and size are recorded in the review
  thread attachment. Test-key evaluation artifact only — **no production
  release was published**, and production signing remains untouched.

### Known non-blocking limitations

- **Transient bootstrap status-bar tint:** while the theme gate renders
  nothing (pre-`ready` window, a few hundred ms on cold start), the
  native window background and status/navigation bar follow the system
  DayNight scheme. With Dark persisted on a light system, the status bar
  can therefore show system/light tinting briefly before the app mounts
  its own `StatusBar` in the persisted palette. JS-rendered surfaces
  never flash the wrong palette (verified frame-by-frame); only the
  native chrome during that first window is system-themed, like the
  native splash. Closing it needs native splash/window theming work —
  explicitly out of scope here, non-blocking.
- **Upstream-blocked vulnerabilities (5 moderate):** `minimatch` ×2
  awaits an Expo-aligned `@expo/fingerprint` adopting minimatch 11;
  `css-what` ×3 is docs-build-only via Astro/svgo awaiting `css-what`
  8 upstream. Neither is reachable from the shipped APK (0 of the
  original 19 production-exposed); no overrides were forced. Revisit on
  the next Expo SDK / Astro stack updates.
- Everything in `PHASE4_VALIDATION.md` §11.5 and the concise
  physical-device checklist above remains open for hardware execution
  (TalkBack speech/voice, haptics feel, Reduce Motion visual
  confirmation, pixel-presentation latency, notification permission
  flows). The hillclimb is concluded; no Phase 5 is initiated by this
  closeout.
