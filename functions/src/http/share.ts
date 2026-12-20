/**
 * Public share pages. A link like https://<site>/e/<eventId> works for everyone:
 * - With the Android app installed (and App Links verified), Android opens the event in the app.
 * - Otherwise this page shows the event (title, date, area, all-in price) with "Open in Cookout" and "Get the app".
 * Link previews in WhatsApp, iMessage and Instagram use the Open Graph tags.
 * Private, unapproved or ended events show a short "not available" page; the exact address is never shown here.
 */
import { onRequest } from 'firebase-functions/v2/https';
import { defineString } from 'firebase-functions/params';
import { db } from '../lib/core';
import { allInFrom } from '../lib/plans';
import { APPLE_TEAM_ID } from './wallet';

/** SHA-256 fingerprint(s) of the Android signing key, comma separated, for App Links verification. */
const ANDROID_CERT_SHA256 = defineString('ANDROID_CERT_SHA256', { default: '' });
const APP_DOWNLOAD_URL = defineString('APP_DOWNLOAD_URL', { default: 'https://github.com/Dhavid17/The-cookout-app-2/releases/tag/test-build' });

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);


function page(title: string, body: string, meta = '') {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>${meta}
<style>
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#fff;color:#170E11}
main{max-width:520px;margin:0 auto;padding:24px 20px 48px}
.cover{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:24px;background:#FCE4EE}
.k{color:#A51C55;font-weight:700;font-size:13px;letter-spacing:.08em;text-transform:uppercase;margin-top:20px}
h1{font-size:34px;line-height:1.05;margin:8px 0 12px}
p{color:#5f5458;line-height:1.5;margin:6px 0}
.price{font-size:20px;font-weight:700;color:#170E11;margin:16px 0}
a.btn{display:block;text-align:center;padding:16px;border-radius:999px;font-weight:700;text-decoration:none;margin-top:12px}
.primary{background:#D6286F;color:#fff}.ghost{border:1.5px solid #E2D9D5;color:#170E11}
@media (prefers-color-scheme:dark){body{background:#110C0E;color:#F7EFF2}p{color:#B3A4AA}.price{color:#F7EFF2}.ghost{color:#F7EFF2;border-color:#2E2529}h1{color:#F7EFF2}}
</style></head><body><main>${body}</main></body></html>`;
}

export const eventPage = onRequest({ cors: false, maxInstances: 10 }, async (req, res) => {
  const m = req.path.match(/^\/e\/([A-Za-z0-9_-]{1,64})\/?$/);
  res.set('Cache-Control', 'public, max-age=120, s-maxage=300');
  if (!m) { res.status(404).send(page('Not found', '<h1>Not found</h1>')); return; }
  const id = m[1];
  const snap = await db.doc(`events/${id}`).get();
  const e = snap.data();
  const deep = `thecookout://event/${id}`;
  if (!e || e.status !== 'approved' || e.isPrivate || new Date(e.end).getTime() < Date.now()) {
    res.status(404).send(page('Cookout', `<div class="k">Cookout</div><h1>This event isn’t available</h1><p>It may have ended, been cancelled or be invite-only.</p>
<a class="btn primary" href="${esc(APP_DOWNLOAD_URL.value())}">Find cookouts near you</a>`));
    return;
  }
  const host = (await db.doc(`profiles/${e.hostId}`).get()).data() ?? {};
  const when = new Date(e.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' });
  // The venue name only ("West End Park"), never the street address.
  const area = String(e.venue?.name ?? '').slice(0, 60);
  const price = allInFrom(e.items ?? [], !!e.isFree);
  const img = typeof e.coverUri === 'string' && e.coverUri.startsWith('https://') ? e.coverUri : '';
  const url = `https://${req.hostname}/e/${id}`;
  const desc = `${when}${area ? ` · ${area}` : ''} · ${price}. Hosted by ${host.groupName || host.name || 'a Cookout host'}.`;
  const meta = `<meta name="description" content="${esc(desc)}">
<meta property="og:title" content="${esc(e.title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${esc(url)}">
<meta property="og:type" content="website">${img ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="canonical" href="${esc(url)}">`;
  const body = `${img ? `<img class="cover" src="${esc(img)}" alt="">` : ''}
<div class="k">${esc(e.category ?? 'Cookout')}</div><h1>${esc(e.title)}</h1>
<p>${esc(when)}${area ? ` · ${esc(area)}` : ''}</p><p>Hosted by ${esc(host.groupName || host.name || 'a Cookout host')}</p>
<div class="price">${esc(price)}</div>
${e.description ? `<p>${esc(String(e.description).slice(0, 400))}</p>` : ''}
<a class="btn primary" href="${esc(deep)}">Open in Cookout</a>
<a class="btn ghost" href="${esc(APP_DOWNLOAD_URL.value())}">Get the app</a>
<p style="font-size:13px;margin-top:20px">The exact address shows in the app after you get a plate or RSVP.</p>`;
  res.status(200).send(page(`${e.title} · Cookout`, body, meta));
});

/** Android App Links: lets https://<site>/e/... open straight in the installed app. */
export const assetLinks = onRequest({ cors: false }, (_req, res) => {
  const fps = ANDROID_CERT_SHA256.value().split(',').map((s) => s.trim()).filter(Boolean);
  res.set('Cache-Control', 'public, max-age=3600');
  res.json(fps.length ? [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.thecookout.app', sha256_cert_fingerprints: fps },
  }, {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.thecookout.app.preview', sha256_cert_fingerprints: fps },
  }] : []);
});

/** Group order links (/g/<id>) and invite links (/i/<user id>): a small page with "Open in Cookout". */
export const linkPage = onRequest({ cors: false, maxInstances: 10 }, async (req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  const g = req.path.match(/^\/g\/([A-Za-z0-9]{6,20})\/?$/);
  const i = req.path.match(/^\/i\/([A-Za-z0-9_-]{1,64})\/?$/);
  const get = `<a class="btn ghost" href="${esc(APP_DOWNLOAD_URL.value())}">Get the app</a>`;
  if (g) {
    const grp = (await db.doc(`groups/${g[1]}`).get()).data();
    const ev = grp ? (await db.doc(`events/${grp.eventId}`).get()).data() : undefined;
    if (!grp || !ev || ev.status !== 'approved') { res.status(404).send(page('Cookout', '<div class="k">Cookout</div><h1>This group link has expired</h1>' + get)); return; }
    const owner = (await db.doc(`profiles/${grp.ownerId}`).get()).get('name') ?? 'A friend';
    const title = `Join ${String(owner).split(' ')[0]}’s group order`;
    const meta = `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(`${ev.title}. Everyone pays for their own plates and picks up together.`)}">`;
    res.status(200).send(page(title, `<div class="k">Group order</div><h1>${esc(title)}</h1><p>${esc(ev.title)}</p><p>Everyone pays for their own plates with their own card, and you pick up together.</p>
<a class="btn primary" href="thecookout://group/${esc(g[1])}">Open in Cookout</a>${get}`, meta));
    return;
  }
  if (i) {
    const who = (await db.doc(`profiles/${i[1]}`).get()).get('name');
    if (!who) { res.status(404).send(page('Cookout', '<div class="k">Cookout</div><h1>Find cookouts near you</h1>' + get)); return; }
    const first = String(who).split(' ')[0];
    const title = `${first} invited you to Cookout`;
    const meta = `<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="Plates, food trucks and cookouts near you. Your first service fee is on us.">`;
    res.status(200).send(page(title, `<div class="k">Invite</div><h1>${esc(title)}</h1><p>Plates, food trucks and cookouts near you. Install the app, then open this link again: when you buy your first plate, you and ${esc(first)} both get a service fee free.</p>
<a class="btn primary" href="thecookout://invite/${esc(i[1])}">Open in Cookout</a>${get}`, meta));
    return;
  }
  res.status(404).send(page('Not found', '<h1>Not found</h1>'));
});

/** iPhone universal links: lets https://<site>/e/, /g/ and /i/ links open straight in the installed app. */
export const appleSiteAssociation = onRequest({ cors: false }, (_req, res) => {
  res.set('Cache-Control', 'public, max-age=3600').set('Content-Type', 'application/json');
  const team = APPLE_TEAM_ID.value();
  res.send(JSON.stringify({ applinks: { apps: [], details: team ? [{ appIDs: [`${team}.com.thecookout.app`], components: [{ '/': '/e/*' }, { '/': '/g/*' }, { '/': '/i/*' }] }] : [] } }));
});
