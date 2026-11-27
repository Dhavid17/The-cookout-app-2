import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Avatar, Confirm, Drawer, Empty, EventBadge, Tabs } from '@/components/ui';
import { actions } from '@/data/actions';
import { useData } from '@/data/store';
import { useSession } from '@/auth/session';
import { ago, money } from '@/lib/format';
import type { Member, Role } from '@/lib/types';

type Tab = 'all' | 'hosts' | 'new' | 'suspended' | 'team';

export function People() {
  const [params, setParams] = useSearchParams();
  const members = useData((d) => d.members);
  const tickets = useData((d) => d.tickets);
  const [q, setQ] = useState('');
  const tab = (params.get('tab') as Tab) ?? 'all';
  const groups: Record<Tab, (m: Member) => boolean> = {
    all: () => true, hosts: (m) => m.role === 'host', new: (m) => Date.now() - +new Date(m.joinedAt) < 7 * 86400000, suspended: (m) => !!m.suspended, team: (m) => m.role === 'admin',
  };
  const spend = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tickets) if (t.kind === 'paid' && !t.refundedAt) m.set(t.userId, (m.get(t.userId) ?? 0) + Math.round(t.total * 100));
    return m;
  }, [tickets]);
  const list = members.filter(groups[tab]).filter((m) => !q.trim() || `${m.name} ${m.email} ${m.groupName ?? ''} ${m.area ?? ''}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 400);
  const open = members.find((m) => m.id === params.get('id'));
  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Members, hosts and team</div><h1 className="title">People</h1></div>
        <input className="input" style={{ maxWidth: 320 }} placeholder="Search name, email or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search people" />
      </div>
      <div style={{ marginBottom: 14 }}>
        <Tabs value={tab} onChange={(t) => setParams({ tab: t })} items={(['all', 'hosts', 'new', 'suspended', 'team'] as Tab[]).map((k) => ({
          key: k, label: { all: 'Everyone', hosts: 'Hosts', new: 'New this week', suspended: 'Suspended', team: 'Team' }[k], n: members.filter(groups[k]).length,
        }))} />
      </div>
      <div className="card table-wrap">
        {list.length === 0 ? <Empty title="No one here" icon="users" /> : (
          <table className="t">
            <thead><tr><th>Name</th><th>Role</th><th>Area</th><th>Joined</th><th className="num">Spent</th><th /></tr></thead>
            <tbody>
              {list.map((m) => (
                <tr key={m.id} className={open?.id === m.id ? 'sel' : ''} onClick={() => setParams({ tab, id: m.id })}>
                  <td><div className="row"><Avatar name={m.name} uri={m.avatarUri} size={32} /><div style={{ minWidth: 0 }}><div className="ellipsis" style={{ fontWeight: 600, maxWidth: 260 }}>{m.groupName ?? m.name}</div><div className="small muted ellipsis" style={{ maxWidth: 260 }}>{m.email}</div></div></div></td>
                  <td><RoleBadge m={m} /></td>
                  <td className="muted ellipsis" style={{ maxWidth: 180 }}>{m.area || '—'}</td>
                  <td className="muted">{ago(m.joinedAt)}</td>
                  <td className="num">{spend.get(m.id) ? money(spend.get(m.id)!) : '—'}</td>
                  <td>{m.suspended && <span className="badge bad">Suspended</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {open && <PersonDrawer m={open} onClose={() => setParams({ tab })} />}
    </>
  );
}

export const RoleBadge = ({ m }: { m: Member }) =>
  m.role === 'admin' ? <span className="badge pink">Team</span> : m.role === 'host' ? <span className="badge info">Host · {m.plan}</span> : <span className="badge plain">Guest</span>;

function PersonDrawer({ m, onClose }: { m: Member; onClose: () => void }) {
  const s = useSession();
  const me = s.state === 'ready' ? s.uid : '';
  const events = useData((d) => d.events.filter((e) => e.hostId === m.id));
  const tickets = useData((d) => d.tickets.filter((t) => t.userId === m.id));
  const eventsAll = useData((d) => d.events);
  const reports = useData((d) => d.reports.filter((r) => (r.targetType === 'user' && r.targetId === m.id) || r.reporterId === m.id));
  const sold = useData((d) => d.tickets.filter((t) => t.hostId === m.id && t.kind === 'paid' && !t.refundedAt));
  const [dlg, setDlg] = useState<null | 'suspend' | 'restore' | Role>(null);
  const self = m.id === me;
  return (
    <>
      <Drawer open onClose={onClose} title={m.groupName ?? m.name} sub={m.email}
        foot={self ? <span className="small muted">This is you. Another team member can change your access.</span> : <>
          {m.suspended ? <button className="btn ok" onClick={() => setDlg('restore')}>Restore account</button> : <button className="btn danger" onClick={() => setDlg('suspend')}><Icon name="ban" size={16} />Suspend</button>}
          <select className="select right" style={{ width: 'auto' }} value={m.role} aria-label="Change role" onChange={(e) => setDlg(e.target.value as Role)}>
            <option value="guest">Guest</option><option value="host">Host</option><option value="admin">Team (admin)</option>
          </select>
        </>}>
        <div className="row"><Avatar name={m.name} uri={m.avatarUri} size={56} /><div className="col" style={{ gap: 4 }}><div className="row wrap"><RoleBadge m={m} />{m.suspended && <span className="badge bad">Suspended</span>}{m.role === 'host' && <span className={`badge ${m.stripeConnected ? 'ok' : 'warn'}`}>{m.stripeConnected ? 'Bank connected' : 'No bank yet'}</span>}</div><div className="small muted">{m.name} · {m.area || 'No area'} · joined {ago(m.joinedAt)}</div></div></div>
        <div className="grid g3" style={{ gap: 10 }}>
          <div className="card stat" style={{ padding: 12 }}><div className="k">Tickets</div><div className="v" style={{ fontSize: 28 }}>{tickets.length}</div></div>
          <div className="card stat" style={{ padding: 12 }}><div className="k">Spent</div><div className="v" style={{ fontSize: 28 }}>{money(tickets.filter((t) => t.kind === 'paid' && !t.refundedAt).reduce((a, t) => a + Math.round(t.total * 100), 0))}</div></div>
          <div className="card stat" style={{ padding: 12 }}><div className="k">{m.role === 'host' ? 'Sold' : 'Reports'}</div><div className="v" style={{ fontSize: 28 }}>{m.role === 'host' ? money(sold.reduce((a, t) => a + Math.round(t.total * 100), 0)) : reports.length}</div></div>
        </div>
        {m.trialEndsAt && <div className="notice info"><Icon name="clock" />Free Platinum trial ends {new Date(m.trialEndsAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.</div>}
        {events.length > 0 && (
          <div className="card"><div className="card-head"><h3>Events hosted</h3><span className="right small muted">{events.length}</span></div>
            {events.slice(0, 8).map((e) => <Link key={e.id} to={`/events?id=${e.id}`} className="list-item" style={{ textDecoration: 'none' }}><div className="grow ellipsis" style={{ fontWeight: 600 }}>{e.title}</div><EventBadge s={e.status} ended={+new Date(e.end) < Date.now()} /></Link>)}
          </div>
        )}
        {tickets.length > 0 && (
          <div className="card"><div className="card-head"><h3>Recent tickets</h3></div>
            {tickets.slice(0, 6).map((t) => <Link key={t.id} to={t.paymentIntentId ? `/orders?id=${t.paymentIntentId}` : '#'} className="list-item" style={{ textDecoration: 'none' }}><div className="grow"><div className="ellipsis" style={{ fontWeight: 600 }}>{eventsAll.find((e) => e.id === t.eventId)?.title ?? 'Event'}</div><div className="small muted">{t.lines.map((l) => `${l.qty}× ${l.name}`).join(', ') || 'RSVP'} · {ago(t.createdAt)}</div></div>{t.refundedAt ? <span className="badge info">Refunded</span> : t.checkedInAt ? <span className="badge ok">Checked in</span> : <span className="mono small">{t.code}</span>}</Link>)}
          </div>
        )}
        {reports.length > 0 && <Link to="/reports" className="notice bad" style={{ textDecoration: 'none' }}><Icon name="flag" />{reports.length} report{reports.length > 1 ? 's' : ''} involve this person.</Link>}
      </Drawer>
      <Confirm open={dlg === 'suspend'} title={`Suspend ${m.name}?`} tone="danger" confirmLabel="Suspend" typeToConfirm="SUSPEND" onClose={() => setDlg(null)} onConfirm={() => actions.setSuspended(m.id, true)}
        body="They’re signed out everywhere and can’t sign back in. Their events stay as they are — take them down separately if needed." />
      <Confirm open={dlg === 'restore'} title={`Restore ${m.name}?`} tone="ok" confirmLabel="Restore" onClose={() => setDlg(null)} onConfirm={() => actions.setSuspended(m.id, false)} body="They can sign in again straight away." />
      <Confirm open={dlg === 'guest' || dlg === 'host' || dlg === 'admin'} title={dlg === 'admin' ? `Add ${m.name} to the team?` : `Make ${m.name} a ${dlg}?`} tone={dlg === 'admin' ? 'danger' : 'primary'}
        confirmLabel="Change role" typeToConfirm={dlg === 'admin' || m.role === 'admin' ? 'TEAM' : undefined} onClose={() => setDlg(null)} onConfirm={() => actions.setRole(m.id, dlg as Role)}
        body={dlg === 'admin' ? 'Team members can approve events, refund money and suspend accounts. They must turn on two-step sign-in the first time they open this console.' : m.role === 'admin' ? 'They lose access to this console immediately.' : 'Their access changes the next time the app refreshes.'} />
    </>
  );
}
