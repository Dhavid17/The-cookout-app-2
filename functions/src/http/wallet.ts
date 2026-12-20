/**
 * Wallet tickets.
 * - Google Wallet: a signed "save to wallet" link (JWT) the app opens; no files to host.
 *   Needs the secret GOOGLE_WALLET_KEY (service-account JSON) and the param GOOGLE_WALLET_ISSUER_ID.
 * - Apple Wallet: a signed .pkpass served from /api/pass?t=<link token>, valid 10 minutes.
 *   Needs the secrets APPLE_PASS_CERT, APPLE_PASS_KEY, APPLE_WWDR_CERT (PEM) and the params APPLE_PASS_TYPE_ID, APPLE_TEAM_ID.
 * Until those are set, walletPass answers "not set up" and the app hides the button.
 */
import { createHash, createHmac, createSign, timingSafeEqual } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import forge from 'node-forge';
import { zip } from '../lib/zip';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { defineSecret, defineString } from 'firebase-functions/params';
import { z } from 'zod';
import { db } from '../lib/core';
import { requireUser } from '../lib/guards';
import { rateLimit } from '../lib/rateLimit';
import { parse } from '../lib/validate';

const GOOGLE_WALLET_KEY = defineSecret('GOOGLE_WALLET_KEY');
const GOOGLE_WALLET_ISSUER_ID = defineString('GOOGLE_WALLET_ISSUER_ID', { default: '' });
const APPLE_PASS_CERT = defineSecret('APPLE_PASS_CERT');
const APPLE_PASS_KEY = defineSecret('APPLE_PASS_KEY');
const APPLE_WWDR_CERT = defineSecret('APPLE_WWDR_CERT');
const APPLE_PASS_TYPE_ID = defineString('APPLE_PASS_TYPE_ID', { default: '' });
export const APPLE_TEAM_ID = defineString('APPLE_TEAM_ID', { default: '' });
const PUBLIC_SITE = defineString('PUBLIC_SITE', { default: 'https://the-cookout-92ffe.web.app' });

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
/** A secret's value, or '' when it isn't set (or was set to "unset" so deploys work before you have it). */
const safe = (fn: () => string) => { try { const v = fn(); return v === 'unset' ? '' : v; } catch { return ''; } };

type TicketInfo = { id: string; code: string; title: string; start: string; end: string; venue: string; holder: string; lines: string };

async function loadTicket(uid: string, ticketId: string): Promise<TicketInfo> {
  const t = (await db.doc(`tickets/${ticketId}`).get()).data();
  if (!t || t.userId !== uid) throw new HttpsError('not-found', 'Ticket not found.');
  if (t.refundedAt) throw new HttpsError('failed-precondition', 'This ticket was refunded.');
  const e = (await db.doc(`events/${t.eventId}`).get()).data() ?? {};
  const holder = (await db.doc(`profiles/${uid}`).get()).get('name') ?? 'Guest';
  const lines = ((t.lines ?? []) as { qty: number; name: string }[]).map((l) => `${l.qty} × ${l.name}`).join(', ') || 'RSVP';
  return { id: ticketId, code: t.code, title: e.title ?? 'Cookout', start: e.start ?? new Date().toISOString(), end: e.end ?? new Date().toISOString(), venue: `${e.venue?.name ?? ''}${e.venue?.address ? `, ${e.venue.address}` : ''}`, holder, lines };
}

function googleSaveUrl(t: TicketInfo, keyJson: string, issuer: string) {
  const key = JSON.parse(keyJson) as { client_email: string; private_key: string };
  const classId = `${issuer}.cookout_event_${t.id.replace(/[^A-Za-z0-9_]/g, '_')}`;
  const payload = {
    iss: key.client_email, aud: 'google', typ: 'savetowallet', iat: Math.floor(Date.now() / 1000), origins: [],
    payload: {
      eventTicketClasses: [{
        id: classId, issuerName: 'Cookout', reviewStatus: 'UNDER_REVIEW', hexBackgroundColor: '#D6286F',
        eventName: { defaultValue: { language: 'en-US', value: t.title } },
        venue: { name: { defaultValue: { language: 'en-US', value: t.venue || 'See the Cookout app' } }, address: { defaultValue: { language: 'en-US', value: t.venue || ' ' } } },
        dateTime: { start: t.start, end: t.end },
      }],
      eventTicketObjects: [{
        id: `${issuer}.cookout_ticket_${t.id.replace(/[^A-Za-z0-9_]/g, '_')}`, classId, state: 'ACTIVE',
        ticketHolderName: t.holder, ticketNumber: t.code,
        barcode: { type: 'QR_CODE', value: t.code, alternateText: t.code },
        textModulesData: [{ header: 'Order', body: t.lines, id: 'order' }],
      }],
    },
  };
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = b64url(JSON.stringify(payload));
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(key.private_key);
  return `https://pay.google.com/gp/v/save/${head}.${body}.${b64url(sig)}`;
}

/** A link token for /api/pass: ticket id + expiry, signed so nobody can fetch someone else's pass. */
const linkKey = () => createHash('sha256').update(APPLE_PASS_KEY.value()).digest();
const signLink = (ticketId: string, uid: string, exp: number) => {
  const raw = `${ticketId}.${uid}.${exp}`;
  return `${b64url(raw)}.${b64url(createHmac('sha256', linkKey()).update(raw).digest())}`;
};
function readLink(token: string) {
  const [a, b] = token.split('.');
  if (!a || !b) return null;
  const raw = Buffer.from(a.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString();
  const want = createHmac('sha256', linkKey()).update(raw).digest();
  const got = Buffer.from(b.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const [ticketId, uid, exp] = raw.split('.');
  if (!ticketId || !uid || Number(exp) < Date.now()) return null;
  return { ticketId, uid };
}

const appleReady = () => !!(APPLE_PASS_TYPE_ID.value() && APPLE_TEAM_ID.value() && safe(() => APPLE_PASS_CERT.value()) && safe(() => APPLE_PASS_KEY.value()) && safe(() => APPLE_WWDR_CERT.value()));
const googleReady = () => !!(GOOGLE_WALLET_ISSUER_ID.value() && safe(() => GOOGLE_WALLET_KEY.value()));

export const walletPass = onCall({ cors: false, secrets: [GOOGLE_WALLET_KEY, APPLE_PASS_CERT, APPLE_PASS_KEY, APPLE_WWDR_CERT] }, async (req) => {
  const c = await requireUser(req);
  await rateLimit(`wallet:${c.uid}`, 30, 3600);
  const { ticketId, platform } = parse(z.object({ ticketId: z.string().regex(/^[A-Za-z0-9_-]{1,120}$/), platform: z.enum(['google', 'apple']) }).strict(), req.data);
  if (platform === 'google') {
    if (!googleReady()) throw new HttpsError('unavailable', 'Google Wallet isn’t set up yet.');
    return { url: googleSaveUrl(await loadTicket(c.uid, ticketId), GOOGLE_WALLET_KEY.value(), GOOGLE_WALLET_ISSUER_ID.value()) };
  }
  if (!appleReady()) throw new HttpsError('unavailable', 'Apple Wallet isn’t set up yet.');
  await loadTicket(c.uid, ticketId);
  return { url: `${PUBLIC_SITE.value()}/api/pass?t=${signLink(ticketId, c.uid, Date.now() + 10 * 60_000)}` };
});

// ---------- .pkpass building (zip + PKCS#7 signature), no third-party pass library ----------
function png(size: number, rgb: [number, number, number]) {
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set(rgb, 1 + x * 3);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function pkpass(t: TicketInfo) {
  const pass = {
    formatVersion: 1, passTypeIdentifier: APPLE_PASS_TYPE_ID.value(), teamIdentifier: APPLE_TEAM_ID.value(), serialNumber: t.id,
    organizationName: 'Cookout', description: `Ticket for ${t.title}`, backgroundColor: 'rgb(214,40,111)', foregroundColor: 'rgb(255,255,255)', labelColor: 'rgb(255,231,244)',
    relevantDate: t.start, expirationDate: t.end,
    barcodes: [{ format: 'PKBarcodeFormatQR', message: t.code, messageEncoding: 'iso-8859-1', altText: t.code }],
    eventTicket: {
      primaryFields: [{ key: 'event', label: 'EVENT', value: t.title }],
      secondaryFields: [{ key: 'when', label: 'WHEN', value: t.start, dateStyle: 'PKDateStyleMedium', timeStyle: 'PKDateStyleShort' }],
      auxiliaryFields: [{ key: 'order', label: 'ORDER', value: t.lines }],
      backFields: [{ key: 'venue', label: 'Where', value: t.venue || 'See the Cookout app' }, { key: 'holder', label: 'Name', value: t.holder }],
    },
  };
  const files: Record<string, Buffer> = { 'pass.json': Buffer.from(JSON.stringify(pass)), 'icon.png': png(29, [214, 40, 111]), 'icon@2x.png': png(58, [214, 40, 111]) };
  const manifest = Object.fromEntries(Object.entries(files).map(([k, v]) => [k, createHash('sha1').update(v).digest('hex')]));
  files['manifest.json'] = Buffer.from(JSON.stringify(manifest));
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(files['manifest.json'].toString('binary'));
  const cert = forge.pki.certificateFromPem(APPLE_PASS_CERT.value());
  p7.addCertificate(cert);
  p7.addCertificate(forge.pki.certificateFromPem(APPLE_WWDR_CERT.value()));
  p7.addSigner({
    key: forge.pki.privateKeyFromPem(APPLE_PASS_KEY.value()), certificate: cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [{ type: forge.pki.oids.contentType, value: forge.pki.oids.data }, { type: forge.pki.oids.messageDigest }, { type: forge.pki.oids.signingTime, value: new Date().toISOString() }],
  });
  p7.sign({ detached: true });
  files.signature = Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary');
  return zip(files);
}

export const applePass = onRequest({ cors: false, secrets: [APPLE_PASS_CERT, APPLE_PASS_KEY, APPLE_WWDR_CERT] }, async (req, res) => {
  if (!appleReady()) { res.status(503).send('Apple Wallet is not set up.'); return; }
  const link = readLink(String(req.query.t ?? ''));
  if (!link) { res.status(403).send('This link has expired. Open the ticket in Cookout and tap Add to Apple Wallet again.'); return; }
  try {
    const t = await loadTicket(link.uid, link.ticketId);
    res.set('Content-Type', 'application/vnd.apple.pkpass').set('Content-Disposition', `attachment; filename="cookout-${t.code}.pkpass"`).set('Cache-Control', 'no-store');
    res.send(pkpass(t));
  } catch {
    res.status(404).send('Ticket not found.');
  }
});
