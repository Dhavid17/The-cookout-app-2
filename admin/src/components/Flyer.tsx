import type { AdminEvent } from '@/lib/types';

export const PALETTES = [
  { bg: '#F5267F', ink: '#FFF4F8', accent: '#FF5C46' }, { bg: '#F0A928', ink: '#1B1410', accent: '#B83A1C' },
  { bg: '#3F5E3F', ink: '#F4ECDF', accent: '#F0A928' }, { bg: '#1B1410', ink: '#F4ECDF', accent: '#F5267F' },
  { bg: '#2F5D7C', ink: '#FFF4E2', accent: '#F0A928' }, { bg: '#6B2E4A', ink: '#FCE7D6', accent: '#F0A928' },
  { bg: '#F4ECDF', ink: '#1B1410', accent: '#F5267F' }, { bg: '#FF5C46', ink: '#FFF6EE', accent: '#1B1410' },
];

const pattern = (motif: string, accent: string) => {
  switch (motif) {
    case 'stripes': return `repeating-linear-gradient(135deg, ${accent}55 0 14px, transparent 14px 34px)`;
    case 'dots': return `radial-gradient(${accent}88 2.5px, transparent 3px) 0 0/22px 22px`;
    case 'checker': return `conic-gradient(${accent}44 25%, transparent 0 50%, ${accent}44 0 75%, transparent 0) 0 0/36px 36px`;
    case 'wave': return `radial-gradient(120% 60% at 50% 110%, ${accent}aa 40%, transparent 41%), radial-gradient(120% 60% at 50% 130%, ${accent}66 50%, transparent 51%)`;
    case 'flame': return `radial-gradient(80% 60% at 50% 100%, ${accent} 0, transparent 70%)`;
    default: return `radial-gradient(circle at 75% 28%, ${accent} 0 22%, transparent 22.5%)`;
  }
};

/** The flyer exactly as guests will see it in the app (cover photo if the host added one). */
export function Flyer({ e, compact }: { e: AdminEvent; compact?: boolean }) {
  const p = PALETTES[(e.flyer?.palette ?? 0) % PALETTES.length];
  const d = new Date(e.start);
  return (
    <div className="flyer" style={{ background: e.coverUri ? `linear-gradient(180deg, transparent 35%, rgba(0,0,0,.75)), url(${e.coverUri}) center/cover` : `${pattern(e.flyer?.motif ?? 'sun', p.accent)}, ${p.bg}`, color: e.coverUri ? '#fff' : p.ink, ...(compact ? { aspectRatio: '1', borderRadius: 12, padding: 8, boxShadow: 'none' } : {}) }}>
      {!compact && <div className="date">{d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}<b>{d.getDate()}</b></div>}
      {!compact && (
        <>
          <div className="ft">{e.title}</div>
          {e.tagline && <div style={{ fontWeight: 500, marginTop: 6, opacity: 0.9 }}>{e.tagline}</div>}
          <div style={{ marginTop: 10, fontSize: 12, fontWeight: 600, letterSpacing: 1, textTransform: 'uppercase', opacity: 0.85 }}>{e.category} · {e.isFree ? 'Free' : `From $${Math.min(...e.items.map((i) => i.price), 999)}`}</div>
        </>
      )}
    </div>
  );
}
