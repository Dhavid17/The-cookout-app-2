#!/usr/bin/env bash
# Installs the built APK on an emulator and opens the app's screens one by one, the way a person would move around:
# launch → sign in (guest) → tabs → an event → checkout → tickets → settings → host side (host) → admin (admin).
# Screens are opened by their in-app link (thecookout://…); test builds also accept thecookout://demo-login?as=…
# Fails the build as soon as the app crashes and prints the crash. Screenshots of every step go to out/steps.
set -uo pipefail
APK=$(ls out/*.apk | head -1)
PKG=$(aapt2 dump badging "$APK" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
[ -z "$PKG" ] && PKG=com.thecookout.app.preview
mkdir -p out/steps
STEP=0

crashed() { adb logcat -d -b crash | grep -q "$PKG" || ! adb shell pidof "$PKG" >/dev/null; }
report() {
  adb logcat -d > out/logcat.txt; adb logcat -d -b crash > out/crash.txt
  echo "::error::The app crashed on: $1"
  echo "----- crash -----"; cat out/crash.txt
  echo "----- app log -----"; grep -E "ReactNativeJS|ReactNative|FATAL|AndroidRuntime|Hermes|Exception" out/logcat.txt | tail -80
  exit 1
}
shot() {
  STEP=$((STEP + 1))
  adb exec-out screencap -p > "out/steps/$(printf %02d $STEP)-$(echo "$1" | tr -c 'A-Za-z0-9' '_').png" 2>/dev/null || true
}
# A screen that comes up empty (white, nothing on it) fails too: the app can be "running" yet show nothing.
# A blank 1080×2400 screenshot compresses to well under 45 KB; any real screen (text, photos, map) is several times bigger.
blank() {
  local i f=out/blank-probe.png size
  for i in 1 2 3; do
    adb exec-out screencap -p > "$f" 2>/dev/null || return 1
    size=$(stat -c %s "$f" 2>/dev/null || echo 999999)
    [ "$size" -gt 45000 ] && return 1
    sleep 3
  done
  echo "screen image only $size bytes"
  return 0
}
report_blank() {
  adb logcat -d > out/logcat.txt
  echo "::error::Blank screen (nothing drawn) on: $1"
  echo "----- app log -----"; grep -E "ReactNativeJS|ReactNative|Hermes|Exception|Error" out/logcat.txt | tail -80
  exit 1
}
check() { sleep "${2:-5}"; shot "$1"; if crashed; then report "$1"; fi; if blank; then shot "$1-blank"; report_blank "$1"; fi; echo "ok: $1"; }
open_link() { adb shell am start -W -a android.intent.action.VIEW -d "thecookout://$1" "$PKG" >/dev/null 2>&1; check "$1" "${2:-5}"; }

adb logcat -c

# 1) Update check: install the build people have now, use it, then install this one over it (keeps the app's data),
#    the way a phone gets an update. The new build must open to a real screen, not a blank one.
PREV=$(ls prev/*.apk 2>/dev/null | head -1 || true)
if [ -n "$PREV" ]; then
  adb install -g "$PREV" >/dev/null 2>&1 && {
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 10
    adb shell am start -W -a android.intent.action.VIEW -d "thecookout://demo-login?as=guest" "$PKG" >/dev/null 2>&1; sleep 10
    adb shell am force-stop "$PKG"
    if adb install -r -g "$APK"; then
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
      check "after-update launch" 12
      adb shell am force-stop "$PKG"
      adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
      check "after-update second launch" 10
    else
      echo "::warning::Could not install over the previous test build (different signing key); skipping the update check."
    fi
  } || echo "::warning::Previous test build would not install; skipping the update check."
  adb uninstall "$PKG" >/dev/null 2>&1 || true
fi

# 2) Fresh install.
adb install -r -g "$APK" || { echo "::error::Install failed"; exit 1; }
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
check "launch" 12

open_link "demo-login?as=guest" 8
for s in discover search tickets inbox me notifications saved following trucks "event/e_oxtail" "event/e_fishfry" "event/e_brisket" "event/e_wings" \
         "checkout/e_oxtail" "hosts/u_dee" my-tickets settings settings/profile settings/help report \
         "volunteer/e_oxtail?role=vo2" volunteering pros "pros/u_kool" pros/edit pros/bookings \
         friends trust "e/e_oxtail" "ticket/t_past" settings/texts "checkout/e_tacos" "hosts/u_smoke" \
         invite catering catering/new "catering/cat_1" areas "area/West%20End" "album/e_past" "invite/u_kool" "g/nogroup12" "i/u_kool"; do
  open_link "$s" 5
done
adb shell input keyevent KEYCODE_BACK; check "back button" 3

open_link "demo-login?as=host" 8
for s in hostboard hosting hosting/create "hosting/manage/e_oxtail" "hosting/manage/e_supper" hosting/plans hosting/payouts "hosting/promote/e_supper" "hosting/live/e_deetruck" "hosting/manage/e_deetruck" "hosting/scan/e_oxtail" \
         "hosting/manage/e_oxtail?tab=volunteers" "pros?event=e_oxtail" "pros/u_bree" pros/bookings \
         "hosting/team/e_oxtail" trust helping friends "hosting/insights/e_oxtail" hosting/loyalty; do
  open_link "$s" 5
done

open_link "demo-login?as=pro" 8
for s in pros/bookings "pros/u_bree" pros/edit me; do
  open_link "$s" 5
done

open_link "demo-login?as=admin" 8
for s in console "admin/review/e_pending" admin/moderation admin/reports admin/users admin/events; do
  open_link "$s" 5
done

# Dark mode: the same screens again with the phone set to dark.
adb shell cmd uimode night yes >/dev/null 2>&1 || true
open_link "demo-login?as=guest" 8
for s in discover trucks "event/e_brisket" "event/e_oxtail" "checkout/e_oxtail" tickets inbox me settings pros "pros/u_kool" "volunteer/e_oxtail?role=vo2"; do
  open_link "$s" 4
done
adb shell cmd uimode night no >/dev/null 2>&1 || true

adb logcat -d > out/logcat.txt; adb logcat -d -b crash > out/crash.txt
echo "Opened every screen without a crash."
grep -E "ReactNativeJS.*(Error|error)" out/logcat.txt | tail -20 || true

# Any JavaScript errors from the whole run, in the job log (no download needed).
adb logcat -d > out/logcat.txt
echo "----- JavaScript errors during the run (should be empty) -----"
grep -E "ReactNativeJS.*(Error|Exception|Warning: )" out/logcat.txt | grep -v "Require cycle" | tail -40 || true
