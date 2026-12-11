#!/usr/bin/env bash
# Phase 4 on-device validation harness (Workstream C).
#
# Runs read-only measurement commands against a connected Android device or
# emulator via adb. State-changing actions are only available as explicit
# subcommands (force-stop inside `startups`, `install`, `font-scale`,
# `wm-size`, `system-night`, `instrumentation --prebuild`, `perf-logs
# --clear`), and every settings change made through a helper records the
# previous value so `restore-settings` can put it back.
#
# Outputs go to phase4-results/<timestamp>-<subcommand>/ under the repo root
# (override with PHASE4_RESULTS). phase4-results/ is NOT currently listed in
# .gitignore: treat it as local evidence only, do not commit it (the
# integrator may add it to .gitignore separately).
#
# Intended screenshot screens (captured on demand with `screenshots`; the
# harness deliberately does not tap through the Expo UI -- navigation is
# manual, capture is automated):
#   library (Light and Dark), settings-appearance (System/Light/Dark),
#   mini-app runner home, Tip Splitter with keyboard open (results strip),
#   Bathroom Pay idle, Bathroom Pay active trip,
#   confirmation dialog (primary and destructive), notifications settings,
#   restore flow destination screens, licenses with an entry expanded,
#   Host Diagnostics (Lifecycle and isolation) results,
#   maximum font scale / maximum display size screens.
#
# Honesty notes:
# - `am start -W` TotalTime is process-start-to-activity-display, not pixel
#   presentation. Pixel presentation is never claimed by this harness.
# - Input-perf log lines are emitted by the app only in __DEV__ builds
#   (apps/mobile/src/runtime/input-performance.ts, `[PocketToolsInputPerf]`).
#   A release build may emit nothing; an empty result is not zero latency.
# - App theme is an in-app persisted preference (Settings > Appearance:
#   System/Light/Dark, ThemeProvider/appearance-preference). The
#   `system-night` helper below changes the *system* night mode only; it
#   affects the app only while Appearance is set to "System". For Light/Dark
#   parity captures, toggle Appearance in-app, not via uimode.

set -euo pipefail

PKG="com.darbyjack.pockettools"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
MOBILE_DIR="${REPO_ROOT}/apps/mobile"
RESULTS_ROOT="${PHASE4_RESULTS:-${REPO_ROOT}/phase4-results}"
SAVED_DIR="${RESULTS_ROOT}/.saved-settings"

usage() {
  cat <<'EOF'
Usage: scripts/phase4-device-validation.sh <subcommand> [args]

Device selection: connect one device/emulator, or set ADB_SERIAL=<serial>.
Outputs: phase4-results/<timestamp>-<subcommand>/ (local evidence; do not commit).

Subcommands:
  startups [N]            N cold starts (default 10, minimum recommended 10):
                          force-stop + `am start -W`, TotalTime per trial,
                          p50/p95 (linear interpolation) computed here.
                          TotalTime = process start -> activity display,
                          NOT pixel presentation.
  memory                  dumpsys meminfo for the package; saves and prints
                          the TOTAL PSS summary lines verbatim.
  instrumentation [--prebuild]
                          Run the authored Android instrumentation tests
                          (PocketToolsAcceptanceTest, copied into the
                          generated android project by the Expo config
                          plugin). If apps/mobile/android does not exist,
                          prints the exact prebuild commands instead of
                          guessing; --prebuild runs them explicitly first.
  screenshots <name>      Capture the current screen (native resolution,
                          `adb exec-out screencap -p`) to phase4-results.
  screenshots --guided    Step-by-step: navigate on the device, press Enter
                          here to capture the suggested screen.
  video [SECONDS]         Real-time `screenrecord` (default 180s max):
                          interact with the app LIVE while it records --
                          genuine capture, never a slideshow/interpolation.
                          Pulls the mp4 into phase4-results afterwards.
  host-diagnostics        Print the in-app navigation to Host Diagnostics
                          (Library -> Settings -> Advanced -> Diagnostics,
                          "Lifecycle and isolation") and capture on demand.
  perf-logs [--clear] [--live SECONDS] [--lines N]
                          Pull [PocketToolsInputPerf] logcat lines and
                          summarise inputToReactCommitMs (clock a) and
                          frameSchedulingDelayMs (clock b) separately.
                          __DEV__-gated in the app: needs a dev/debug build.
  install <apk>           STATE-CHANGING: `adb install -r <apk>`.
  font-scale <value>      STATE-CHANGING: `settings put system font_scale`
                          (saves the previous value for restore-settings).
  font-scale current|restore
  wm-size <WxH>|reset|current
                          STATE-CHANGING display-size override helper
                          (saves the previous override for restore).
  system-night on|off|current
                          STATE-CHANGING system night mode (`cmd uimode
                          night yes/no`). Only affects the app while its
                          Appearance preference is "System".
  restore-settings        Restore any font_scale / wm size / system night
                          value previously saved by this harness.
  help                    Show this text. Does not touch a device.
EOF
}

die() {
  printf 'ERROR: %s\n' "$*" >&2
  exit 1
}

adb_cmd() {
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    adb -s "${ADB_SERIAL}" "$@"
  else
    adb "$@"
  fi
}

require_device() {
  command -v adb >/dev/null 2>&1 || die "adb not found on PATH. Install Android platform-tools, then re-run."
  local devices state count serial
  devices="$(adb devices 2>/dev/null || true)"
  count=0
  while IFS=$'\t' read -r serial state; do
    [[ -n "${serial:-}" ]] || continue
    [[ "${serial}" == "List" ]] && continue
    if [[ "${state}" == "device" ]]; then
      count=$((count + 1))
      if [[ -n "${ADB_SERIAL:-}" && "${serial}" == "${ADB_SERIAL}" ]]; then
        printf 'Device: %s\n' "${serial}"
        return 0
      fi
    fi
  done <<<"${devices}"
  if [[ -n "${ADB_SERIAL:-}" ]]; then
    die "ADB_SERIAL=${ADB_SERIAL} is not a connected device. adb devices says: ${devices}"
  fi
  if [[ "${count}" -eq 0 ]]; then
    die "No authorised device/emulator found. Connect a device (USB debugging on) or start an emulator, then re-run. adb devices: ${devices}"
  elif [[ "${count}" -gt 1 ]]; then
    die "${count} devices connected; set ADB_SERIAL=<serial> (see 'adb devices') so results are unambiguous."
  fi
}

new_result_dir() {
  local label="$1"
  local stamp dir
  stamp="$(date +%Y%m%d-%H%M%S)"
  dir="${RESULTS_ROOT}/${stamp}-${label}"
  mkdir -p "${dir}"
  printf '%s' "${dir}"
}

# Percentile over a sorted numeric stream, linear interpolation with
# rank = f * (n - 1) -- the same method summarizeInputPerformance uses in
# apps/mobile/src/runtime/input-performance.ts.
percentile_sorted() {
  local frac="$1"
  awk -v f="${frac}" '
    { v[NR] = $1 }
    END {
      if (NR == 0) { print "n/a"; exit }
      rank = f * (NR - 1)
      lo = int(rank)
      hi = (rank == lo) ? lo : lo + 1
      printf "%.2f", v[lo + 1] + (v[hi + 1] - v[lo + 1]) * (rank - lo)
    }'
}

# summarize_numbers <file-with-one-number-per-line> ; prints n/p50/p95/max
summarize_numbers() {
  local file="$1"
  local n p50 p95 max
  n="$(grep -c . "${file}" 2>/dev/null || true)"
  n="${n:-0}"
  if [[ "${n}" -eq 0 ]]; then
    printf 'n=0 p50=n/a p95=n/a max=n/a\n'
    return 0
  fi
  p50="$(sort -n "${file}" | percentile_sorted 0.50)"
  p95="$(sort -n "${file}" | percentile_sorted 0.95)"
  max="$(sort -n "${file}" | tail -n 1)"
  printf 'n=%s p50=%s p95=%s max=%s\n' "${n}" "${p50}" "${p95}" "${max}"
}

prompt_enter() {
  local prompt="$1"
  if [[ -r /dev/tty ]]; then
    read -r -p "${prompt}" _ </dev/tty || return 1
  else
    read -r -p "${prompt}" _ || return 1
  fi
}

capture_screen() {
  local name="$1" dir="$2"
  local safe dest
  safe="$(printf '%s' "${name}" | tr -c 'A-Za-z0-9._-' '-')"
  dest="${dir}/${safe}.png"
  adb_cmd exec-out screencap -p >"${dest}"
  if [[ ! -s "${dest}" ]]; then
    die "Screenshot capture produced an empty file: ${dest}"
  fi
  printf 'Saved %s\n' "${dest}"
}

# ---------------------------------------------------------------- startups

resolve_launcher_component() {
  local manifest="${MOBILE_DIR}/android/app/src/main/AndroidManifest.xml"
  local component=""
  if [[ -f "${manifest}" ]]; then
    # Best effort: first <activity> whose intent-filter has MAIN + LAUNCHER.
    component="$(awk -v pkg="${PKG}" '
      /<activity / {
        name = $0
        sub(/.*android:name="/, "", name); sub(/".*/, "", name)
        seen_main = 0; seen_launcher = 0
      }
      /android.intent.action.MAIN/ { seen_main = 1 }
      /android.intent.category.LAUNCHER/ { if (seen_main && name != "") seen_launcher = 1 }
      /<\/intent-filter>/ { if (seen_launcher) { print name; exit } }
    ' "${manifest}" || true)"
  fi
  if [[ -n "${component}" ]]; then
    if [[ "${component}" == .* ]]; then
      printf '%s%s' "${PKG}" "${component}"
    else
      printf '%s' "${component}"
    fi
    return 0
  fi
  # No vendored/generated manifest to read (apps/mobile/android is prebuild
  # output and normally absent from the repo): ask the device at runtime.
  local resolved
  resolved="$(adb_cmd shell cmd package resolve-activity --brief \
    -a android.intent.action.MAIN -c android.intent.category.LAUNCHER "${PKG}" 2>/dev/null || true)"
  component="$(printf '%s\n' "${resolved}" | awk -v pkg="${PKG}/" 'index($0, pkg) { line = $0 } END { print line }')"
  if [[ -n "${component}" ]]; then
    printf '%s' "${component}"
    return 0
  fi
  printf '%s/.MainActivity' "${PKG}"
  printf 'WARNING: could not resolve the launcher activity; falling back to the Expo convention %s/.MainActivity. Verify with: adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER %s\n' "${PKG}" "${PKG}" >&2
}

cmd_startups() {
  local trials="${1:-10}"
  [[ "${trials}" =~ ^[0-9]+$ ]] || die "startups: trial count must be a number, got '${trials}'."
  if [[ "${trials}" -lt 10 ]]; then
    printf 'WARNING: %s trials is below the >=10-trial protocol minimum; p50/p95 from this run are indicative only.\n' "${trials}"
  fi
  local dir numbers raw component trial out total
  dir="$(new_result_dir startups)"
  component="$(resolve_launcher_component)"
  printf 'Package: %s\nLauncher activity: %s\nTrials: %s\n' "${PKG}" "${component}" "${trials}"
  printf 'Timing: `am start -W` TotalTime = process start -> activity display.\nThis is NOT pixel presentation and is not reported as such.\n'
  numbers="${dir}/totaltime-ms.txt"
  raw="${dir}/am-start-raw.txt"
  : >"${numbers}"
  : >"${raw}"
  for ((trial = 1; trial <= trials; trial++)); do
    adb_cmd shell am force-stop "${PKG}" >/dev/null 2>&1 || true
    sleep 1
    out="$(adb_cmd shell am start -W -n "${component}" 2>&1 || true)"
    printf '--- trial %s ---\n%s\n' "${trial}" "${out}" >>"${raw}"
    total="$(printf '%s\n' "${out}" | grep -oE 'TotalTime:[[:space:]]*[0-9]+' | grep -oE '[0-9]+$' || true)"
    if [[ -n "${total}" ]]; then
      printf 'trial %s: TotalTime=%s ms\n' "${trial}" "${total}"
      printf '%s\n' "${total}" >>"${numbers}"
    else
      printf 'trial %s: no TotalTime parsed (see %s)\n' "${trial}" "${raw}" >&2
    fi
    sleep 1
  done
  local summary
  summary="$(summarize_numbers "${numbers}")"
  {
    printf 'Cold-start trials: force-stop + am start -W -n %s\n' "${component}"
    printf 'Metric: TotalTime (process start -> activity display), ms. NOT pixel presentation.\n'
    printf 'Trials: %s\n' "${trials}"
    printf 'Summary (linear-interpolation percentiles): %s\n' "${summary}"
    printf 'Per-trial TotalTime (ms):\n'
    cat "${numbers}"
    printf '\nRaw am output: am-start-raw.txt in this directory.\n'
  } | tee "${dir}/summary.txt"
  printf 'Results in %s\n' "${dir}"
}

# ------------------------------------------------------------------- memory

cmd_memory() {
  local dir
  dir="$(new_result_dir memory)"
  printf 'Dumping meminfo for %s (TOTAL PSS is the headline figure)...\n' "${PKG}"
  adb_cmd shell dumpsys meminfo "${PKG}" >"${dir}/meminfo.txt" 2>&1 || die "dumpsys meminfo failed; is the app installed and has it run at least once?"
  printf '%s\n' '--- summary lines (verbatim) ---'
  grep -iE 'TOTAL PSS|TOTAL:' "${dir}/meminfo.txt" || printf '(no TOTAL line found; see %s/meminfo.txt)\n' "${dir}"
  printf 'Full output saved to %s/meminfo.txt\n' "${dir}"
}

# ------------------------------------------------------------ instrumentation

cmd_instrumentation() {
  local prebuild=0
  if [[ "${1:-}" == "--prebuild" ]]; then
    prebuild=1
  elif [[ -n "${1:-}" ]]; then
    die "instrumentation: unknown argument '${1}' (expected no args or --prebuild)."
  fi
  local android_dir="${MOBILE_DIR}/android"
  local dir
  dir="$(new_result_dir instrumentation)"
  if [[ ! -d "${android_dir}" ]]; then
    if [[ "${prebuild}" -eq 0 ]]; then
      cat <<EOF
No generated Android project at apps/mobile/android (it is Expo prebuild
output and is gitignored in this repo). The authored instrumentation test
apps/mobile/native-test/androidTest/java/com/darbyjack/pockettools/PocketToolsAcceptanceTest.java
is copied into that generated project by
apps/mobile/plugins/with-android-instrumentation.cjs during prebuild.

To generate it and run the tests, either re-run this harness with
--prebuild, or run exactly:

  pnpm --dir apps/mobile exec expo prebuild --platform android
  scripts/phase4-device-validation.sh instrumentation

(which then runs, from apps/mobile/android: ./gradlew :app:connectedAndroidTest)
EOF
      return 2
    fi
    local pnpm_cmd
    if command -v pnpm >/dev/null 2>&1; then
      pnpm_cmd=(pnpm)
    elif command -v corepack >/dev/null 2>&1; then
      pnpm_cmd=(corepack pnpm)
    else
      die "instrumentation --prebuild: neither pnpm nor corepack found on PATH."
    fi
    printf 'Running: %s --dir apps/mobile exec expo prebuild --platform android\n' "${pnpm_cmd[*]}"
    "${pnpm_cmd[@]}" --dir "${MOBILE_DIR}" exec expo prebuild --platform android 2>&1 | tee "${dir}/prebuild.log"
    [[ -d "${android_dir}" ]] || die "prebuild finished but ${android_dir} still does not exist; see ${dir}/prebuild.log"
  fi
  [[ -f "${android_dir}/gradlew" ]] || die "No gradlew at ${android_dir}/gradlew; prebuild output (if any) is in ${dir}/."
  printf 'Running authored instrumentation tests: (cd apps/mobile/android && ./gradlew :app:connectedAndroidTest)\n'
  printf 'Test source: apps/mobile/native-test/androidTest/java/com/darbyjack/pockettools/PocketToolsAcceptanceTest.java\n'
  local rc=0
  (cd "${android_dir}" && ./gradlew :app:connectedAndroidTest) 2>&1 | tee "${dir}/connectedAndroidTest.log" || rc=$?
  if [[ "${rc}" -eq 0 ]]; then
    printf 'connectedAndroidTest PASSED (log: %s)\n' "${dir}/connectedAndroidTest.log"
  else
    printf 'connectedAndroidTest FAILED with exit %s (log: %s)\n' "${rc}" "${dir}/connectedAndroidTest.log" >&2
  fi
  return "${rc}"
}

# -------------------------------------------------------------- screenshots

cmd_screenshots() {
  local dir
  dir="$(new_result_dir screenshots)"
  if [[ "${1:-}" == "--guided" ]]; then
    cat <<'EOF'
Guided capture. For Light/Dark parity, set Settings > Appearance in-app
(System/Light/Dark) -- `cmd uimode` only matters while Appearance is System.
Intended screens: library; a mini-app runner (e.g. Tip Splitter, and
Bathroom Pay idle then after starting a trip); confirmation dialog;
notifications settings; restore-flow destination; expanded licenses entry;
Host Diagnostics results; max font/display scale screens.
Press Enter when the named screen is showing on the device ('q' quits).
EOF
    local steps=(
      "library-light"
      "library-dark"
      "tip-splitter-runner"
      "tip-splitter-keyboard-results"
      "bathroom-pay-idle"
      "bathroom-pay-active"
      "confirmation-dialog"
      "notifications-settings"
      "restore-flow-destination"
      "licenses-expanded"
      "host-diagnostics-results"
      "max-font-display-scale"
    )
    local step reply
    for step in "${steps[@]}"; do
      reply=""
      if [[ -r /dev/tty ]]; then
        read -r -p "Show '${step}' on the device, then press Enter to capture (q = stop): " reply </dev/tty || break
      else
        read -r -p "Show '${step}' on the device, then press Enter to capture (q = stop): " reply || break
      fi
      [[ "${reply}" == "q" ]] && break
      capture_screen "${step}" "${dir}"
    done
  elif [[ -n "${1:-}" ]]; then
    capture_screen "$1" "${dir}"
    printf 'Tip: navigate on the device first; this harness captures whatever is on screen.\n'
  else
    die "screenshots: give a capture name (e.g. library-dark) or --guided for step-by-step prompts."
  fi
  printf 'Screenshots in %s\n' "${dir}"
}

# --------------------------------------------------------------------- video

cmd_video() {
  local secs="${1:-180}"
  [[ "${secs}" =~ ^[0-9]+$ ]] || die "video: SECONDS must be a number."
  if [[ "${secs}" -lt 1 || "${secs}" -gt 180 ]]; then
    die "video: SECONDS must be 1..180 (screenrecord hard limit is 180)."
  fi
  local dir remote dest
  dir="$(new_result_dir video)"
  remote="/sdcard/phase4-walkthrough.mp4"
  dest="${dir}/phase4-walkthrough.mp4"
  cat <<EOF
Recording for up to ${secs}s at native resolution. Interact with the app
LIVE during the recording (this terminal stays busy until it finishes) --
video must be genuine real-time capture, never a slideshow/interpolation.
Press Ctrl-C now if you need another take setup first.
EOF
  adb_cmd shell screenrecord --time-limit "${secs}" "${remote}"
  adb_cmd pull "${remote}" "${dest}"
  adb_cmd shell rm -f "${remote}" >/dev/null 2>&1 || true
  printf 'Saved %s\n' "${dest}"
}

# --------------------------------------------------------- host-diagnostics

cmd_host_diagnostics() {
  local dir
  dir="$(new_result_dir host-diagnostics)"
  cat <<EOF
In-app navigation (verified in App.tsx / HostSettings.tsx /
LifecycleDiagnostics.tsx):
  1. Open Pocket Tools -> Library.
  2. Tap the Settings button in the header -> Settings screen.
  3. Section "Advanced" -> row "Diagnostics".
     (Screen eyebrow "Host diagnostics", title "Lifecycle and isolation".)
  4. Tap "Run isolation and recovery suite" and wait for Results.
     Expected: every check shows PASSED (namespace isolation, colliding
     settings/collections/timers across two temporary tools, failure
     recovery, deletion choices).
  5. Optional force-stop timer recovery:
     tap "Prepare force-stop test", then from a host shell:
       adb shell am force-stop ${PKG}
       adb shell pidof ${PKG}        # must print NO pid
     wait >= 1s, relaunch the app, navigate back here, tap
     "Resume after relaunch". Expected: timer-recovery check PASSED.
  6. "Reset diagnostic state" clears leftover diagnostic state.

This harness cannot tap through the Expo UI reliably, so navigation above
is manual; capture is automated on demand below.
EOF
  local n=0 reply
  while true; do
    reply=""
    if [[ -r /dev/tty ]]; then
      read -r -p "When a diagnostics screen is showing, press Enter to capture it (q = finish): " reply </dev/tty || break
    else
      read -r -p "When a diagnostics screen is showing, press Enter to capture it (q = finish): " reply || break
    fi
    [[ "${reply}" == "q" ]] && break
    n=$((n + 1))
    capture_screen "host-diagnostics-${n}" "${dir}"
  done
  printf 'Captures (if any) in %s\n' "${dir}"
}

# ---------------------------------------------------------------- perf-logs

extract_perf_field() {
  # $1 = extracted log file, $2 = JSON field name -> one number per line
  local file="$1" field="$2"
  grep -oE "\"${field}\":[0-9]+(\\.[0-9]+)?" "${file}" 2>/dev/null | cut -d: -f2 || true
}

summarise_perf_file() {
  local extracted="$1"
  local commit_vals frame_vals
  commit_vals="$(mktemp)"
  frame_vals="$(mktemp)"
  extract_perf_field "${extracted}" "inputToReactCommitMs" >"${commit_vals}" || true
  extract_perf_field "${extracted}" "frameSchedulingDelayMs" >"${frame_vals}" || true
  printf 'Clock (a) input -> React commit [inputToReactCommitMs]: %s\n' "$(summarize_numbers "${commit_vals}")"
  printf 'Clock (b) frame schedule -> rAF callback [frameSchedulingDelayMs, non-null only]: %s\n' "$(summarize_numbers "${frame_vals}")"
  printf 'Clock (c) pixel presentation: NOT observed by the app or this harness (presentationObserved=false in input-performance.ts).\n'
  printf 'Note: the app logs at commit time, before the rAF callback fills clock (b) in memory, so most log lines carry frameSchedulingDelayMs:null. Clock (a) is the loggable metric; treat clock (b) from logs as sparse.\n'
  rm -f "${commit_vals}" "${frame_vals}"
}

cmd_perf_logs() {
  local clear=0 live_secs="" lines=""
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --clear) clear=1 ;;
      --live) live_secs="${2:-}"; shift ;;
      --lines) lines="${2:-}"; shift ;;
      *) die "perf-logs: unknown argument '${1}' (expected --clear, --live SECONDS, --lines N)." ;;
    esac
    shift
  done
  local dir raw extracted
  dir="$(new_result_dir perf-logs)"
  raw="${dir}/logcat-raw.txt"
  extracted="${dir}/pockettools-input-perf.txt"
  if [[ "${clear}" -eq 1 ]]; then
    adb_cmd logcat -c
    printf 'Logcat cleared. Perform >=30 input edits in the app now (dev/debug build required), then press Enter to collect.\n'
    prompt_enter "" || die "perf-logs --clear: no terminal/no input; re-run plain 'perf-logs' after your edits instead."
  fi
  if [[ -n "${live_secs}" ]]; then
    [[ "${live_secs}" =~ ^[0-9]+$ ]] || die "perf-logs --live: SECONDS must be a number."
    command -v timeout >/dev/null 2>&1 || die "perf-logs --live needs 'timeout' (coreutils) on the host; use the default dump mode instead."
    printf 'Streaming logcat for %ss — perform your input edits now...\n' "${live_secs}"
    timeout "${live_secs}" adb_cmd logcat -v threadtime >"${raw}" 2>&1 || true
  elif [[ -n "${lines}" ]]; then
    [[ "${lines}" =~ ^[0-9]+$ ]] || die "perf-logs --lines: N must be a number."
    printf 'Dumping last %s logcat lines...\n' "${lines}"
    adb_cmd logcat -d -t "${lines}" -v threadtime >"${raw}" 2>&1 || true
  else
    printf 'Dumping the logcat ring buffer...\n'
    adb_cmd logcat -d -v threadtime >"${raw}" 2>&1 || true
  fi
  grep -F '[PocketToolsInputPerf]' "${raw}" >"${extracted}" || true
  {
    printf 'Source: apps/mobile/src/runtime/input-performance.ts emits\n'
    printf 'console.info("[PocketToolsInputPerf] " + JSON) only when __DEV__ is true.\n'
    printf 'A release build may therefore emit nothing here — that is not a zero-latency result.\n'
    printf 'Input latency benchmarking needs a dev/debug build (or the logcat-tagged equivalent).\n'
    printf 'Extracted lines: %s\n' "$(grep -c . "${extracted}" 2>/dev/null || printf 0)"
    summarise_perf_file "${extracted}"
  } | tee "${dir}/summary.txt"
  printf 'Raw logcat: %s\nExtracted [PocketToolsInputPerf] lines: %s\n' "${raw}" "${extracted}"
}

# ------------------------------------------------------- state-changing utils

save_once() {
  # save_once <name> <value>: record only the first (original) value
  local name="$1" value="$2"
  mkdir -p "${SAVED_DIR}"
  if [[ ! -f "${SAVED_DIR}/${name}" ]]; then
    printf '%s' "${value}" >"${SAVED_DIR}/${name}"
    printf 'Saved previous %s=%s (restore with: restore-settings)\n' "${name}" "${value}"
  fi
}

cmd_font_scale() {
  local arg="${1:-}"
  local current saved
  current="$(adb_cmd shell settings get system font_scale 2>/dev/null | tr -d '\r' || printf 'unknown')"
  case "${arg}" in
    current)
      printf 'font_scale=%s\n' "${current}"
      ;;
    restore)
      if [[ -f "${SAVED_DIR}/font_scale" ]]; then
        saved="$(cat "${SAVED_DIR}/font_scale")"
        adb_cmd shell settings put system font_scale "${saved}"
        rm -f "${SAVED_DIR}/font_scale"
        printf 'Restored font_scale=%s\n' "${saved}"
      else
        printf 'No saved font_scale from this harness; nothing to restore (current=%s). Set it in Settings > Display > Font size if needed.\n' "${current}"
      fi
      ;;
    "")
      die "font-scale: give a value (e.g. 1.3), 'current', or 'restore'."
      ;;
    *)
      [[ "${arg}" =~ ^[0-9]+(\.[0-9]+)?$ ]] || die "font-scale: '${arg}' is not a numeric scale."
      save_once font_scale "${current}"
      adb_cmd shell settings put system font_scale "${arg}"
      printf 'font_scale set to %s (was %s). Restore with: %s font-scale restore\n' "${arg}" "${current}" "$0"
      ;;
  esac
}

cmd_wm_size() {
  local arg="${1:-}" current override saved
  current="$(adb_cmd shell wm size 2>/dev/null | tr -d '\r' || true)"
  case "${arg}" in
    current)
      printf '%s\n' "${current}"
      ;;
    reset)
      if [[ -f "${SAVED_DIR}/wm_size" ]]; then
        saved="$(cat "${SAVED_DIR}/wm_size")"
      else
        saved="reset"
      fi
      if [[ "${saved}" == "reset" ]]; then
        adb_cmd shell wm size reset
      else
        adb_cmd shell wm size "${saved}"
      fi
      rm -f "${SAVED_DIR}/wm_size"
      printf 'Display size restored (%s). Current:\n%s\n' "${saved}" "$(adb_cmd shell wm size | tr -d '\r')"
      ;;
    "")
      die "wm-size: give <WxH> (e.g. 1080x2400), 'reset', or 'current'. Note: max display size is normally set via Settings > Display > Display size."
      ;;
    *)
      [[ "${arg}" =~ ^[0-9]+x[0-9]+$ ]] || die "wm-size: '${arg}' is not <width>x<height>."
      override="$(printf '%s\n' "${current}" | awk '/Override size:/ {print $3}')"
      save_once wm_size "${override:-reset}"
      adb_cmd shell wm size "${arg}"
      printf 'Display size override set to %s. Restore with: %s wm-size reset\n' "${arg}" "$0"
      ;;
  esac
}

cmd_system_night() {
  local arg="${1:-}" current saved
  current="$(adb_cmd shell cmd uimode 2>/dev/null | tr -d '\r' || printf 'unknown')"
  case "${arg}" in
    current)
      printf '%s\n' "${current}"
      ;;
    on|off)
      local parsed
      parsed="$(printf '%s\n' "${current}" | grep -oiE 'night mode:[[:space:]]*(yes|no|auto)' | grep -oiE '(yes|no|auto)$' || printf 'unknown')"
      save_once system_night "${parsed}"
      if [[ "${arg}" == "on" ]]; then
        adb_cmd shell cmd uimode night yes
      else
        adb_cmd shell cmd uimode night no
      fi
      printf 'System night mode set (%s). NOTE: affects Pocket Tools only while Settings > Appearance = System. Restore with: %s restore-settings\n' "${arg}" "$0"
      ;;
    "")
      die "system-night: give on, off, or current."
      ;;
    *)
      die "system-night: unknown argument '${arg}' (on|off|current)."
      ;;
  esac
}

cmd_restore_settings() {
  # Reuse the per-setting restore paths; missing saves are reported, not fatal.
  [[ -f "${SAVED_DIR}/font_scale" ]] && cmd_font_scale restore || printf 'font_scale: nothing saved by this harness.\n'
  if [[ -f "${SAVED_DIR}/wm_size" ]]; then
    cmd_wm_size reset
  else
    printf 'wm size: nothing saved by this harness.\n'
  fi
  if [[ -f "${SAVED_DIR}/system_night" ]]; then
    local saved
    saved="$(cat "${SAVED_DIR}/system_night")"
    case "${saved}" in
      yes) adb_cmd shell cmd uimode night yes; printf 'System night mode restored to yes.\n' ;;
      no) adb_cmd shell cmd uimode night no; printf 'System night mode restored to no.\n' ;;
      auto) adb_cmd shell cmd uimode night auto; printf 'System night mode restored to auto.\n' ;;
      *) printf 'System night mode: saved value was %s (unparsable) — restore manually via Settings > Display > Dark theme.\n' "${saved}" ;;
    esac
    rm -f "${SAVED_DIR}/system_night"
  else
    printf 'system night: nothing saved by this harness.\n'
  fi
  printf 'Remaining saved settings: %s\n' "$(find "${SAVED_DIR}" -type f 2>/dev/null | wc -l | tr -d ' ')"
}

cmd_install() {
  [[ -n "${1:-}" ]] || die "install: give the APK path."
  [[ -f "$1" ]] || die "install: APK not found: $1"
  printf 'Installing %s (adb install -r)...\n' "$1"
  adb_cmd install -r "$1"
}

# --------------------------------------------------------------------- main

main() {
  local sub="${1:-help}"
  case "${sub}" in
    help|-h|--help)
      usage
      return 0
      ;;
    startups|memory|instrumentation|screenshots|video|host-diagnostics|perf-logs|install|font-scale|wm-size|system-night|restore-settings)
      ;;
    *)
      printf 'Unknown subcommand: %s\n\n' "${sub}" >&2
      usage >&2
      return 2
      ;;
  esac
  require_device
  shift || true
  case "${sub}" in
    startups) cmd_startups "${1:-10}" ;;
    memory) cmd_memory ;;
    instrumentation) cmd_instrumentation "${1:-}" ;;
    screenshots) cmd_screenshots "${1:-}" ;;
    video) cmd_video "${1:-180}" ;;
    host-diagnostics) cmd_host_diagnostics ;;
    perf-logs) cmd_perf_logs "$@" ;;
    install) cmd_install "${1:-}" ;;
    font-scale) cmd_font_scale "${1:-}" ;;
    wm-size) cmd_wm_size "${1:-}" ;;
    system-night) cmd_system_night "${1:-}" ;;
    restore-settings) cmd_restore_settings ;;
    *)
      printf 'Unknown subcommand: %s\n\n' "${sub}" >&2
      usage >&2
      return 2
      ;;
  esac
}

if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
  main "$@"
fi
