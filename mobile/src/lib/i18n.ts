/**
 * English and Spanish. Strings are keyed by their English text, so any string without a translation
 * simply shows in English. The language follows Settings → Language.
 */
import { useApp } from '@/store/app';

export type Lang = 'en' | 'es';

const ES: Record<string, string> = {
  // Tabs
  Discover: 'Descubrir', Tickets: 'Boletos', Host: 'Anfitrión', Admin: 'Admin', Inbox: 'Mensajes', You: 'Tú',
  // Discover
  'Tonight for you': 'Esta noche para ti', 'On top this week': 'Destacados de la semana', 'Coming up near you': 'Próximamente cerca de ti',
  'See the map': 'Ver el mapa', 'Trucks out right now': 'Food trucks abiertos ahora', 'Truck out right now': 'Food truck abierto ahora',
  'Trucks out later today': 'Food trucks más tarde hoy', 'See all': 'Ver todo', Less: 'Menos', Flyers: 'Volantes', Board: 'Lista',
  'Plates, trucks, hosts': 'Platos, trucks, anfitriones', 'near you': 'cerca de ti', Free: 'Gratis',
  'A friend is going': 'Va un amigo', 'You follow the host': 'Sigues al anfitrión', 'You saved it': 'Lo guardaste', 'Close by': 'Muy cerca', 'Last call deal': 'Oferta de última hora',
  // Event
  'Get plates & tickets': 'Comprar platos y boletos', 'Get more plates': 'Comprar más platos', 'Manage event': 'Administrar evento',
  'Menu & prices': 'Menú y precios', 'incl. fees': 'con cargos', 'Prices include the $2.50 service fee. What you see is what you pay.': 'Los precios incluyen el cargo de servicio de $2.50. Lo que ves es lo que pagas.',
  'Invite friends': 'Invitar amigos', 'Order with a group': 'Pedir en grupo', Directions: 'Cómo llegar', Calendar: 'Calendario',
  'Questions & comments': 'Preguntas y comentarios', 'Ask the host or say something': 'Pregunta al anfitrión o comenta', Send: 'Enviar', 'Photo album': 'Álbum de fotos',
  'This event was cancelled': 'Este evento fue cancelado', 'This event has ended': 'Este evento terminó', 'Rate this event': 'Califica este evento',
  // Checkout
  Checkout: 'Pagar', Pay: 'Pagar', Subtotal: 'Subtotal', Total: 'Total', 'Pick at least one': 'Elige al menos uno', 'Pickup time': 'Hora de recogida',
  'Add a donation': 'Agrega una donación', None: 'Nada', 'Use my free plate': 'Usar mi plato gratis', 'Loyalty reward': 'Premio de lealtad',
  'Bring-a-friend credit': 'Crédito por invitar', 'Secure card payment by Stripe. Apple Pay & Google Pay supported.': 'Pago seguro con tarjeta por Stripe. Acepta Apple Pay y Google Pay.',
  // Ticket
  'Your ticket': 'Tu boleto', 'Show this at the door': 'Muestra esto en la entrada', 'Tap the ticket to flip it': 'Toca el boleto para voltearlo',
  'Show details': 'Ver detalles', 'Show QR code': 'Ver código QR', 'Ready for pickup': 'Listo para recoger', 'Being made': 'Preparándose', 'Picked up': 'Recogido',
  // Settings
  Settings: 'Ajustes', Language: 'Idioma', 'Edit profile': 'Editar perfil', Messages: 'Mensajes', 'Event changes': 'Cambios en eventos',
  'New events nearby': 'Eventos nuevos cerca', 'Requests & RSVPs': 'Solicitudes y RSVPs', 'Text reminders': 'Recordatorios por texto',
  'Sign out': 'Cerrar sesión', 'Delete account': 'Eliminar cuenta', 'Help & support': 'Ayuda y soporte', 'Terms & privacy': 'Términos y privacidad',
  'Blocked people': 'Personas bloqueadas', 'Replay the app tour': 'Ver el recorrido otra vez',
  // You tab
  Friends: 'Amigos', 'Invite friends, get free fees': 'Invita amigos y no pagues cargos', 'Catering requests': 'Pedidos de catering', Neighborhoods: 'Vecindarios',
};

export function translate(text: string, lang: Lang | undefined) {
  return lang === 'es' ? ES[text] ?? text : text;
}

/** In a component: `const t = useT(); t('Discover')`. */
export function useT() {
  const lang = useApp((s) => s.users.find((u) => u.id === s.meId)?.lang);
  return (text: string) => translate(text, lang);
}
