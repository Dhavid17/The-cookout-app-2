#!/usr/bin/env bash
# Sets the server secrets one at a time. Run from the repo root after `firebase login`.
# Each command asks you to paste the value; nothing is saved on your computer or in the repo.
# Skip any you don't use yet: the matching feature stays switched off.
set -euo pipefail
P=the-cookout-92ffe
ask() {
  read -r -p "Set $1? ($2) [y/N] " a
  if ! [[ "$a" =~ ^[Yy] ]]; then
    # Every secret the code mentions has to exist for a deploy to work. "unset" means "feature off".
    if ! firebase functions:secrets:access "$1" --project "$P" >/dev/null 2>&1; then
      printf 'unset' | firebase functions:secrets:set "$1" --project "$P" --data-file - >/dev/null && echo "  $1 left off for now"
    fi
    return 0
  fi
  if [ "${3:-}" = "file" ]; then
    read -r -p "  Path to the file: " f
    firebase functions:secrets:set "$1" --project "$P" --data-file "$f"
  else
    firebase functions:secrets:set "$1" --project "$P"
  fi
}
ask STRIPE_SECRET_KEY "Stripe → Developers → API keys → Secret key (sk_live_...)"
ask STRIPE_WEBHOOK_SECRET "Stripe → Developers → Webhooks → your endpoint → Signing secret (whsec_...)"
ask RESEND_API_KEY "resend.com → API keys (email codes)"
ask EMAIL_CODE_PEPPER "any long random text"
ask EXPO_ACCESS_TOKEN "expo.dev → Access tokens (phone push)"
ask ANTHROPIC_API_KEY "console.anthropic.com → API keys (\"Write it for me\")"
ask TWILIO_AUTH_TOKEN "Twilio console → Account → Auth token"
ask GOOGLE_WALLET_KEY "the whole JSON key file of the Wallet service account" "file"
ask APPLE_PASS_CERT "pass certificate, PEM" "file"
ask APPLE_PASS_KEY "pass certificate private key, PEM" "file"
ask APPLE_WWDR_CERT "Apple WWDR G4 certificate, PEM" "file"
echo "Done. Deploy functions so they pick these up: Actions → Deploy backend → functions."
