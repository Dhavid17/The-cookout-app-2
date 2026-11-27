import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Avatar, Confirm, Empty, Stars, Tabs } from '@/components/ui';
import { actions } from '@/data/actions';
import { hostLabel, memberName, useData } from '@/data/store';
import { ago, when } from '@/lib/format';
import type { Report } from '@/lib/types';

const REPLIES = [
  'Thanks for reaching out — we’ve fixed this. Pull down to refresh your Tickets and you’ll see it.',
  'Refunds go back to the card you paid with. Banks usually show them in 5–10 days.',
  'To get paid, open Hosting → Payouts in the app and tap “Connect bank”. It takes about two minutes.',
  'You can change this in the app under Me → Settings → Profile.',
];

export function Support() {
  const [params, setParams] = useSearchParams();
  const all = useData((d) => d.support);
  const members = useData((d) => d.members);
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const list = all.filter((t) => t.status === tab).sort((a, b) => (tab === 'open' ? +new Date(a.createdAt) - +new Date(b.createdAt) : +new Date(b.createdAt) - +new Date(a.createdAt)));
  const sel = all.find((t) => t.id === params.get('id')) ?? list[0];
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => setReply(''), [sel?.id]);
  const who = members.find((m) => m.id === sel?.userId);
  const send = async (close: boolean) => {
    if (!sel) return;
    setBusy(true);
    const i = list.findIndex((t) => t.id === sel.id);
    const ok = await actions.replySupport(sel.id, reply.trim(), close);
    setBusy(false);
    if (ok && close) { const n = list[i + 1] ?? list[i - 1]; setParams(n && n.id !== sel.id ? { id: n.id } : {}); }
    if (ok) setReply('');
  };
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Oldest first</div><h1 className="title">Support</h1></div>
        <Tabs value={tab} onChange={(t) => { setTab(t); setParams({}); }} items={[{ key: 'open', label: 'Need a reply', n: all.filter((t) => t.status === 'open').length }, { key: 'done', label: 'Done' }]} /></div>
      {list.length === 0 && !sel ? <div className="card"><Empty title={tab === 'open' ? 'Inbox zero' : 'Nothing yet'} body={tab === 'open' ? 'Everyone has an answer.' : undefined} icon="help" /></div> : (
        <div className="split">
          <div className="card list">
            {list.map((t) => (
              <button key={t.id} className={`list-item ${t.id === sel?.id ? 'on' : ''}`} onClick={() => setParams({ id: t.id })}>
                <Avatar name={memberName(t.userId)} size={34} />
                <div className="grow" style={{ minWidth: 0 }}>
                  <div className="row"><span className="ellipsis grow" style={{ fontWeight: 600 }}>{t.subject}</span><span className="small muted">{ago(t.createdAt)}</span></div>
                  <div className="small muted ellipsis">{memberName(t.userId)} · {t.body}</div>
                </div>
              </button>
            ))}
          </div>
          {sel && (
            <div className="card col" style={{ gap: 0 }}>
              <div className="card-head">
                <Avatar name={who?.name ?? '?'} uri={who?.avatarUri} />
                <div className="grow"><h2 className="ellipsis">{sel.subject}</h2><div className="small muted">{who?.name} · {who?.email} · {when(sel.createdAt)}</div></div>
                {who && <Link className="btn sm" to={`/people?id=${who.id}`}>Profile</Link>}
              </div>
              <div className="card-body col" style={{ gap: 14 }}>
                <div className="card pad" style={{ background: 'var(--surface-2)', boxShadow: 'none', whiteSpace: 'pre-wrap' }}>{sel.body}</div>
                {(sel.replies ?? []).map((r) => (
                  <div key={r.at} className="card pad" style={{ marginLeft: 40, background: 'var(--pink-bg)', boxShadow: 'none', borderColor: 'transparent' }}>
                    <div className="small muted" style={{ marginBottom: 4 }}>{memberName(r.by)} · {ago(r.at)}</div>{r.text}
                  </div>
                ))}
                {/paid|charged|ticket/i.test(sel.body) && <Link to="/orders?tab=stuck" className="notice" style={{ textDecoration: 'none' }}><Icon name="card" />Sounds like a payment problem — check Stuck orders for {who?.name ?? 'this member'}.</Link>}
                <div className="row wrap" style={{ gap: 6 }}>{REPLIES.map((r) => <button key={r} className="chip" onClick={() => setReply(r)} style={{ cursor: 'pointer', maxWidth: 260 }}><span className="ellipsis">{r}</span></button>)}</div>
                <textarea className="textarea" placeholder="Write a reply — they’ll get it as a notification in the app" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={1000} />
                <div className="row">
                  <span className="small muted">{reply.length}/1000</span>
                  {sel.status === 'open' && <button className="btn right" disabled={busy} onClick={() => void send(true)}>{reply.trim() ? 'Send & close' : 'Mark done'}</button>}
                  <button className={`btn primary ${sel.status === 'open' ? '' : 'right'}`} disabled={busy || !reply.trim()} onClick={() => void send(false)}><Icon name="send" size={15} />Send reply</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function Reports() {
  const all = useData((d) => d.reports);
  const events = useData((d) => d.events);
  const reviews = useData((d) => d.reviews);
  const [tab, setTab] = useState<'open' | 'closed'>('open');
  const [suspend, setSuspend] = useState<string | null>(null);
  const list = all.filter((r) => (tab === 'open' ? r.status === 'open' : r.status !== 'open'));
  const target = (r: Report) => {
    if (r.targetType === 'event') { const e = events.find((x) => x.id === r.targetId); return <Link to={`/events?id=${r.targetId}`}>{e?.title ?? 'Event'} · {hostLabel(e?.hostId ?? '')}</Link>; }
    if (r.targetType === 'user') return <Link to={`/people?id=${r.targetId}`}>{memberName(r.targetId)}</Link>;
    if (r.targetType === 'review') { const v = reviews.find((x) => x.id === r.targetId); return <Link to="/reviews">Review by {memberName(v?.userId ?? '')}</Link>; }
    return <span>A message</span>;
  };
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Flagged by members</div><h1 className="title">Reports</h1></div>
        <Tabs value={tab} onChange={setTab} items={[{ key: 'open', label: 'Open', n: all.filter((r) => r.status === 'open').length }, { key: 'closed', label: 'Closed' }]} /></div>
      {list.length === 0 ? <div className="card"><Empty title="No open reports" icon="flag" /></div> : (
        <div className="grid g2">
          {list.map((r) => (
            <div key={r.id} className="card pad col">
              <div className="row"><span className={`badge ${r.reason.match(/harass|scam|unsafe|danger/i) ? 'bad' : 'warn'}`}>{r.reason}</span><span className="badge plain">{r.targetType}</span><span className="right small muted">{ago(r.createdAt)}</span></div>
              <div style={{ fontWeight: 600 }}>{target(r)}</div>
              {r.details && <div className="card pad" style={{ background: 'var(--surface-2)', boxShadow: 'none' }}>“{r.details}”</div>}
              <div className="small muted">Reported by {memberName(r.reporterId)}</div>
              {r.status === 'open' ? (
                <div className="row wrap">
                  <button className="btn ok sm" onClick={() => void actions.resolveReport(r.id, 'resolved')}><Icon name="check" size={14} />Resolved</button>
                  <button className="btn sm" onClick={() => void actions.resolveReport(r.id, 'dismissed')}>Dismiss</button>
                  {r.targetType === 'user' && <button className="btn danger sm right" onClick={() => setSuspend(r.targetId)}><Icon name="ban" size={14} />Suspend user</button>}
                  {r.targetType === 'event' && <Link className="btn sm right" to={`/events?id=${r.targetId}`}>Open event</Link>}
                </div>
              ) : <span className={`badge ${r.status === 'resolved' ? 'ok' : ''}`}>{r.status === 'resolved' ? 'Resolved' : 'Dismissed'}</span>}
            </div>
          ))}
        </div>
      )}
      <Confirm open={!!suspend} title={`Suspend ${memberName(suspend ?? '')}?`} tone="danger" confirmLabel="Suspend" typeToConfirm="SUSPEND" onClose={() => setSuspend(null)}
        onConfirm={() => actions.setSuspended(suspend!, true)} body="They’re signed out everywhere and can’t sign back in until someone restores them." />
    </>
  );
}

export function Reviews() {
  const all = useData((d) => d.reviews);
  const events = useData((d) => d.events);
  const [tab, setTab] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const list = all.filter((r) => r.status === tab).sort((a, b) => +new Date(a.createdAt) - +new Date(b.createdAt));
  const risky = (t: string) => /\d{3}[-.\s]\d{3}[-.\s]\d{4}|https?:\/\/|cash ?app|venmo|scam/i.test(t);
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Published reviews build trust in hosts</div><h1 className="title">Reviews</h1></div>
        <Tabs value={tab} onChange={setTab} items={[{ key: 'pending', label: 'To check', n: all.filter((r) => r.status === 'pending').length }, { key: 'approved', label: 'Published' }, { key: 'rejected', label: 'Hidden' }]} /></div>
      {list.length === 0 ? <div className="card"><Empty title="All caught up" icon="star" /></div> : (
        <div className="grid g2">
          {list.map((r) => (
            <div key={r.id} className="card pad col">
              <div className="row"><Avatar name={memberName(r.userId)} size={32} /><div className="grow"><b>{memberName(r.userId)}</b><div className="small muted">on {events.find((e) => e.id === r.eventId)?.title ?? 'an event'} · {hostLabel(r.hostId)}</div></div><Stars n={r.rating} /></div>
              <div style={{ fontSize: 15 }}>“{r.text}”</div>
              {risky(r.text) && <div className="notice bad small"><Icon name="alert" size={16} />Contains a phone number, link or payment app — usually means spam.</div>}
              <div className="row"><span className="small muted">{ago(r.createdAt)}</span>
                {r.status === 'pending' && <><button className="btn sm right" onClick={() => void actions.moderateReview(r.id, false)}>Hide</button><button className="btn ok sm" onClick={() => void actions.moderateReview(r.id, true)}><Icon name="check" size={14} />Publish</button></>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
