# Security audit — The Cookout App

**Date:** 22 November 2026 · **Scope:** `mobile/` (Expo app), `functions/` (Cloud Functions), `firestore.rules`, `storage.rules`, `firebase.json`, CI.

**How it was checked:** I read every file in scope, ran TypeScript strict checks, the backend unit tests (9 passed), `npm audit` on every package, and a secret scan of every file to be committed. The git history was empty at audit time, so there was nothing to leak. The security-rules test suite (25 tests, 66 checks, in `tests/rules/rules.test.ts`) **runs in CI**, because the Firebase emulator couldn't be downloaded in the audit environment. Treat the rules as *unverified until the first CI run passes*.

## Result summary

| Area | Status | Where |
|---|---|---|
| Users can only read/write their own data | Enforced by database rules, deny-by-default | `firestore.rules` |
| Privileged changes (money, status, roles, deletions) | Server-only Cloud Functions; clients can't write those documents at all | `functions/src/callable/*` |
| Admin access | Admin claim **and** `role: admin` in DB **and** two-step sign-in (MFA); claim set only by Admin SDK; admins can't change their own role; last admin can't be removed; every admin action audit-logged | `lib/guards.ts`, `callable/admin.ts`, `scripts/grant-admin.mjs` |
| Email verification | Required by every rule and every function; app blocks at a verify screen | `firestore.rules`, `lib/guards.ts`, `(auth)/verify-email.tsx` |
| Password hashing | Firebase Auth (scrypt). The app never stores passwords in live mode; demo passwords are compiled out of live builds | `services/auth.ts`, `data/seed.ts` |
| Auth tokens | iOS Keychain / Android Keystore via encrypted chunked SecureStore adapter; web uses IndexedDB + strict CSP. Never AsyncStorage/localStorage | `services/secureStorage.ts`, `services/firebase*.ts` |
| Secrets | Stripe secret key, webhook secret and Expo token are Cloud Secret Manager secrets bound per-function. The client only holds public identifiers | `lib/stripe.ts`, `lib/push.ts`, `.env.example` files |
| `.env` / keys in git | Root `.gitignore` blocks `.env*`, keys, service accounts, google-services files; CI fails if any are committed; gitleaks scans full history on every PR | `.gitignore`, `ci.yml` |
| Logs | Central logger redacts emails, tokens, keys, card/bank fields and Stripe keys inside text; no `console.log` in the app (CI-enforced) | `lib/log.ts` |
| Injection | Firestore has no SQL. Every query uses typed SDK parameters (no string-built queries). All input validated with strict zod schemas; unknown fields rejected | `lib/validate.ts` |
| XSS | Input stripped of HTML/control/zero-width chars server-side; React Native renders text, not HTML; web CSP blocks inline/third-party scripts; `frame-ancestors 'none'` | `lib/validate.ts`, `firebase.json` |
| Open redirect | Notification deep links pass `safeHref()` (in-app paths only) | `services/notifications.ts` |
| File uploads | Images only (jpeg/png/webp/heic), < 5 MB, safe filenames, own folder only; avatar URLs must point at our storage bucket | `storage.rules`, `firestore.rules` |
| Webhooks | Stripe signature verified on raw body (5-min tolerance), unsigned → 400; idempotency ledger; failures roll back for retry | `http/stripeWebhook.ts` |
| Payments | Prices, fees and stock computed server-side; idempotency keys on every Stripe call; oversold orders auto-refunded; tickets created only after Stripe confirms | `callable/orders.ts`, `lib/plans.ts` |
| Rate limiting | Per-user limits on checkout, messages (30/min, 1000/day), reviews, reports, RSVPs, requests, support, push tokens, check-ins. Firebase Auth throttles sign-in attempts | `lib/rateLimit.ts` |
| Security headers | HSTS (preload), CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP | `firebase.json` |
| Database & storage lockdown | Deny-all fallbacks; ledgers (`rateLimits`, `webhookEvents`, `reminders`, `auditLog`) closed to clients | rules files |
| API endpoints | 26 callables, all authenticated + validated; one HTTP endpoint (Stripe webhook) protected by signature; `cors: false` | `functions/src` |
| Debug mode | Demo accounts/reset only in `__DEV__` demo builds; production Hermes builds strip dev code; no stack traces returned to clients | `services/config.ts` |
| Vulnerable dependencies | **0** in mobile, functions and tests (after overrides for `@grpc/grpc-js` ≥ 1.14.7 and `minimatch` ≥ 11.0.9) | `mobile/package.json` |
| Unused packages | Removed 12: react-native-iap, react-hook-form, @hookform/resolvers, zod (app), expo-blur, expo-clipboard, expo-crypto, expo-linear-gradient, expo-sharing, expo-task-manager, @expo-google-fonts/poppins, @expo-google-fonts/bricolage-grotesque | — |
| Exposed files | No `.env`, keys, service accounts, source maps or logs in the commit; Hosting ignores `**/*.map` and dotfiles | secret scan, `firebase.json` |
| Fonts | Served from our own domain; zero references to fonts.googleapis.com / fonts.gstatic.com (CI-enforced) | `mobile/assets/fonts` |

## Things you must do before launch (I can't do them from here)

1. **Turn on Identity Platform + MFA** in Firebase Auth, and enrol a second factor on every admin account. Without it, admins are locked out on purpose (`ADMIN_REQUIRE_MFA=true`).
2. **Set the secrets:** `firebase functions:secrets:set STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` (and optionally `EXPO_ACCESS_TOKEN`). Point the Stripe webhook at `https://<your-domain>/api/stripe/webhook`.
3. **Enable email enumeration protection** and **Firestore TTL** on `rateLimits.expiresAt` in the Firebase console.
4. **Restrict the Firebase web API key** in Google Cloud to your app bundle IDs and your domain.
5. **Enable App Check** (Play Integrity / App Attest) for Firestore, Storage and Functions once the app moves to a native Firebase SDK. The JS SDK on React Native can't produce App Check tokens, so it isn't enforced yet.
6. **Turn on branch protection** (see README) so CodeRabbit and CI actually block merges.

## Known gaps (honest list)

- **Screens still read demo data.** Auth, verification, push and the full backend are live-ready, but most screens still read the on-device store instead of Firestore. The typed client for every function is in `mobile/src/services/api.ts`. Wiring each screen to it is the next piece of work. Until then, none of the server protections above are exercised by the app itself.
- Google / Apple sign-in in live mode need OAuth client IDs, so they're hidden until configured.
- Host plan purchases need Google Play Billing with server-side receipt verification. That isn't built; plans can only change through the free trial or an admin.
- The weekly "nearby" round-up isn't location-filtered yet. It goes to everyone with that switch on.
- Background GPS for food trucks remains out of scope, as in the Notion plan.
