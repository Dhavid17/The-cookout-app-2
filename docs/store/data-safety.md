# Play Console answers

## Data safety (Policy → App content → Data safety)
- Does your app collect or share user data? **Yes**
- Is all data encrypted in transit? **Yes**
- Can users request that data be deleted? **Yes**, in app and at https://the-cookout-92ffe.web.app/delete-account

| Data type | Collected | Shared | Optional | Why |
|---|---|---|---|---|
| Name | Yes | Yes (hosts see guest names) | No | App functionality, account management |
| Email address | Yes | No | No | Account management, communications |
| Phone number | Yes | No | Yes | Reminders (text or WhatsApp) |
| User IDs | Yes | No | No | Account management |
| Approximate and precise location | Yes | No (truck hosts' own live spot is shown to guests, by their choice) | Yes | Show events and trucks near you |
| Purchase history | Yes | Yes (hosts see what was ordered) | No | App functionality |
| Payment info | No (Stripe collects it directly) | No | | |
| Photos | Yes | Yes (public album, profile photo) | Yes | App functionality |
| Messages and other user content (comments, reviews) | Yes | Yes (with the people in the chat, or public on events) | Yes | App functionality |
| Government ID (host verification) | No (Stripe Identity collects it; we receive only the result) | | | |
| Crash logs, diagnostics | Yes | No | No | Fix problems |
| Device or other IDs (push token) | Yes | No | No | Notifications |

Service providers (Firebase, Stripe, Twilio, Resend, Expo) are not "sharing" under Play's definition because they process data on our behalf.

## Account deletion (Policy → App content → Data deletion)
- Delete account URL: https://the-cookout-92ffe.web.app/delete-account
- In app: You → Settings → Delete account

## Content rating (questionnaire)
- Category: **All other app types**
- Violence, sexual content, profanity, drugs: **No**
- Users can interact or exchange information: **Yes** (chat, comments)
- Shares user's location with other users: **Yes**, only food truck hosts who switch on live location
- Purchases digital goods: **Yes** (host plans through Google Play); physical goods paid by card through Stripe
- Mentions or sells alcohol: **No** (hosts aren't allowed to sell alcohol through the app)

## Target audience
- **18 and over** (simplest; avoids Families policy). Change to 13+ only if you need teens.

## Ads
- Contains ads: **No**

## Financial features
- None of the listed financial features (it sells food and tickets, not financial products).

## App access (for review)
Give reviewers a test login with host access, for example a Play-review account you create in the live app, and note: "Sign in with this account. Hosts post events from the Host tab; guests buy from Discover."
