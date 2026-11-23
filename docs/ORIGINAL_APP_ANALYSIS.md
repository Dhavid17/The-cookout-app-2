# What we recovered from the original app (v1.5.0)

**Source:** the APK file shared on 23 Nov 2026 (`com.thecookout.app`, "The Cookout", version 1.5.0, built with FlutterFlow, installed from Google Play).

**Limit:** this file is only the *base* piece of a Google Play split install (`com.android.vending.splits.required=true`). The screens, their text and layout are compiled into `libapp.so`, which lives in a separate split (`split_config.arm64_v8a.apk`) that wasn't in the file. So screen-by-screen content could not be recovered from it.

## Carried over

| From the original | Now in this app |
|---|---|
| App ID `com.thecookout.app` | Android `package` and iOS bundle ID, so new builds update the existing Play listing |
| Deep links `thecookout://thecookout.com/...` | Same scheme and host (`app.json` intent filter) |
| Logo: grill inside a map pin, pink → coral gradient | App icon, Android adaptive icon, splash, favicon, in-app logo mark |
| Brand colours `#F5267F` → `#FF5C46` | Theme accent and gradient on primary buttons and the centre tab |
| Fonts Big Shoulders Black, Archivo ExtraBold | Display and heading fonts (self-hosted) |
| QR scanner with flashlight permission | Host check-in scanner now has a flashlight toggle |

## Features the original used, and their status here

| Original (plugins/SDKs found) | Here |
|---|---|
| Firebase Auth + Google Sign-In | Firebase Auth built; Google sign-in needs OAuth client IDs |
| Firestore, Cloud Functions, Storage | Built (rules, functions, storage rules) |
| Stripe PaymentSheet, Google Pay, Link, bank collection | PaymentSheet with Apple/Google Pay; hosts use Stripe Connect for payouts |
| Google Maps + location (geolocator) | Maps, live truck location, trucks-near-you |
| Barcode/QR scanner + flashlight | Scanner with manual code entry and flashlight |
| Image picker, share, URL launcher, secure storage | All present |
| Video player | Not used yet. Unknown what the original played; send a screenshot |
| Firebase Remote Config, Performance, App Check, A/B testing | Not added yet. Planned with the analytics work in the Notion list |

The original also embeds a Google Maps API key in its manifest (normal for Android). Make sure it's restricted to the `com.thecookout.app` signing certificate in Google Cloud.

## To match the original screens exactly

Send either:
1. **Screenshots or a screen recording** of each screen (best, since it shows the layouts); or
2. **All split APKs**: export with *SAI*, *ApkExtractor* or `adb shell pm path com.thecookout.app` + `adb pull`. Then `libapp.so` can be read for screen names and text (not layouts); or
3. **Access to the FlutterFlow project**.
