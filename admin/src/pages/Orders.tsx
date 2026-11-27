import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Confirm, Copy, Drawer, Empty, OrderBadge, Tabs } from '@/components/ui';
import { actions } from '@/data/actions';
import { isStuckOrder, memberName, useData } from '@/data/store';
import { ago, money, when } from '@/lib/format';
import type { Order } from '@/lib/types';

type Tab = 'stuck' | 'all' | 'refunded' | 'failed';

export function Orders() {
  const [params, setParams] = useSearchParams();
  const orders = useData((d) => d.orders);
  const [q, setQ] = useState('');
  const tab = (params.get('tab') as Tab) ?? (orders.some(isStuckOrder) ? 'stuck' : 'all');
  const stuck = orders.filter(isStuckOrder);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return orders
      .filter((o) => tab === 'all' || (tab === 'stuck' ? isStuckOrder(o) : tab === 'refunded' ? o.status === 'refunded' : ['failed', 'canceled', 'abandoned'].includes(o.status)))
      .filter((o) => !t || `${o.id} ${o.eventTitle} ${memberName(o.uid)}`.toLowerCase().includes(t))
      .slice(0, 300);
  }, [orders, tab, q]);
  const open = orders.find((o) => o.id === params.get('id'));
  const setTab = (t: Tab) => setParams({ tab: t });

  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Payments</div><h1 className="title">Orders</h1></div>
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search order, buyer or event" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
      </div>
      <div className="row wrap" style={{ marginBottom: 14 }}>
        <Tabs value={tab} onChange={setTab} items={[
          { key: 'stuck', label: 'Stuck', n: stuck.length }, { key: 'all', label: 'All', n: orders.length },
          { key: 'refunded', label: 'Refunded', n: orders.filter((o) => o.status === 'refunded').length }, { key: 'failed', label: 'Failed & closed' },
        ]} />
        {tab === 'stuck' && stuck.length > 0 && <div className="small muted">Paid (or still waiting) but no ticket went out. Both fixes check Stripe first, so nothing happens twice.</div>}
      </div>
      <div className="card table-wrap">
        {list.length === 0 ? <Empty title={tab === 'stuck' ? 'Nothing stuck' : 'No orders'} body={tab === 'stuck' ? 'Every paid order has its tickets. Nice.' : undefined} /> : (
          <table className="t">
            <thead><tr><th>Buyer</th><th>Event</th><th className="num">Amount</th><th>Status</th><th>When</th><th>Payment ID</th></tr></thead>
            <tbody>
              {list.map((o) => (
                <tr key={o.id} className={open?.id === o.id ? 'sel' : ''} onClick={() => setParams({ tab, id: o.id })}>
                  <td style={{ fontWeight: 600 }}>{memberName(o.uid)}</td>
                  <td><div className="ellipsis" style={{ maxWidth: 260 }}>{o.eventTitle}</div><div className="small muted">{o.kind === 'boost' ? `Boost · ${o.count} days` : `${o.count} item${o.count === 1 ? '' : 's'}`}</div></td>
                  <td className="num" style={{ fontWeight: 600 }}>{money(o.amountCents)}</td>
                  <td><OrderBadge s={o.status} stuck={isStuckOrder(o)} /></td>
                  <td className="muted">{ago(o.createdAt)}</td>
                  <td><span className="mono muted">{o.id.slice(0, 16)}…</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <OrderDrawer o={open} onClose={() => setParams({ tab })} />
    </>
  );
}

function OrderDrawer({ o, onClose }: { o?: Order; onClose: () => void }) {
  const ticket = useData((d) => (o ? d.tickets.find((t) => t.id === `pi_${o.id}`) : undefined));
  const [dlg, setDlg] = useState<null | 'sync' | 'refund'>(null);
  const [reason, setReason] = useState('');
  if (!o) return null;
  const stuck = isStuckOrder(o);
  const canRefund = ['paid', 'fulfilled', 'pending'].includes(o.status) && !ticket?.refundedAt;
  const steps = [
    { label: 'Checkout started', at: o.createdAt, done: true },
    { label: 'Card charged', at: o.paidAt, done: ['paid', 'fulfilled', 'refunded'].includes(o.status) },
    { label: 'Ticket issued', at: o.status === 'fulfilled' ? o.updatedAt : undefined, done: o.status === 'fulfilled' || !!ticket },
    ...(o.status === 'refunded' ? [{ label: `Refunded${o.refundReason ? ` — ${o.refundReason}` : ''}`, at: o.updatedAt, done: true }] : []),
    ...(['failed', 'canceled', 'abandoned'].includes(o.status) ? [{ label: o.note ?? 'Payment didn’t go through', at: o.updatedAt, done: true }] : []),
  ];
  return (
    <>
      <Drawer open onClose={onClose} title={`${money(o.amountCents)} · ${memberName(o.uid)}`} sub={o.eventTitle}
        foot={<>
          {stuck && <button className="btn primary" onClick={() => setDlg('sync')}><Icon name="ticket" size={16} />Check Stripe & issue tickets</button>}
          {canRefund && <button className="btn" onClick={() => setDlg('refund')}><Icon name="refund" size={16} />Refund in full</button>}
          <a className="btn ghost right" href={`https://dashboard.stripe.com/payments/${o.id}`} target="_blank" rel="noreferrer noopener">Open in Stripe<Icon name="ext" size={15} /></a>
        </>}>
        <div className="row"><OrderBadge s={o.status} stuck={stuck} />{stuck && <span className="small muted">Stuck for {ago(o.createdAt).replace(' ago', '')}</span>}</div>
        {stuck && <div className="notice"><Icon name="alert" /><div><b>Paid, but no ticket went out.</b> “Check Stripe” asks Stripe what happened. If the money came in, the tickets are issued; if not, the order is closed. It can’t create a second ticket.</div></div>}
        <div className="card pad">
          <dl className="kv">
            <dt>Buyer</dt><dd>{memberName(o.uid)}</dd>
            <dt>Event</dt><dd>{o.eventTitle}</dd>
            <dt>What</dt><dd>{o.kind === 'boost' ? `Featured boost · ${o.count} days` : `${o.count} plate${o.count === 1 ? '' : 's'} / ticket${o.count === 1 ? '' : 's'}`}</dd>
            <dt>Amount</dt><dd><b>{money(o.amountCents)}</b></dd>
            <dt>Started</dt><dd>{when(o.createdAt)}</dd>
            <dt>Payment ID</dt><dd className="row" style={{ gap: 4 }}><span className="mono ellipsis">{o.id}</span><Copy text={o.id} /></dd>
            {ticket && <><dt>Ticket code</dt><dd className="mono">{ticket.code}{ticket.checkedInAt ? ' · checked in' : ''}</dd></>}
          </dl>
        </div>
        <div className="card pad">
          <h3 style={{ marginBottom: 6 }}>Timeline</h3>
          <div className="timeline">
            {steps.map((s) => (
              <div key={s.label} className="tl" style={{ gridTemplateColumns: '34px 1fr auto' }}>
                <span className="dot" style={{ background: s.done ? 'var(--ok-bg)' : 'var(--surface-2)', color: s.done ? 'var(--ok)' : 'var(--muted)' }}><Icon name={s.done ? 'check' : 'clock'} size={15} /></span>
                <span style={{ fontWeight: s.done ? 600 : 400, color: s.done ? undefined : 'var(--muted)' }}>{s.label}</span>
                <span className="small muted">{s.at ? ago(s.at) : '—'}</span>
              </div>
            ))}
          </div>
        </div>
      </Drawer>
      <Confirm open={dlg === 'sync'} title="Check Stripe and issue tickets?" confirmLabel="Check & issue" onClose={() => setDlg(null)} onConfirm={() => actions.syncOrder(o.id)}
        body="If Stripe confirms the payment, the buyer gets their QR code and a notification. If they were never charged, the order is closed." />
      <Confirm open={dlg === 'refund'} title={`Refund ${money(o.amountCents)}?`} tone="danger" confirmLabel="Refund in full" typeToConfirm="REFUND"
        disabled={reason.trim().length < 3} onClose={() => { setDlg(null); setReason(''); }} onConfirm={() => actions.refundOrder(o.id, reason.trim())}
        body={<>The buyer gets the full amount back and their ticket stops working. This can’t be undone.{ticket?.checkedInAt && <><br /><b>They already checked in at the door.</b></>}</>}>
        <div className="field"><label className="label" htmlFor="rr">Reason (kept in the activity log)</label>
          <input id="rr" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Ran out of plates" maxLength={200} /></div>
      </Confirm>
    </>
  );
}
