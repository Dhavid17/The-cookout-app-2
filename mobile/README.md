# The Cookout App

Mobile app for finding and hosting cookouts — fish fries, block parties, food trucks and backyard plate sales.
One codebase for **Android and iPhone** (plus a web preview), with three roles: **guests**, **hosts** and **admins**.

## Stack

| Layer | Choice |
|---|---|
| Framework | Expo SDK 58 · React Native 0.88 · React 19 · TypeScript (strict) |
| Navigation | Expo Router (file-based, `src/app/`) |
| Motion | Reanimated 4 (3D coverflow, parallax, ticket flip, springs, layout animations), react-native-svg |
| State | Zustand (persisted with AsyncStorage, shallow-equality selectors) |
| Payments | Stripe PaymentSheet (`@stripe/stripe-react-native`) — cards, Apple Pay, Google Pay |
| Backend | Firebase Auth, Firestore, Storage, Cloud Functions (see `../functions`) |
| Maps & location | react-native-maps, expo-location (live GPS for food trucks) |
| Tickets | react-native-qrcode-svg (QR), expo-camera (door scanning) |
| Other | expo-notifications, expo-image-picker, expo-apple-authentication, react-native-calendars, date-fns |
| Type | Bricolage Grotesque (display) + Poppins (body), self-hosted from `assets/fonts` (SIL OFL) |

## Run it

```bash
npm install
npx expo start            # press a / i, or scan with a development build
npx tsc --noEmit          # typecheck
```

Stripe, maps and the camera are native modules, so use a **development build** (`npx expo run:android`, `npx expo run:ios`, or `eas build --profile development`) rather than Expo Go.

**Demo accounts** (demo dev builds only, password `cookout`): `guest@cookout.app`, `host@cookout.app`, `admin@cookout.app` — also one-tap chips on the sign-in screen. Settings → *Reset demo data* (dev builds only) restores the seed data.

## Demo mode vs. production

The whole product runs end to end on-device so it can be reviewed without credentials. Every action lives in `src/store/app.ts` and maps 1:1 to a backend call; swap the bodies for Firebase/Cloud Function calls when wiring the backend:

| Feature | In this build | To go live |
|---|---|---|
| Auth (Google / Apple / email) | Local accounts | Firebase Auth via `expo-auth-session` + `expo-apple-authentication` |
| Data (events, tickets, messages…) | Persisted Zustand store | Firestore collections with the same shapes as `src/data/types.ts` |
| Card payments | Simulated unless env vars set | Set `EXPO_PUBLIC_STRIPE_KEY` + `EXPO_PUBLIC_API_URL`; backend returns PaymentIntent from `POST /payments/sheet` (already wired in `src/services/payments.native.tsx`) |
| Host payouts | Simulated connect | Stripe Connect onboarding link from a Cloud Function |
| Host plans (Android) | Simulated purchase | Google Play Billing via `react-native-iap` (SKUs `cookout_<type>_<plan>_monthly`) |
| Push notifications | In-app inbox + local alerts | Save Expo push tokens, send from Cloud Functions |

**Prices to confirm:** plan prices in `PLAN_PRICES` (`src/store/app.ts`) are placeholders. Boost prices ($9.99 / $19.99 / $34.99) follow the feature sheet.

## Feature map

**Everyone** — sign up/in (Google, Apple on iPhone, email), password reset · 3 intro screens · 3-step profile setup with progress bar → “You’re in” → guided tour (spotlights real buttons; replay in Settings) · Inbox (1:1 chat) · Notifications (each type switchable) · Block & report · Settings (theme light/dark/auto, blocked people, help & contact form, terms/privacy, sign out, delete account).

**Guests** — Discover in **Flyer view** (3D coverflow of poster flyers) or **Board view** (grouped by day) · filters: this weekend / free / food trucks / fundraisers · “food trucks live now” banner and Featured strip · Search by dish, place, street or host with this weekend / free / under $15 / within 5 miles · Event page (parallax poster hero, map + directions, menu with plates left, host, reviews, volunteer shifts) · Save events · Buy plates/tickets with $2.50 fee per ticket and optional donation · My Tickets with flip-card QR · Free RSVP · Ask to come (private events) · Reviews (checked before they show) · Trucks near you map (nearest first).

**Hosts** — Host onboarding (4 questions → auto draft flyer → free Platinum month or Gold) · Dashboard (plan status, live event, needs attention, sales, all events) · 6-step event wizard (basics, calendar, venue with map pin, look/cover photo, plates & prices, review → sent to admin) · Manage event (sales, guest list, requests, volunteers, orders, cancel with notifications) · QR check-in scanner with manual code fallback · Plans Free/Silver/Gold/Platinum by Individual/Group/Business (buying on Android, view-only on iPhone) with automatic trial expiry + 3-day reminder · Payouts · Promote/boost (Android only) · Live truck location (GPS while screen open, or drop a pin) · Public host profile · Group name for hosts.

**Admins** — Console (sales, fees, live events, users) · Event review queue: approve / request edits / reject with a reason (host is notified) · Review moderation with spam hints · Reports (remove review, cancel event, suspend user, resolve/dismiss) · Users (search, change role, suspend) · All events by status.

## Structure

```
src/
  app/            routes (Expo Router) — (auth), (onboarding), (tabs), event, checkout, ticket, chat, hosting/*, admin/*, settings/*
  components/     ui kit, Flyer (vector poster art), motion (coverflow, embers, live dot), Tour, Sheet, MapBlock (.native / web)
  store/app.ts    all state + actions (backend boundary)
  data/           types + seed data
  services/       payments, location, notifications
  theme/          tokens (colors, type, flyer palettes) + provider
```

Support: programming@cookoutfamily.com
