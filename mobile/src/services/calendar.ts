/**
 * "Add to calendar" — opens the phone's own calendar sheet pre-filled with the event.
 * Android uses the system calendar intent, so the app needs no calendar permission there.
 */
import { createEventInCalendarAsync } from 'expo-calendar/legacy';

export type CalendarEventInput = { title: string; start: string; end: string; location?: string; notes?: string };

export async function addToCalendar(e: CalendarEventInput): Promise<'saved' | 'canceled' | 'failed'> {
  try {
    const r = await createEventInCalendarAsync({
      title: e.title,
      startDate: new Date(e.start),
      endDate: new Date(e.end),
      location: e.location,
      notes: e.notes,
    });
    return r.action === 'canceled' ? 'canceled' : 'saved';
  } catch {
    return 'failed';
  }
}
