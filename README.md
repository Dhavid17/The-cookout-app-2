# The Cookout App

Find, buy and host cookouts — fish fries, block parties, food trucks and backyard plate sales.

```
mobile/        Expo (React Native) app for Android, iPhone and web — guests, hosts, admins
functions/     Firebase Cloud Functions — every privileged action, Stripe, push, reminders, payouts
tests/rules/   Tests proving users can't reach each other's data (run against the emulators in CI)
firestore.rules · storage.rules · firebase.json (hosting + security headers)
.coderabbit.yaml · .github/workflows (CI + CodeRabbit merge gate)
docs/SECURITY_AUDIT.md
```

## What's in it

**Guests** — Discover feed with featured flyers and a map, search with filters (happening now, this weekend, free, under $15, nearby, hosts I follow, and diet labels: vegan, vegetarian, halal, gluten-free, dairy-free, nut-free), event pages with menus, allergen notes, promo video and live food-truck location, plate and ticket checkout (Stripe, Apple Pay, Google Pay) with **pickup time windows**, free RSVPs, ask-to-come for private events, QR tickets, **add to calendar**, **sold-out waitlist** (notified when the host adds more), **follow hosts** (notified when they post a new flyer), saved events, messages, reviews, volunteer shifts, reports and blocking.

**Food trucks** — a "N trucks out now" street map (nearest first, live vs pinned, "Go there" opens the phone's maps app), a "No trucks out yet" view with who opens next, and truck pages showing **where it is now**. Hosts get **Your truck · Today**: share where the truck is (live GPS) or drop a pin; a live spot is a rolling 20-minute lease, so a truck drops off the map 20 minutes after its last update however the host leaves; **Done serving** takes it off straight away.

**Pin it on top** (Android) — a one-time payment that puts a flyer first on Discover: 3, 7 or 14 days shown on a calendar, never past the event (options that would only add days after it are disabled, on the server too), "Day 3 of 7" progress and "Add days" on the host's event page.

**Hosts** — guided host setup, 30-day free Platinum trial and plans, step-by-step event builder (flyer designer, cover photo, 30-second promo video, diet labels and allergens per item, pickup windows), admin review, guest list and QR door scanning, **prep schedule** (what to pack for each pickup window), **insights** (sell-through, average order, best seller, busiest pickup, saves, followers), **add more** stock in one tap, join requests, volunteer roles, live truck location, boosts, payouts.

**Admins** — event review (approve, ask for changes, reject), review moderation, reports, user roles and suspension, all behind the admin claim plus two-step sign-in.

Push notifications cover approvals, orders, messages, requests, event changes and cancellations, waitlist restocks, new flyers from followed hosts, and reminders 24 h and 2 h before every event you hold a ticket for.

## Run

```bash
cd mobile && npm install && npx expo start      # demo mode: on-device data, no keys needed
cd functions && npm install && npm test         # backend unit tests
```

Live mode: copy `mobile/.env.example` to `mobile/.env.local` and fill in the Firebase web config. Then deploy:

```bash
firebase functions:secrets:set STRIPE_SECRET_KEY
firebase functions:secrets:set STRIPE_WEBHOOK_SECRET
firebase functions:secrets:set RESEND_API_KEY      # sends the 6-digit sign-up codes (resend.com; verify your sending domain)
firebase functions:secrets:set EMAIL_CODE_PEPPER   # any long random string; codes are stored only as a keyed hash
cd mobile && npx expo export --platform web && cd ..
firebase deploy
node scripts/grant-admin.mjs you@example.com    # first admin only; needs gcloud application-default login
```

**Email verification:** new email sign-ups get a 6-digit code by email (valid 10 minutes, 5 tries, rate-limited, stored only as a hash). They can't use the app until it's confirmed. Set `EMAIL_FROM` (default `The Cookout <verify@thecookout.app>`) to a sender on your verified domain. Google sign-ins skip the code because Google has already confirmed the address.

**Continue with Google:** in Firebase → Authentication → Sign-in method, enable Google and copy the *Web client ID* into `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (and the GitHub secret of the same name). Add the SHA-1 fingerprint of the key that signs the APK in Firebase → Project settings → your Android app, or Google will refuse the sign-in. Test builds show a stand-in account picker instead.

Push notifications on phones need an EAS project ID (`npx eas-cli init`) and a development or production build.

## Admin console (Command Center)

A web console for The Cookout team, in `admin/` (React + Vite). It replaces the old FlutterFlow admin and does everything it did, plus more:

| Area | What the team can do |
|---|---|
| Overview | Everything waiting on a person, sales, platform fees, new members and live events for the last 30 days, top events, team activity |
| Review desk | Oldest-first queue with wait times, a flyer preview, the host's track record, automatic warnings (new host, no bank, phone numbers in the text…), a checklist that writes the "changes" note for you, and keyboard shortcuts (J/K, A, C, R) |
| Orders | Stuck orders (paid, no ticket): **Check Stripe & issue tickets** or **Refund in full**, both asking Stripe first and impossible to run twice; full order timeline |
| Events | Every event by status with sales; **take down** an event and refund everyone |
| People | Search members and hosts, see their tickets, spend and events; suspend or restore; change roles; add team members |
| Support | Inbox with saved replies; the member gets the reply as a push notification |
| Reports & reviews | Resolve or dismiss reports, suspend from a report, publish or hide reviews (spam is flagged) |
| Announcements | Push to everyone, hosts or guests, with a phone preview |
| Activity log | Every team action, filterable; nobody can edit or delete it |

**Security:** only accounts with the team role, a verified email and **two-step sign-in (authenticator app)** get in. The first time, the console walks the person through setting it up. Sessions end when the tab closes and after 30 minutes idle. Every change runs in a Cloud Function that re-checks admin rights; refunds and take-downs also need a sign-in from the last hour.

```bash
cd admin
npm install
npm run dev            # no keys → sample data, safe to click around
cp .env.example .env.local   # add the Firebase web keys for live data
npm run build && firebase deploy --only hosting:admin
```

One-time setup in Firebase: enable **Authentication → Sign-in method → Multi-factor (TOTP)** (needs Identity Platform), create a second Hosting site named `cookout-admin` (`firebase hosting:sites:create cookout-admin`), and run `node scripts/grant-admin.mjs <email>` for the first admin. After that, add team members from People → Role → Team.

## Download the Android app

**Easiest, on your phone:** open `https://github.com/Dhavid17/the-cookout-app-2/releases/tag/test-build` and tap the `.apk`. That release is replaced by every build of `main` that passes the emulator check (every screen opened in light and dark mode without a crash).

Every push to `main` builds an installable APK on GitHub:

1. Open the repo's **Actions** tab → **Android APK** → the latest green run.
2. Scroll to **Artifacts** → download `the-cookout-app-android` → unzip → open the `.apk` on your Android phone (allow *Install unknown apps* when asked).

Test builds install as **Cookout (Test)** (package `com.thecookout.app.preview`), so they sit next to any other copy of The Cookout on the phone — including the older app — and each new build updates the last one. If Android ever says *“package conflicts with an existing package”*, uninstall the older **Cookout (Test)** and install again. Once the `ANDROID_KEYSTORE_*` secrets are added, builds use the store package `com.thecookout.app` and your upload key.

To build on demand, click **Run workflow** on that page. Pushing a tag such as `v2.0.1` also publishes a **GitHub Release** with the APK attached.
Without secrets you get a demo build (demo data, one-tap demo logins, password `cookout`). The secrets that switch it to the live backend, enable maps and sign with your own key are listed at the top of `.github/workflows/android-build.yml`.

iPhone builds need an Apple Developer account and signing certificates, so use `npx eas-cli build -p ios` for those.

## Pull requests: CodeRabbit must pass before merging

CodeRabbit reviews every PR using `.coderabbit.yaml`. It focuses on security, logic, edge cases, injection, N+1 queries and anything touching auth, payments or deletion, and it ignores style. Critical findings and the four error-mode checks make it **request changes**. It approves only when the latest commit is clean.

Turn on the block in **GitHub → Settings → Branches → Add rule** for `main`:

1. **Require a pull request before merging** → require **1 approval**, and **Dismiss stale approvals when new commits are pushed**.
2. **Require status checks to pass** → add `CodeRabbit`, `CodeRabbit approved`, `Mobile app (typecheck + bundle)`, `Backend (typecheck + unit tests)`, `Security rules (users can't reach other users' data)`, `Vulnerable dependencies`, `Secret scan (full history)`. (`Build Android APK` can be required too.) Tick **Require branches to be up to date**.
3. **Require review from Code Owners** (security-sensitive paths in `.github/CODEOWNERS`).
4. **Do not allow bypassing the above settings**, and block force pushes and deletions.

Also enable **Settings → Code security → Secret scanning + Push protection** and **Dependabot alerts**. Error-mode pre-merge checks and approvals need a CodeRabbit Pro plan.

## Security

See [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) for what is enforced, where, and the launch checklist. Report issues to programming@cookoutfamily.com.
