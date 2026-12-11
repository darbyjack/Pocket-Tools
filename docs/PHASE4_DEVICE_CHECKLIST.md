# Phase 4 physical-device checklist

Run on one named physical device in ~20–30 minutes. Harness:
[`../scripts/phase4-device-validation.sh`](../scripts/phase4-device-validation.sh);
protocol and honesty rules: [PHASE4_VALIDATION.md](PHASE4_VALIDATION.md) §2–§3.
Harness evidence lands in `phase4-results/` (local only — not gitignored in
the repo today; do not commit it). Fill the report-back box at the end.

Record first (one line each): device model, Android version, app build
flavour + git commit, APK file name + its host-side `sha256sum`, ABI.

## 1. Install the signed APK

- [ ] **Do:** `scripts/phase4-device-validation.sh install <apk>` (or
      `adb install -r <apk>`), then launch Pocket Tools from the launcher.
      **Expected:** installs/upgrades cleanly; Library opens seeded with the
      bundled tools (Tip Splitter, Bathroom Pay). Note if the build is a
      CI/test-signed evaluation APK rather than a production-signed one —
      record exactly which; production signing runs only from `main` with a
      release tag (PHASE4_VALIDATION.md §9), so do not claim signature
      verification you did not perform.

## 2. Cold startup (≥10 trials) and memory

- [ ] **Do:** `scripts/phase4-device-validation.sh startups 10`
      (force-stop + `am start -W` per trial; TotalTime p50/p95 computed in-script).
      **Record:** p50/p95/max verbatim from `summary.txt`.
      **Expected/honesty:** TotalTime is process-start → activity display,
      **not** pixel presentation. No startup baseline exists from Phase 3
      (not recorded — §3 of PHASE4_VALIDATION.md), so report, don't trend.
- [ ] **Do:** immediately after, `scripts/phase4-device-validation.sh memory`.
      **Expected/record:** verbatim `TOTAL PSS` line recorded.

## 3. Host Diagnostics screen

- [ ] **Do:** Library → header **Settings** button → **Advanced →
      Diagnostics** (eyebrow “Host diagnostics”, title “Lifecycle and
      isolation” — `App.tsx`, `HostSettings.tsx`, `LifecycleDiagnostics.tsx`).
      Tap **Run isolation and recovery suite**.
      **Expected:** every Results card shows **PASSED** (colliding names across
      two temporary tool namespaces, failure recovery, deletion choices).
- [ ] **Do (force-stop timer recovery):** tap **Prepare force-stop test**,
      run `adb shell am force-stop com.darbyjack.pockettools` and
      `adb shell pidof com.darbyjack.pockettools`, wait ≥1 s, relaunch, return
      here, tap **Resume after relaunch**. Capture screens with
      `scripts/phase4-device-validation.sh host-diagnostics`.
      **Expected:** `pidof` prints **no PID**; timer-recovery check **PASSED**.
      Afterwards tap **Reset diagnostic state**.

## 4. Authored instrumentation tests

- [ ] **Do:** `scripts/phase4-device-validation.sh instrumentation`
      (uses `./gradlew :app:connectedAndroidTest` from the generated
      `apps/mobile/android`; on a fresh repo that directory does not exist —
      the harness prints the exact `expo prebuild` commands, or re-run with
      `--prebuild` on a machine with the Android SDK).
      **Expected/record:** `PocketToolsAcceptanceTest`
      (`apps/mobile/native-test/androidTest/java/com/darbyjack/pockettools/`,
      copied into the generated project by
      `plugins/with-android-instrumentation.cjs`) passes both tests — QuickJS
      inspect/render of an SDK 1.0 mini-app, and an infinite loop failing with
      `RUNTIME_TIMEOUT`/`UNHANDLED_PROMISE_REJECTION`. Record pass/fail + log path.

## 5. Input latency (≥30 trials, clocks kept separate)

Needs a **dev/debug build**: the `[PocketToolsInputPerf]` samples are
emitted by `console.info` only under `__DEV__`
(`apps/mobile/src/runtime/input-performance.ts`), so a release build may
emit nothing — empty logs are not zero latency. Use the signed build for
the install/visual/manual sections, a dev/debug build for this section
(§4 instrumentation builds its own test APK via gradle), and say so in
the report.

- [ ] **Do:** `scripts/phase4-device-validation.sh perf-logs --clear`,
      then ≥30 trials per scenario from PHASE4_VALIDATION.md §2.2 — (a) Tip
      Splitter number edit → result updates, (b) Bathroom Pay Start/End trip,
      (c) Library search typing — then press Enter to collect. Discard the
      first 3 trials as warm-up or state that all 30 were kept.
      **Expected/record, per scenario:** n, p50, p95 for clock **(a)** input →
      React commit (`inputToReactCommitMs`), and clock **(b)** frame-scheduling
      delay (`frameSchedulingDelayMs`) labelled as rAF-after-commit only —
      **rAF ≠ pixel presentation**; clock (c) pixel presentation comes only
      from Perfetto / `dumpsys gfxinfo framestats` / frame-diffed recording,
      never from these logs. Note clock (b) is sparse in logs: the line is
      emitted at commit, before the rAF callback fills the value in memory.
      **Target (clock a): p50 ≤ 130 ms, p95 ≤ 220 ms. Phase 3 final baseline to
      compare against: p50 130 ms / p95 237 ms.** (This supersedes the
      pre-refresh 115.23/120.79 ms figures still cited in PHASE4_VALIDATION.md
      §3 — do not trend against those.)

## 6. Motion on/off and Reduce Motion mid-run

Motion is OS-driven, not in-app: `use-reduce-motion.ts` subscribes live to
`AccessibilityInfo` reduce-motion changes.

- [ ] **Do:** with the app in the foreground, toggle Android
      **Settings → Accessibility → Remove animations** ON (equivalently
      Animator duration scale = Off in Developer options on most builds), then
      navigate (library press, licenses expand, open/close a confirmation
      dialog). **Expected:** transitions resolve to zero duration — content
      rests at its final state, no fade/slide/scale entrance. (The native
      dialog `Modal` fade may still apply; that is platform behaviour, noted
      in `ConfirmationDialog.tsx`.)
- [ ] **Do:** toggle it back OFF **without relaunching**. **Expected:**
      animated transitions return immediately in the same run.

## 7. Haptics feel (per event)

Feel each one on the device motor; patterns are short ticks
(`src/runtime/haptics.ts`), firing on committed actions only.

- [ ] Stepper +/− in Tip Splitter → short tick per committed step.
- [ ] Select/multi-select change → lighter tick.
- [ ] Pin/unpin a tool on Library → tick, distinct from stepper.
- [ ] Bathroom Pay **Start** trip and **End** trip → ticks fired after the
      save commits (start: single pulse; cancel/end: double pulse).
- [ ] Destructive confirmation (e.g. remove tool → confirm) → strongest
      single pulse of the set.
- [ ] Note: a completion haptic is defined (`timerComplete`) but
      deliberately **unwired** — the host has no completion detector — so
      do not fail the check if trip completion itself has no extra buzz.

## 8. Maximum font size + maximum display size

Set Android **Settings → Display → Font size** to largest and
**Display size** to largest (or harness `font-scale 1.3` /
`wm-size <WxH>` helpers, restored in §13; the Settings UI is the honest
path since harness values are device-specific).

- [ ] **Titles wrap whole-word:** Library header “Pocket Tools”, runner
      page title, and the cold-start loading title (“Opening Pocket Tools…” —
      force-stop, relaunch at max scale) break at word boundaries only — no
      mid-word breaks, no clipping, no horizontal scroll.
- [ ] **3-digit steppers complete:** in Tip Splitter set Tip % and Party
      size to `100` — digits and both stepper buttons fully visible, not clipped.
- [ ] **Touch targets:** Back/Previous, steppers, pin, settings rows all
      look ≥48dp and tappable without mis-hits. Optional measurement:
      Developer options → **Show layout bounds**, screenshot the bounds.
- [ ] Runner toolbar (Back/Previous + title + Manage) stays on one
      usable row/area at max scale with Back/Previous still tappable.

## 9. TalkBack full traversal + voice control

Enable TalkBack (Settings → Accessibility → TalkBack). Traverse
Library → a mini-app runner → Settings → Notifications, in both schemes if time.

- [ ] **Focus order** is logical/visual (top-to-bottom, no traps, nothing
      unreachable); every stop has a correct **role** (button/radio/text/header),
      **state** (selected pin, Appearance radio selected, stepper value), and
      **label** that matches what is seen.
- [ ] **Live announcements once:** in Tip Splitter, change a value with the
      keyboard up — the keyboard-results strip (`accessibilityLiveRegion="polite"`)
      announces the settled result **once** per change, not repeatedly or stale.
- [ ] **Previous/Back voice control:** in a runner with a screen stack,
      the button shows **Previous** and its accessible name is “Previous: back
      to previous tool screen”; at the root screen it shows **Back** / “Back
      to tools” (`runner-navigation.ts`). Invoke it by voice (Voice Access /
      TalkBack commands) using the visible word (“Tap Previous” / “Tap Back”)
      — it must activate. **Hardware Back** mirrors the same behaviour at
      every stack depth.

## 10. Soft keyboard — cursor stability and results above keyboard

- [ ] **Decimal cursor stability:** in Tip Splitter, focus Bill amount
      (decimal-pad), type several digits, tap **between** digits to place the
      cursor mid-value, insert another digit. **Expected:** cursor stays where
      placed (no jump to end), existing digits preserved, value/recalculation sane.
- [ ] **Results visible above keyboard, mid-page (the fixed limitation —
      verify specifically):** scroll the inputs so the field being edited sits
      mid-page, keep keys pressed there, and watch the results strip pinned
      above the keyboard. **Expected:** live result (e.g. per-person) is visible
      and updates as keys are pressed, without dismissing the keyboard or
      scrolling the input away; steppers remain reachable.
- [ ] **Expected:** compact (keyboard-visible) fields stay legible in both
      Light and Dark with the keyboard open.

## 11. Light + Dark parity screenshots

Theme is an **in-app** preference: Settings → **Appearance** radio
System/Light/Dark, persisted by the app (`ThemeProvider.tsx` /
`appearance-preference.ts`, default System). Toggle it **in-app** —
`cmd uimode` / system night only matters while Appearance = System, so do
not use the harness `system-night` helper for parity captures.
Capture with `scripts/phase4-device-validation.sh screenshots --guided`
(or single named captures), once per scheme:

- [ ] Library
- [ ] Bathroom Pay **idle** and Bathroom Pay **active trip** (after Start)
- [ ] Tip Splitter prominent result metric
- [ ] Confirmation dialog — primary variant, and destructive variant
      (host `ConfirmationDialog`; note native `Alert` dialogs follow the
      system dialog theme instead of host tokens)
- [ ] Notifications settings (Settings → Notification settings)
- [ ] Restore flow: pre-restore screen **and** destination screen after a
      restore. **Note:** current code has **no “restore succeeded” banner**
      — success silently routes to the runner (single tool) or Library
      (host restore), PHASE4_VALIDATION.md G7. Screenshot the destination
      and record actual behaviour; flag the missing notice as a product
      discrepancy if a notice was expected, not as a capture failure.
- [ ] Open-source licenses with one entry **expanded**
      (Settings → About → Open-source licenses)
- [ ] **Expected per pair:** same layout/content in Light and Dark; only
      colours change; text legible with no low-contrast runs (border-only
      separation being faint in both schemes is the known G10 gap).

## 12. Genuine real-time video walkthrough

- [ ] **Do:** `scripts/phase4-device-validation.sh video 180` and interact
      **live** during recording: scroll/search Library, edit Tip Splitter with
      the keyboard up, Start/End a Bathroom Pay trip, toggle Appearance, open
      Host Diagnostics. **Expected:** phone-native screenrecord at device
      resolution — genuine real-time capture, never a slideshow/interpolation.
      Record the pulled filename/size from `phase4-results/`.

## 13. Report back + restore settings

- [ ] Run `scripts/phase4-device-validation.sh restore-settings` and undo
      any manual changes (font/display size, Remove animations, TalkBack,
      Appearance) so the device is left as found.
- [ ] Send back:

| Item                                                                                                                                      | Value |
| ----------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Device / Android / build flavour + commit                                                                                                 |       |
| APK name, ABI, SHA-256, signed? (which signing)                                                                                           |       |
| Cold startup TotalTime p50/p95/max (n, labelled process→display)                                                                          |       |
| Memory TOTAL PSS after startup                                                                                                            |       |
| Host Diagnostics (immediate suite + force-stop recovery)                                                                                  |       |
| Instrumentation (`PocketToolsAcceptanceTest`) result + log path                                                                           |       |
| Input latency per scenario: clock (a) n/p50/p95, clock (b) n/p50/p95 (target p50 ≤130 / p95 ≤220 ms; Phase 3 final baseline 130 / 237 ms) |       |
| Motion / Reduce Motion mid-run (§6)                                                                                                       |       |
| Haptics per event (§7)                                                                                                                    |       |
| Max font/display wrap, 3-digit steppers, touch targets (§8)                                                                               |       |
| TalkBack traversal, live announcement once, Previous/Back voice (§9)                                                                      |       |
| Keyboard cursor + results-above-keyboard mid-page (§10)                                                                                   |       |
| Light/Dark screenshot set location (§11)                                                                                                  |       |
| `screenrecord` walkthrough filename (§12)                                                                                                 |       |
| Any FAIL item, with screen/step and what was seen instead                                                                                 |       |
