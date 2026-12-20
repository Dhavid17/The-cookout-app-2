import { z } from 'zod';
import { HttpsError } from 'firebase-functions/v2/https';

/** Strip HTML tags, control characters and zero-width characters; collapse whitespace. Output is plain text. */
export function clean(s: string, max: number) {
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2028\u2029\uFEFF]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

export const text = (min: number, max: number) => z.string().transform((s) => clean(s, max)).pipe(z.string().min(min).max(max));
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'Invalid id');
export const isoDate = z.string().datetime({ offset: true }).or(z.string().datetime());
export const httpsUrl = z.string().url().max(1000).refine((u) => u.startsWith('https://firebasestorage.googleapis.com/'), 'Uploads must come from app storage');

export const CATEGORIES = ['Food', 'Music', 'Sports', 'Fundraiser', 'Food Truck', 'Community', 'Church'] as const;
export const MOTIFS = ['sun', 'flame', 'stripes', 'dots', 'wave', 'checker'] as const;

/** The nine major food allergens (FALCPA + sesame). */
export const ALLERGENS = ['milk', 'eggs', 'fish', 'shellfish', 'tree-nuts', 'peanuts', 'wheat', 'soy', 'sesame'] as const;

export const DIET_TAGS = ['vegan', 'vegetarian', 'halal', 'gluten-free', 'dairy-free', 'nut-free', 'spicy'] as const;

export const saleItem = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  name: text(1, 60),
  description: text(0, 140).optional(),
  kind: z.enum(['plate', 'ticket']),
  price: z.number().min(0.5).max(500).multipleOf(0.01),
  qty: z.number().int().min(1).max(10000),
  tags: z.array(z.enum(DIET_TAGS)).max(DIET_TAGS.length).optional(),
  allergens: text(0, 80).optional(),
  allergenTags: z.array(z.enum(ALLERGENS)).max(ALLERGENS.length).optional(),
});

/** A pickup window. `taken` is never accepted from the client — the server keeps it. */
export const pickupSlot = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
  start: isoDate,
  capacity: z.number().int().min(1).max(1000),
});

export const eventInput = z.object({
  id: id.optional(),
  title: text(3, 40),
  tagline: text(0, 50).optional(),
  category: z.enum(CATEGORIES),
  description: text(20, 800),
  start: isoDate,
  end: isoDate,
  venue: z.object({ name: text(1, 80), address: text(5, 160), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
  /** Neighborhood shown on the event and used for area pages. Defaults to the host's area. */
  area: text(2, 40).optional(),
  capacity: z.number().int().min(1).max(100000),
  items: z.array(saleItem).max(10),
  isFree: z.boolean(),
  isPrivate: z.boolean(),
  donations: z.boolean(),
  flyer: z.object({ palette: z.number().int().min(0).max(6), motif: z.enum(MOTIFS) }),
  coverUri: httpsUrl.optional(),
  videoUri: httpsUrl.optional(),
  pickupSlots: z.array(pickupSlot).max(48).optional(),
  submit: z.boolean(),
}).strict();

const FIELD_LABELS: Record<string, string> = {
  title: 'event name (3–40 characters)', tagline: 'tagline', description: 'description (at least 20 characters)', start: 'start time', end: 'end time',
  venue: 'venue name and street address', capacity: 'capacity', items: 'plates and tickets (name, price and quantity)', flyer: 'flyer colors',
  coverUri: 'cover photo', videoUri: 'video', pickupSlots: 'pickup times', note: 'note', text: 'message', rating: 'rating',
  form: 'volunteer form', businessName: 'business name (2–50 characters)', bio: 'about your business (at least 20 characters)', area: 'area you serve', photos: 'photos', instagram: 'Instagram handle', website: 'website', priceFrom: 'starting price', budget: 'budget',
};

/** Parse callable input or throw a clean `invalid-argument` (never echo raw input back). */
export function parse<T extends z.ZodTypeAny>(schema: T, data: unknown): z.infer<T> {
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0];
    const label = FIELD_LABELS[String(first.path[0] ?? '')];
    // Plain sentence for known form fields; never echo raw input back.
    throw new HttpsError('invalid-argument', label ? `Please check the ${label} and try again.` : `${first.path.join('.') || 'input'}: ${first.message}`);
  }
  return r.data;
}

// ---------- volunteers & professionals (keep in step with mobile/src/data/types.ts) ----------
export const VOLUNTEER_SKILLS = ['Cooking & food prep', 'Serving', 'Setup & teardown', 'Cleanup', 'Greeting & check-in', 'Kids area', 'Parking & traffic', 'First aid', 'Education', 'Awareness', 'Photos & social media', 'Sound & music'] as const;
export const VOLUNTEER_AREAS = ['Food', 'Hospitality', 'Logistics', 'Kids & family', 'Health & safety', 'Media'] as const;
export const PRO_CATEGORIES = ['DJ', 'Event planner', 'Caterer', 'Photographer', 'Videographer', 'MC / Host', 'Live band', 'Decor & rentals', 'Bartender', 'Security', 'Makeup artist', 'Sound & lighting'] as const;

const phone = z.string().regex(/^[+0-9 ()-]{7,20}$/, 'Enter a phone number');
export const volunteerForm = z.object({
  name: text(2, 60),
  email: z.string().email().max(120),
  phone,
  city: text(1, 60),
  state: text(0, 40).optional(),
  gender: z.enum(['female', 'male', 'other', 'prefer-not']).optional(),
  emergencyName: text(2, 60),
  emergencyRelation: text(2, 30),
  emergencyPhone: phone,
  volunteeredBefore: z.boolean(),
  experienceNote: text(0, 300).optional(),
  areas: z.array(z.enum(VOLUNTEER_AREAS)).max(VOLUNTEER_AREAS.length),
  level: z.enum(['beginner', 'experienced']),
  preferredRole: z.enum(['volunteer', 'lead']),
  skills: z.array(z.enum(VOLUNTEER_SKILLS)).max(VOLUNTEER_SKILLS.length),
}).strict();

export const proInput = z.object({
  businessName: text(2, 50),
  category: z.enum(PRO_CATEGORIES),
  tagline: text(0, 70),
  bio: text(20, 800),
  area: text(2, 80),
  priceFrom: z.number().min(0).max(100000),
  priceUnit: z.enum(['event', 'hour']),
  yearsExperience: z.number().int().min(0).max(60),
  photos: z.array(httpsUrl).max(8),
  instagram: z.string().regex(/^@?[A-Za-z0-9._]{1,30}$/, 'Instagram handle').optional(),
  website: z.string().url().max(200).refine((u) => u.startsWith('https://'), 'Website must start with https://').optional(),
  listed: z.boolean(),
}).strict();
