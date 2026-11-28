#!/usr/bin/env bash
# Installs the built APK on an emulator, opens it, and fails if the app crashes in the first ~40 seconds.
# Writes the device log to out/logcat.txt so a crash can be read from the workflow's artifacts.
set -uo pipefail
APK=$(ls out/*.apk | head -1)
PKG=$(aapt2 dump badging "$APK" 2>/dev/null | sed -n "s/^package: name='\([^']*\)'.*/\1/p")
[ -z "$PKG" ] && PKG=com.thecookout.app.preview
mkdir -p out
adb logcat -c
adb install -r -g "$APK" || { echo "::error::Install failed"; exit 1; }
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null
for i in $(seq 1 40); do
  sleep 1
  if adb logcat -d -b crash | grep -q "$PKG"; then break; fi
done
adb exec-out screencap -p > out/screen.png || true
adb logcat -d > out/logcat.txt
adb logcat -d -b crash > out/crash.txt
if grep -q "$PKG" out/crash.txt || ! adb shell pidof "$PKG" >/dev/null; then
  echo "::error::The app crashed on launch"
  echo "----- crash -----"; cat out/crash.txt
  echo "----- JS errors -----"; grep -E "ReactNativeJS|ReactNative|Hermes|FATAL|AndroidRuntime" out/logcat.txt | tail -80
  exit 1
fi
echo "App is running after launch."
grep -E "ReactNativeJS" out/logcat.txt | tail -20 || true
