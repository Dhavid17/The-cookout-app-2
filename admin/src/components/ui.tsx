import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import { useData } from '@/data/store';
import { initials } from '@/lib/format';
import type { EventStatus, OrderStatus } from '@/lib/types';

export function Avatar({ name, uri, size = 34 }: { name: string; uri?: string; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.37 }}>{uri ? <img src={uri} alt="" /> : initials(name)}</span>;
}

const EV: Record<EventStatus, [string, string]> = {
  pending: ['warn', 'Waiting for review'], approved: ['ok', 'Live'], changes: ['info', 'Changes asked'], rejected: ['bad', 'Rejected'], cancelled: ['', 'Cancelled'], draft: ['', 'Draft'],
};
export const EventBadge = ({ s, ended }: { s: EventStatus; ended?: boolean }) =>
  s === 'approved' && ended ? <span className="badge">Ended</span> : <span className={`badge ${EV[s][0]}`}>{EV[s][1]}</span>;

const OR: Record<OrderStatus, [string, string]> = {
  pending: ['warn', 'Waiting on card'], paid: ['bad', 'Paid · no ticket'], fulfilled: ['ok', 'Ticket issued'], refunded: ['info', 'Refunded'],
  failed: ['', 'Card failed'], canceled: ['', 'Canceled'], abandoned: ['', 'Never charged'],
};
export const OrderBadge = ({ s, stuck }: { s: OrderStatus; stuck?: boolean }) =>
  stuck && s === 'pending' ? <span className="badge bad">Stuck · check Stripe</span> : <span className={`badge ${OR[s][0]}`}>{OR[s][1]}</span>;

export function Stars({ n }: { n: number }) {
  return <span className="stars" aria-label={`${n} out of 5 stars`}>{'★'.repeat(n)}<span style={{ opacity: 0.25 }}>{'★'.repeat(5 - n)}</span></span>;
}

export function Empty({ title, body, icon = 'check' }: { title: string; body?: string; icon?: string }) {
  return (
    <div className="empty">
      <div style={{ width: 56, height: 56, borderRadius: 18, display: 'grid', placeItems: 'center', background: 'var(--ok-bg)', color: 'var(--ok)' }}><Icon name={icon} size={26} /></div>
      <div className="big">{title}</div>
      {body && <div>{body}</div>}
    </div>
  );
}

export function Drawer({ open, onClose, title, sub, children, foot }: { open: boolean; onClose: () => void; title: ReactNode; sub?: ReactNode; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true">
        <div className="drawer-head">
          <div className="grow"><h2 className="ellipsis">{title}</h2>{sub && <div className="muted small">{sub}</div>}</div>
          <button className="btn ghost icon" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
        <div className="drawer-body">{children}</div>
        {foot && <div className="drawer-foot">{foot}</div>}
      </aside>
    </>, document.body);
}

/**
 * Confirmation for anything that changes money, access or what members see. `typeToConfirm` makes the person
 * type a word first for actions that can't be undone (refunds, take-downs).
 */
export function Confirm({ open, title, body, confirmLabel, tone = 'primary', onConfirm, onClose, typeToConfirm, children, disabled }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel: string; tone?: 'primary' | 'danger' | 'ok' | 'ink';
  onConfirm: () => Promise<unknown> | void; onClose: () => void; typeToConfirm?: string; children?: ReactNode; disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  useEffect(() => { if (open) { setTyped(''); setBusy(false); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, busy, onClose]);
  if (!open) return null;
  const blocked = disabled || (!!typeToConfirm && typed.trim().toUpperCase() !== typeToConfirm.toUpperCase());
  return createPortal(
    <>
      <div className="scrim" onClick={() => !busy && onClose()} />
      <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <h2 id="confirm-title" style={{ fontSize: 20 }}>{title}</h2>
        {body && <div className="muted" style={{ marginTop: 8 }}>{body}</div>}
        {children && <div className="col" style={{ marginTop: 16 }}>{children}</div>}
        {typeToConfirm && (
          <div className="field" style={{ marginTop: 16 }}>
            <label className="label" htmlFor="ttc">Type {typeToConfirm} to confirm</label>
            <input id="ttc" className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
          </div>
        )}
        <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onClose} disabled={busy}>Cancel</button>
          <button className={`btn ${tone}`} disabled={blocked || busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false); onClose(); }}>
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </>, document.body);
}

export function Toast() {
  const t = useData((s) => s.toast);
  const [shown, setShown] = useState(t);
  useEffect(() => {
    if (!t) return;
    setShown(t);
    const id = setTimeout(() => setShown(null), t.kind === 'error' ? 5000 : 3000);
    return () => clearTimeout(id);
  }, [t]);
  if (!shown) return null;
  return (
    <div key={shown.at} className={`toast ${shown.kind === 'error' ? 'error' : ''}`} role="status" aria-live="polite">
      <Icon name={shown.kind === 'error' ? 'alert' : 'check'} />{shown.text}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { key: T; label: string; n?: number }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((i) => (
        <button key={i.key} role="tab" aria-selected={value === i.key} className={`tab ${value === i.key ? 'on' : ''}`} onClick={() => onChange(i.key)}>
          {i.label}{i.n !== undefined && <span className="n">{i.n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button className="btn ghost sm icon" title="Copy" aria-label="Copy" onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(text).catch(() => undefined); setDone(true); setTimeout(() => setDone(false), 1200); }}>
      <Icon name={done ? 'check' : 'copy'} size={15} />
    </button>
  );
}

/** 30-day bar chart (revenue) with a line overlay (signups). Plain SVG, keyboard and hover friendly. */
export function RevenueChart({ data }: { data: { day: string; revenueCents: number; signups: number; orders: number }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const W = 720; const H = 220; const pad = 28;
  const maxR = Math.max(1, ...data.map((d) => d.revenueCents));
  const maxS = Math.max(1, ...data.map((d) => d.signups));
  const bw = (W - pad * 2) / data.length;
  const y = (v: number, max: number) => H - pad - (v / max) * (H - pad * 2);
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${pad + i * bw + bw / 2},${y(d.signups, maxS)}`).join(' ');
  const h = hover !== null ? data[hover] : null;
  return (
    <div ref={ref} style={{ position: 'relative' }} onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Revenue and new members over the last 30 days">
        <defs><linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F5267F" /><stop offset="1" stopColor="#FF5C46" /></linearGradient></defs>
        {[0.25, 0.5, 0.75, 1].map((f) => <line key={f} x1={pad} x2={W - pad} y1={y(maxR * f, maxR)} y2={y(maxR * f, maxR)} stroke="var(--line)" strokeDasharray="3 5" />)}
        {data.map((d, i) => (
          <g key={d.day} onMouseEnter={() => setHover(i)}>
            <rect x={pad + i * bw} y={pad} width={bw} height={H - pad * 2} fill="transparent" />
            <rect x={pad + i * bw + bw * 0.18} y={y(d.revenueCents, maxR)} width={bw * 0.64} height={Math.max(2, H - pad - y(d.revenueCents, maxR))} rx={Math.min(5, bw * 0.3)}
              fill="url(#bar)" opacity={hover === null || hover === i ? 1 : 0.35} />
          </g>
        ))}
        <path d={line} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" opacity=".75" />
        {data.map((d, i) => (i % 7 === 0 || (i === data.length - 1 && i % 7 > 3)) && <text key={d.day} x={pad + i * bw + bw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="var(--muted)">{new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</text>)}
      </svg>
      {h && hover !== null && (
        <div className="bar-tip" style={{ left: `${((pad + hover * bw + bw / 2) / W) * 100}%`, top: `${(y(h.revenueCents, maxR) / H) * 100}%` }}>
          <b>${(h.revenueCents / 100).toLocaleString()}</b> · {h.orders} orders · {h.signups} new members
        </div>
      )}
      <div className="row small muted" style={{ gap: 16, marginTop: 4 }}>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--grad)' }} />Sales (refunds removed)</span>
        <span className="row" style={{ gap: 6 }}><span style={{ width: 14, height: 2, background: 'var(--ink)' }} />New members</span>
      </div>
    </div>
  );
}

/** Live/demo marker in the header so nobody mistakes sample data for the real thing. */
export function ModePill({ live }: { live: boolean }) {
  return live ? <span className="live-pill">Live data</span> : <span className="demo-pill"><Icon name="eye" size={14} />Sample data</span>;
}
