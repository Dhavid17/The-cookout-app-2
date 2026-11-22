import { randomBytes, randomUUID } from 'node:crypto';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I
/** Unguessable ticket code, e.g. CK-7Q2M-K8PD-X4TR (~80 bits). */
export function ticketCode() {
  const b = randomBytes(16);
  const s = Array.from(b, (x) => ALPHABET[x % ALPHABET.length]).join('');
  return `CK-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}
export const newId = () => randomUUID().replace(/-/g, '').slice(0, 20);
