#!/usr/bin/env bash
# Installs the built APK on an emulator and walks through the app like a person would: intro → sign in with the
# demo guest → every tab → an event → the host side. Fails as soon as the app crashes, and prints the crash.
# Writes the device log, the crash buffer and a screenshot per step to out/ (uploaded as workflow artifacts).
set -uo pipefail
APK=$(ls out/*.apk | head -1)
PKG=$(aapt2 dump badging "$APK" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
[ -z "$PKG" ] && PKG=com.thecookout.app.preview
mkdir -p out/steps
STEP=0

dump_ui() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb pull /sdcard/ui.xml out/ui.xml >/dev/null 2>&1; }
# Tap the first on-screen element whose text or accessibility label contains $1 (case-insensitive).
tap_text() {
  dump_ui
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
want = sys.argv[1].lower()
try: root = ET.parse('out/ui.xml').getroot()
except Exception: sys.exit(0)
for n in root.iter('node'):
    label = (n.get('text') or '') + ' ' + (n.get('content-desc') or '')
    if want in label.lower():
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds', ''))
        if m:
            x1, y1, x2, y2 = map(int, m.groups()); print((x1 + x2) // 2, (y1 + y2) // 2); break
PY
)
  if [ -n "$xy" ]; then adb shell input tap $xy; echo "tapped '$1' at $xy"; return 0; fi
  echo "(no '$1' on screen)"; return 1
}
# Tap the Nth text input on screen (1-based) and type into it.
type_into() {
  dump_ui
  local xy
  xy=$(python3 - "$1" <<'PY'
import re, sys, xml.etree.ElementTree as ET
n = int(sys.argv[1])
try: root = ET.parse('out/ui.xml').getroot()
except Exception: sys.exit(0)
edits = [e for e in root.iter('node') if e.get('class') == 'android.widget.EditText']
if len(edits) >= n:
    m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', edits[n - 1].get('bounds', ''))
    if m:
        x1, y1, x2, y2 = map(int, m.groups()); print((x1 + x2) // 2, (y1 + y2) // 2)
PY
)
  [ -z "$xy" ] && { echo "(no text field $1)"; return 1; }
  adb shell input tap $xy; sleep 1; adb shell input text "$2"; echo "typed into field $1"
}
sign_in_as() {
  type_into 1 "$1"; type_into 2 "cookout"; adb shell input keyevent KEYCODE_BACK; sleep 1
  tap_text "Sign in" || { swipe_up; sleep 1; tap_text "Sign in"; }
}
crashed() { adb logcat -d -b crash | grep -q "$PKG" || ! adb shell pidof "$PKG" >/dev/null; }
report() {
  adb logcat -d > out/logcat.txt; adb logcat -d -b crash > out/crash.txt
  echo "::error::The app crashed during: $1"
  echo "----- crash -----"; cat out/crash.txt
  echo "----- JS errors -----"; grep -E "ReactNativeJS|ReactNative|FATAL|AndroidRuntime|Hermes" out/logcat.txt | tail -60
  exit 1
}
step() { # step "<name>" <seconds to wait>
  sleep "${2:-4}"
  STEP=$((STEP + 1))
  adb exec-out screencap -p > "out/steps/$(printf %02d $STEP)-$(echo "$1" | tr ' /' '__').png" 2>/dev/null || true
  if crashed; then report "$1"; fi
  echo "ok: $1"
}

adb logcat -c
adb install -r -g "$APK" || { echo "::error::Install failed"; exit 1; }
SIZE=$(adb shell wm size | grep -oE '[0-9]+x[0-9]+' | tail -1); W=${SIZE%x*}; H=${SIZE#*x}
echo "screen ${W}x${H}"
swipe_up() { adb shell input swipe $((W/2)) $((H*3/4)) $((W/2)) $((H/4)) 400; }
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
step "launch" 12
tap_text "Skip";               step "skip intro" 4
sign_in_as guest@cookout.app;  step "sign in as guest" 8
tap_text "Skip tour";          step "discover" 4
swipe_up; step "scroll discover" 3
tap_text "Search";             step "search tab" 4
tap_text "Tickets";            step "tickets tab" 4
tap_text "Inbox";              step "inbox tab" 4
tap_text "Me";                 step "me tab" 4
tap_text "Discover";           step "back to discover" 3
# Open the first event card on the feed.
adb shell input tap $((W/2)) $((H*45/100)); step "open an event" 6
swipe_up; step "scroll event" 3
adb shell input keyevent KEYCODE_BACK; step "back" 3
tap_text "Me";                 step "me again" 3
tap_text "Settings" && step "settings" 4
adb shell input keyevent KEYCODE_BACK; step "back from settings" 3
# Switch to the demo host and open the host side.
tap_text "Sign out" || { swipe_up; sleep 2; swipe_up; sleep 2; tap_text "Sign out"; }
step "sign out" 4
sign_in_as host@cookout.app;   step "sign in as host" 8
tap_text "Skip tour";          step "host home" 4
tap_text "Host";               step "host board" 5
adb logcat -d > out/logcat.txt; adb logcat -d -b crash > out/crash.txt
echo "Walked through the app without a crash."
grep -E "ReactNativeJS.*(Error|error|Warning)" out/logcat.txt | tail -20 || true
