/** Web: download an .ics file the browser hands to the default calendar app. */
export type CalendarEventInput = { title: string; start: string; end: string; location?: string; notes?: string };

const stamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
// RFC 5545 text escaping; also strips CR/LF so a field can't inject extra calendar lines.
const esc = (s = '') => s.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');

export async function addToCalendar(e: CalendarEventInput): Promise<'saved' | 'canceled' | 'failed'> {
  try {
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Cookout//EN', 'BEGIN:VEVENT',
      `UID:${stamp(e.start)}-${Math.random().toString(36).slice(2)}@thecookout.app`,
      `DTSTAMP:${stamp(new Date().toISOString())}`, `DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`,
      `SUMMARY:${esc(e.title)}`, `LOCATION:${esc(e.location)}`, `DESCRIPTION:${esc(e.notes)}`,
      'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${e.title.replace(/[^\w-]+/g, '-').slice(0, 40) || 'cookout'}.ics`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return 'saved';
  } catch {
    return 'failed';
  }
}
