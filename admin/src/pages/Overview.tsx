import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Avatar, RevenueChart } from '@/components/ui';
import { memberName, useData } from '@/data/store';
import { useSession } from '@/auth/session';
import { ACTIONS, ago, hoursSince, money, num } from '@/lib/format';

export function Overview() {
  const s = useSession();
  const stats = useData((d) => d.stats);
  const audit = useData((d) => d.audit.slice(0, 7));
  const events = useData((d) => d.events);
  const name = s.state === 'ready' ? s.name.split(' ')[0] : '';
  const hour = new Date().getHours();
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  if (!stats) return <div className="grid g4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="skel" style={{ height: 120 }} />)}</div>;
  const q = stats.queue;
  const oldH = hoursSince(q.oldestPendingAt);
  const totalWaiting = q.eventsPending + q.stuckOrders + q.supportOpen + q.reportsOpen + q.reviewsPending;
  const needs = [
    { to: '/review', v: q.eventsPending, k: 'Events waiting', d: q.eventsPending ? `Oldest ${ago(q.oldestPendingAt)}${oldH > 24 ? ' — over a day' : ''}` : 'Queue is clear', icon: 'inbox', hot: q.eventsPending > 0 && oldH > 12 },
    { to: '/orders?tab=stuck', v: q.stuckOrders, k: 'Stuck orders', d: 'Paid, no ticket yet', icon: 'card', hot: q.stuckOrders > 0 },
    { to: '/support', v: q.supportOpen, k: 'Support messages', d: 'Need a reply', icon: 'help', hot: q.supportOpen > 0 },
    { to: '/reports', v: q.reportsOpen, k: 'Reports', d: 'Flagged by members', icon: 'flag', hot: q.reportsOpen > 0 },
    { to: '/reviews', v: q.reviewsPending, k: 'Reviews', d: 'Waiting to publish', icon: 'star', hot: false },
  ];
  const t = stats.totals;
  return (
    <>
      <div className="hero" style={{ marginBottom: 22 }}>
        <div className="eyebrow" style={{ color: '#cbbfb5' }}>{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</div>
        <h1 className="title" style={{ fontSize: 50, color: '#fff' }}>{hello}{name ? `, ${name}` : ''}.</h1>
        <p style={{ margin: '10px 0 0', color: '#e5d9cf', maxWidth: 560 }}>
          {totalWaiting === 0 ? 'Nothing needs a person right now. Nice.' : <>There {totalWaiting === 1 ? 'is' : 'are'} <b style={{ color: '#fff' }}>{totalWaiting} thing{totalWaiting === 1 ? '' : 's'}</b> waiting on the team. Events first — aim to answer every host in under a day.</>}
        </p>
        {q.eventsPending > 0 && <Link to="/review" className="btn primary" style={{ marginTop: 18 }}>Start reviewing<Icon name="arrow" size={16} /></Link>}
      </div>

      <div className="eyebrow" style={{ marginBottom: 10 }}>Needs a person</div>
      <div className="grid g5" style={{ marginBottom: 26 }}>
        {needs.map((n) => (
          <Link key={n.to} to={n.to} className={`card need ${n.hot ? 'hot' : ''}`}>
            <div className="row"><span className="ico"><Icon name={n.icon} /></span><Icon name="arrow" size={16} style={{ marginLeft: 'auto', opacity: 0.4 }} /></div>
            <div className="v">{n.v}</div>
            <div><div style={{ fontWeight: 600 }}>{n.k}</div><div className="small muted">{n.d}</div></div>
          </Link>
        ))}
      </div>

      <div className="eyebrow" style={{ marginBottom: 10 }}>Last 30 days</div>
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <div className="card stat"><div className="k">Sales</div><div className="v">{money(t.revenue30Cents)}</div><div className="d">{num(t.orders30)} orders · {t.refunds30} refunded</div></div>
        <div className="card stat"><div className="k">Platform fees earned</div><div className="v">{money(t.fees30Cents)}</div><div className="d">$2.50 per plate or ticket</div></div>
        <div className="card stat"><div className="k">New members</div><div className="v">{num(t.signups30)}</div><div className="d">{num(t.users)} members in total</div></div>
        <div className="card stat"><div className="k">Live events</div><div className="v">{num(t.liveEvents)}</div><div className="d">{num(t.hosts)} hosts on the app</div></div>
      </div>

      <div className="grid cols-2-1">
        <div className="card">
          <div className="card-head"><h2>Sales & sign-ups</h2><span className="right small muted">Hover a day for details</span></div>
          <div className="card-body"><RevenueChart data={stats.series} /></div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Top events</h2><span className="right small muted">by sales</span></div>
          <div className="card-body col" style={{ gap: 14 }}>
            {stats.topEvents.length === 0 && <div className="muted">No sales yet.</div>}
            {stats.topEvents.map((e, i) => {
              const max = stats.topEvents[0].revenueCents || 1;
              return (
                <Link key={e.eventId} to={`/events?id=${e.eventId}`} style={{ textDecoration: 'none' }} className="col">
                  <div className="row"><span className="badge plain ink">{i + 1}</span><span className="grow ellipsis" style={{ fontWeight: 600 }}>{e.title}</span><b>{money(e.revenueCents)}</b></div>
                  <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-2)', overflow: 'hidden', marginTop: -2 }}><div style={{ width: `${(e.revenueCents / max) * 100}%`, height: 6, background: 'var(--grad)' }} /></div>
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="card-head"><h2>Team activity</h2><Link to="/audit" className="btn ghost sm right">See all<Icon name="arrow" size={14} /></Link></div>
        <div className="card-body timeline" style={{ paddingTop: 4, paddingBottom: 4 }}>
          {audit.length === 0 && <div className="muted" style={{ padding: 12 }}>Nothing yet.</div>}
          {audit.map((a) => (
            <div key={a.id} className="tl">
              <Avatar name={memberName(a.by)} size={30} />
              <div className="ellipsis"><b>{memberName(a.by)}</b> {ACTIONS[a.action] ?? a.action}{a.action.startsWith('event.') ? <> · <span className="muted">{events.find((e) => e.id === a.target)?.title ?? a.target}</span></> : null}</div>
              <span className="small muted">{ago(a.at)}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
