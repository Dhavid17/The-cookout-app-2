/**
 * English and Spanish. Strings are keyed by their English text, so anything without a translation
 * shows in English. The shared building blocks (Txt, Button, Field, ListRow, Header, Empty, Chip, Pill,
 * Segmented, sheets and toasts) translate their text automatically, so every screen follows
 * Settings → Language. Keys with {placeholders} match text that has numbers or names in it.
 */
import { createWithEqualityFn } from 'zustand/traditional';
import { useApp } from '@/store/app';
import ES_FILE from './es.json';

export type Lang = 'en' | 'es';

const EXTRA: Record<string, string> = {
  // Tabs and headings used across the app
  Discover: 'Descubrir', Tickets: 'Boletos', You: 'Tú',
  'Tonight for you': 'Esta noche para ti', 'On top this week': 'Destacados de la semana', 'Coming up near you': 'Próximamente cerca de ti',
  'See the map': 'Ver el mapa', 'Trucks out right now': 'Food trucks abiertos ahora', 'Truck out right now': 'Food truck abierto ahora',
  'Trucks out later today': 'Food trucks más tarde hoy', 'See all': 'Ver todo', Less: 'Menos', Flyers: 'Volantes', Board: 'Lista',
  'Plates, trucks, hosts': 'Platos, trucks, anfitriones', 'near you': 'cerca de ti', Free: 'Gratis',
  'A friend is going': 'Va un amigo', 'You follow the host': 'Sigues al anfitrión', 'You saved it': 'Lo guardaste', 'Close by': 'Muy cerca',
  'Get plates & tickets': 'Comprar platos y boletos', 'Get more plates': 'Comprar más platos', 'Menu & prices': 'Menú y precios', 'incl. fees': 'con cargos',
  'Prices include the $2.50 service fee. What you see is what you pay.': 'Los precios incluyen el cargo de servicio de $2.50. Lo que ves es lo que pagas.',
  'Order with a group': 'Pedir en grupo', Directions: 'Cómo llegar', Calendar: 'Calendario',
  'Questions & comments': 'Preguntas y comentarios', 'Ask the host or say something': 'Pregunta al anfitrión o comenta', Send: 'Enviar',
  'This event was cancelled': 'Este evento fue cancelado', 'This event has ended': 'Este evento terminó',
  Checkout: 'Pagar', Pay: 'Pagar', Subtotal: 'Subtotal', Total: 'Total', 'Pick at least one': 'Elige al menos uno', 'Pickup time': 'Hora de recogida',
  'Add a donation': 'Agrega una donación', None: 'Nada', 'Use my free plate': 'Usar mi plato gratis', 'Loyalty reward': 'Premio de lealtad', 'Bring-a-friend credit': 'Crédito por invitar',
  'Your ticket': 'Tu boleto', 'Show this at the door': 'Muestra esto en la entrada', 'Tap the ticket to flip it': 'Toca el boleto para voltearlo',
  'Show details': 'Ver detalles', 'Show QR code': 'Ver código QR', 'Ready for pickup': 'Listo para recoger', 'Being made': 'Preparándose',
  Language: 'Idioma', 'New events nearby': 'Eventos nuevos cerca', 'Replay the app tour': 'Ver el recorrido otra vez',
  'Invite friends, get free fees': 'Invita amigos y no pagues cargos', 'Catering requests': 'Pedidos de catering', Neighborhoods: 'Vecindarios',
  // Text with numbers or names in it
  '{n} left': 'quedan {n}', '{n} going': '{n} van', 'From {p}': 'Desde {p}', 'Pay {p}': 'Pagar {p}', 'Message {who}': 'Escribir a {who}',
  '{n} of {m} left': 'quedan {n} de {m}', 'Follow {a}': 'Seguir {a}', 'Following {a}': 'Siguiendo {a}', '{n} coming up': '{n} próximos',
  'Last call: {n}% off': 'Última llamada: {n}% menos', 'Buy {n}, get one free': 'Compra {n} y llévate uno gratis',
  'Get a swapped plate · from {p}': 'Conseguir un plato cambiado · desde {p}', 'Sent for review. We’ll let you know.': 'Enviado a revisión. Te avisaremos.',
};

const ES: Record<string, string> = { ...(ES_FILE as Record<string, string>), ...EXTRA };
const PATTERNS = Object.entries(ES)
  .filter(([k]) => k.includes('{'))
  .map(([k, v]) => {
    const names: string[] = [];
    const rx = new RegExp(`^${k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, (_, n: string) => { names.push(n); return '(.+?)'; })}$`);
    return { rx, names, v };
  });

export function translate(text: string, lang: Lang | undefined) {
  if (lang !== 'es' || !text) return text;
  const hit = ES[text];
  if (hit) return hit;
  for (const p of PATTERNS) {
    const m = text.match(p.rx);
    if (m) return p.names.reduce((out, n, i) => out.replace(`{${n}}`, m[i + 1]), p.v);
  }
  return text;
}

/** The current language, kept in a tiny store so text components re-render only when it changes. */
export const useLang = createWithEqualityFn<{ lang: Lang }>()(() => ({ lang: 'en' }));
let watching = false;
export function watchLanguage() {
  if (watching) return;
  watching = true;
  const pick = () => (useApp.getState().users.find((u) => u.id === useApp.getState().meId)?.lang ?? 'en') as Lang;
  useLang.setState({ lang: pick() });
  useApp.subscribe(() => { const l = pick(); if (l !== useLang.getState().lang) useLang.setState({ lang: l }); });
}

/** Translate a prop that might be text. */
export function useTx() {
  const lang = useLang((s) => s.lang);
  return <T,>(v: T): T => (typeof v === 'string' ? (translate(v, lang) as T) : v);
}

/** In a component: `const t = useT(); t('Discover')`. */
export function useT() {
  const lang = useLang((s) => s.lang);
  return (text: string) => translate(text, lang);
}

/** Translate React children when they're plain text (including text with numbers mixed in). */
export function trChildren(children: unknown, lang: Lang): unknown {
  if (lang !== 'es') return children;
  if (typeof children === 'string') return translate(children, lang);
  if (Array.isArray(children) && children.length && children.every((c) => typeof c === 'string' || typeof c === 'number')) {
    const joined = children.join('');
    const out = translate(joined, lang);
    return out === joined ? children : out;
  }
  return children;
}
