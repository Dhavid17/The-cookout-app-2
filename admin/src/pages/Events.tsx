import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Flyer } from '@/components/Flyer';
import { Confirm, Drawer, Empty, EventBadge, Tabs } from '@/components/ui';
import { actions } from '@/data/actions';
import { hostLabel, useData } from '@/data/store';
import { ago, dollars, money, time, when } from '@/lib/format';
import type { AdminEvent } from '@/lib/types';

type Tab = 'live' | 'pending' | 'changes' | 'ended' | 'closed' | 'all';
const ended = (e: AdminEvent) => +new Date(e.end) < Date.now();

export function Events() {
  const [params, setParams] = useSearchParams();
  const events = useData((d) => d.events);
  const tickets = useData((d) => d.tickets);
  const [q, setQ] = useState('');
  const tab = (params.get('tab') as Tab) ?? 'live';
  const groups: Record<Tab, (e: AdminEvent) => boolean> = {
    live: (e) => e.status === 'approved' && !ended(e), pending: (e) => e.status === 'pending', changes: (e) => e.status === 'changes',
    ended: (e) => e.status === 'approved' && ended(e), closed: (e) => e.status === 'rejected' || e.status === 'cancelled', all: () => true,
  };
  const sales = useMemo(() => {
    const m = new Map<string, { cents: number; n: number }>();
    for (const t of tickets) { if (t.kind !== 'paid' || t.refundedAt) continue; const r = m.get(t.eventId) ?? { cents: 0, n: 0 }; r.cents += Math.round(t.total * 100); r.n++; m.set(t.eventId, r); }
    return m;
  }, [tickets]);
  const list = events.filter(groups[tab]).filter((e) => !q.trim() || `${e.title} ${hostLabel(e.hostId)} ${e.venue.address} ${e.category}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => (tab === 'live' ? +new Date(a.start) - +new Date(b.start) : +new Date(b.updatedAt) - +new Date(a.updatedAt)));
  const open = events.find((e) => e.id === params.get('id'));

  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Every flyer on the app</div><h1 className="title">Events</h1></div>
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search event, host or address" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events" />
      </div>
      <div style={{ marginBottom: 14 }}>
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} items={(['live', 'pending', 'changes', 'ended', 'closed', 'all'] as Tab[]).map((k) => ({
          key: k, label: { live: 'Live & upcoming', pending: 'Waiting', changes: 'Changes asked', ended: 'Ended', closed: 'Rejected & cancelled', all: 'All' }[k], n: events.filter(groups[k]).length,
        }))} />
      </div>
      <div className="card table-wrap">
        {list.length === 0 ? <Empty title="Nothing here" icon="calendar" /> : (
          <table className="t">
            <thead><tr><th>Event</th><th>Host</th><th>When</th><th>Status</th><th className="num">Sold</th><th className="num">Sales</th></tr></thead>
            <tbody>
              {list.map((e) => {
                const s = sales.get(e.id);
                return (
                  <tr key={e.id} className={open?.id === e.id ? 'sel' : ''} onClick={() => setParams({ tab, id: e.id })}>
                    <td><div className="row"><div style={{ width: 40, flex: 'none' }}><Flyer e={e} compact /></div><div style={{ minWidth: 0 }}><div className="ellipsis" style={{ fontWeight: 600, maxWidth: 280 }}>{e.title}</div><div className="small muted">{e.category}{e.isPrivate ? ' · Private' : ''}{e.featuredUntil && +new Date(e.featuredUntil) > Date.now() ? ' · Featured' : ''}</div></div></div></td>
                    <td className="ellipsis" style={{ maxWidth: 200 }}>{hostLabel(e.hostId)}</td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}>{when(e.start)}</td>
                    <td><EventBadge s={e.status} ended={ended(e)} /></td>
                    <td className="num">{e.isFree ? `${e.rsvps.length} RSVP` : e.items.reduce((a, i) => a + i.sold, 0)}</td>
                    <td className="num" style={{ fontWeight: 600 }}>{s ? money(s.cents) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {open && <EventDrawer e={open} onClose={() => setParams({ tab })} />}
    </>
  );
}

function EventDrawer({ e, onClose }: { e: AdminEvent; onClose: () => void }) {
  const tickets = useData((d) => d.tickets.filter((t) => t.eventId === e.id));
  const reports = useData((d) => d.reports.filter((r) => r.targetType === 'event' && r.targetId === e.id));
  const [dlg, setDlg] = useState(false);
  const [reason, setReason] = useState('');
  const [refund, setRefund] = useState(true);
  const paid = tickets.filter((t) => t.kind === 'paid' && !t.refundedAt);
  const checked = tickets.filter((t) => t.checkedInAt).length;
  const sales = paid.reduce((a, t) => a + Math.round(t.total * 100), 0);
  return (
    <>
      <Drawer open onClose={onClose} title={e.title} sub={`${hostLabel(e.hostId)} · updated ${ago(e.updatedAt)}`}
        foot={<>
          {e.status === 'pending' && <Link className="btn primary" to={`/review?id=${e.id}`}>Open in review desk<Icon name="arrow" size={15} /></Link>}
          {e.status === 'approved' && !ended(e) && <button className="btn danger" onClick={() => setDlg(true)}><Icon name="ban" size={16} />Take down</button>}
          <Link className="btn ghost right" to={`/people?id=${e.hostId}`}>View host</Link>
        </>}>
        <div className="row"><EventBadge s={e.status} ended={ended(e)} />{reports.length > 0 && <span className="badge bad">{reports.length} report{reports.length > 1 ? 's' : ''}</span>}</div>
        {e.adminNote && <div className="notice info"><Icon name="edit" /><div><b>Note to host:</b> {e.adminNote}</div></div>}
        <div className="grid" style={{ gridTemplateColumns: '160px 1fr', gap: 16 }}>
          <Flyer e={e} />
          <div className="grid g2" style={{ gap: 10, alignContent: 'start' }}>
            <div className="card stat" style={{ padding: 12 }}><div className="k">Sales</div><div className="v" style={{ fontSize: 28 }}>{money(sales)}</div></div>
            <div className="card stat" style={{ padding: 12 }}><div className="k">Orders</div><div className="v" style={{ fontSize: 28 }}>{paid.length}</div></div>
            <div className="card stat" style={{ padding: 12 }}><div className="k">{e.isFree ? 'RSVPs' : 'Checked in'}</div><div className="v" style={{ fontSize: 28 }}>{e.isFree ? e.rsvps.length : checked}</div></div>
            <div className="card stat" style={{ padding: 12 }}><div className="k">Capacity</div><div className="v" style={{ fontSize: 28 }}>{e.capacity}</div></div>
          </div>
        </div>
        <div className="card pad">
          <dl className="kv">
            <dt>When</dt><dd>{when(e.start)} – {time(e.end)}</dd>
            <dt>Where</dt><dd>{e.venue.name}<div className="small muted">{e.venue.address}</div></dd>
            <dt>Menu</dt><dd>{e.isFree ? 'Free' : e.items.map((i) => <div key={i.id}>{i.name} — {dollars(i.price)} · {i.sold}/{i.qty} sold</div>)}</dd>
          </dl>
        </div>
        {e.description && <div className="card pad" style={{ whiteSpace: 'pre-wrap' }}>{e.description}</div>}
      </Drawer>
      <Confirm open={dlg} title="Take this event down?" tone="danger" confirmLabel="Take down" typeToConfirm="REMOVE" disabled={reason.trim().length < 5}
        onClose={() => setDlg(false)} onConfirm={() => actions.takeDown(e.id, reason.trim(), refund)}
        body="It disappears from the app straight away. Everyone with a ticket or RSVP is told it’s cancelled, and the host sees your reason.">
        <div className="field"><label className="label" htmlFor="why">Reason the host will see</label><textarea id="why" className="textarea" style={{ minHeight: 70 }} value={reason} onChange={(ev) => setReason(ev.target.value)} maxLength={300} placeholder="e.g. Reported as unsafe — the venue isn’t real." /></div>
        <label className="check"><input type="checkbox" checked={refund} onChange={(ev) => setRefund(ev.target.checked)} />Refund every paid order ({paid.length} · {money(sales)})</label>
      </Confirm>
    </>
  );
}
