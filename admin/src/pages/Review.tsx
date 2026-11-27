import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Flyer } from '@/components/Flyer';
import { Avatar, Confirm, Empty, Stars } from '@/components/ui';
import { actions } from '@/data/actions';
import { useData } from '@/data/store';
import { ago, dollars, hoursSince, time, when } from '@/lib/format';
import type { AdminEvent, Member, Report, Review as Rv, Ticket } from '@/lib/types';

/** What a reviewer checks on every flyer. Anything left unticked goes into the "changes" note for the host. */
const CHECKS = [
  { key: 'photo', label: 'Photo', ask: 'Use a real photo of your food or event (no stock images, no text-only pictures).' },
  { key: 'price', label: 'Prices make sense', ask: 'Check your prices — they look off for what’s on the plate.' },
  { key: 'address', label: 'Real address', ask: 'Add the full street address so guests can find you.' },
  { key: 'wording', label: 'Clear, honest wording', ask: 'Rewrite the description so guests know exactly what they get. No ALL CAPS or misleading claims.' },
  { key: 'capacity', label: 'Capacity & quantities', ask: 'Make sure your capacity and plate counts match what you can really serve.' },
  { key: 'rules', label: 'Follows the rules', ask: 'Remove anything that breaks our rules (raffles, alcohol sales, weapons, adult content).' },
] as const;

const REJECT_REASONS = ['Breaks our rules (raffles, alcohol sales, weapons…)', 'Looks like a scam or fake event', 'Duplicate of another event', 'Not a cookout or community event'];

export function Review() {
  const [params, setParams] = useSearchParams();
  const events = useData((d) => d.events);
  const members = useData((d) => d.members);
  const tickets = useData((d) => d.tickets);
  const reviews = useData((d) => d.reviews);
  const reports = useData((d) => d.reports);
  const queue = useMemo(() => events.filter((e) => e.status === 'pending').sort((a, b) => +new Date(a.updatedAt) - +new Date(b.updatedAt)), [events]);
  const selected = queue.find((e) => e.id === params.get('id')) ?? queue[0];
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [dialog, setDialog] = useState<null | 'approve' | 'changes' | 'reject'>(null);
  const [rejectWhy, setRejectWhy] = useState('');
  useEffect(() => { setChecks({}); setNote(''); setRejectWhy(''); }, [selected?.id]);

  const go = (d: number) => {
    if (!selected) return;
    const i = queue.findIndex((e) => e.id === selected.id);
    const n = queue[Math.max(0, Math.min(queue.length - 1, i + d))];
    if (n) setParams({ id: n.id });
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (dialog || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'j') go(1); if (e.key === 'k') go(-1);
      if (e.key === 'a') setDialog('approve'); if (e.key === 'c') setDialog('changes'); if (e.key === 'r') setDialog('reject');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  const missing = CHECKS.filter((c) => !checks[c.key]);
  const changesNote = [...missing.filter((c) => checks[c.key] === false).map((c) => `• ${c.ask}`), note.trim()].filter(Boolean).join('\n');
  const after = (fn: () => Promise<unknown>) => async () => {
    const i = queue.findIndex((e) => e.id === selected?.id);
    await fn();
    const next = queue[i + 1] ?? queue[i - 1];
    setParams(next && next.id !== selected?.id ? { id: next.id } : {});
  };

  return (
    <>
      <div className="page-head">
        <div><div className="eyebrow">Oldest first · aim for under a day</div><h1 className="title">Review desk</h1></div>
        <div className="row small muted"><span className="kbd">J</span><span className="kbd">K</span> move · <span className="kbd">A</span> approve · <span className="kbd">C</span> changes · <span className="kbd">R</span> reject</div>
      </div>
      {queue.length === 0 || !selected ? (
        <div className="card"><Empty title="Queue is clear" body="Every event has an answer. New ones show up here the moment a host sends them." /></div>
      ) : (
        <div className="split">
          <div className="card list" role="listbox" aria-label="Events waiting">
            {queue.map((e) => {
              const h = hoursSince(e.updatedAt);
              const host = members.find((m) => m.id === e.hostId);
              return (
                <button key={e.id} role="option" aria-selected={e.id === selected.id} className={`list-item ${e.id === selected.id ? 'on' : ''}`} onClick={() => setParams({ id: e.id })}>
                  <div style={{ width: 52, flex: 'none' }}><Flyer e={e} compact /></div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="ellipsis" style={{ fontWeight: 600 }}>{e.title}</div>
                    <div className="small muted ellipsis">{host?.groupName ?? host?.name} · {e.category}</div>
                    <span className={`badge ${h > 24 ? 'bad' : h > 12 ? 'warn' : ''}`} style={{ marginTop: 6 }}>Waiting {ago(e.updatedAt).replace(' ago', '')}</span>
                  </div>
                </button>
              );
            })}
          </div>
          <EventDetail e={selected} hostEvents={events.filter((x) => x.hostId === selected.hostId)} members={members} tickets={tickets} reviews={reviews} reports={reports}
            checks={checks} setChecks={setChecks} note={note} setNote={setNote} onAction={setDialog} />
        </div>
      )}

      <Confirm open={dialog === 'approve'} title="Publish this event?" body="It goes live for everyone right away, and the host’s followers get a notification." confirmLabel="Approve & publish" tone="ok"
        onClose={() => setDialog(null)} onConfirm={after(() => actions.reviewEvent(selected!.id, 'approve'))}>
        {missing.length > 0 && <div className="notice"><Icon name="alert" />You haven’t ticked: {missing.map((m) => m.label).join(', ')}.</div>}
      </Confirm>
      <Confirm open={dialog === 'changes'} title="Send back for changes" body="The host sees this note in the app and gets a push notification." confirmLabel="Send to host" tone="ink"
        disabled={!changesNote} onClose={() => setDialog(null)} onConfirm={after(() => actions.reviewEvent(selected!.id, 'changes', changesNote.slice(0, 600)))}>
        <div className="label" style={{ margin: 0 }}>What needs fixing?</div>
        <div className="grid g2" style={{ gap: 8 }}>
          {CHECKS.map((c) => (
            <label key={c.key} className="check bad"><input type="checkbox" checked={checks[c.key] === false} onChange={(ev) => setChecks({ ...checks, [c.key]: ev.target.checked ? false : true })} />{c.label}</label>
          ))}
        </div>
        <textarea className="textarea" placeholder="Anything else? Tell the host exactly what to change." value={note} onChange={(e) => setNote(e.target.value)} maxLength={400} />
        {changesNote && <div className="card pad small" style={{ whiteSpace: 'pre-wrap', background: 'var(--surface-2)' }}><div className="label">The host will read</div>{changesNote}</div>}
      </Confirm>
      <Confirm open={dialog === 'reject'} title="Reject this event?" body="Use this only when the event can’t be fixed. The host is told why." confirmLabel="Reject event" tone="danger"
        disabled={rejectWhy.trim().length < 5} onClose={() => setDialog(null)} onConfirm={after(() => actions.reviewEvent(selected!.id, 'reject', rejectWhy.trim()))}>
        <div className="col" style={{ gap: 8 }}>
          {REJECT_REASONS.map((r) => <label key={r} className="check bad"><input type="radio" name="why" checked={rejectWhy === r} onChange={() => setRejectWhy(r)} />{r}</label>)}
        </div>
        <textarea className="textarea" placeholder="Or write the reason the host will see" value={REJECT_REASONS.includes(rejectWhy) ? '' : rejectWhy} onChange={(e) => setRejectWhy(e.target.value)} maxLength={300} />
      </Confirm>
    </>
  );
}

function EventDetail({ e, hostEvents, members, tickets, reviews, reports, checks, setChecks, note, setNote, onAction }: {
  e: AdminEvent; hostEvents: AdminEvent[]; members: Member[]; tickets: Ticket[]; reviews: Rv[]; reports: Report[];
  checks: Record<string, boolean>; setChecks: (c: Record<string, boolean>) => void; note: string; setNote: (s: string) => void; onAction: (a: 'approve' | 'changes' | 'reject') => void;
}) {
  const host = members.find((m) => m.id === e.hostId);
  const past = hostEvents.filter((x) => x.id !== e.id && x.status === 'approved');
  const rejected = hostEvents.filter((x) => x.status === 'rejected').length;
  const hostReviews = reviews.filter((r) => r.hostId === e.hostId && r.status === 'approved');
  const avg = hostReviews.length ? Math.round(hostReviews.reduce((a, r) => a + r.rating, 0) / hostReviews.length) : 0;
  const flags = reports.filter((r) => (r.targetType === 'user' && r.targetId === e.hostId) || (r.targetType === 'event' && hostEvents.some((x) => x.id === r.targetId))).length;
  const sold = tickets.filter((t) => t.hostId === e.hostId && t.kind === 'paid').length;
  const newHost = host && Date.now() - +new Date(host.joinedAt) < 14 * 86400000;
  const durH = (+new Date(e.end) - +new Date(e.start)) / 3600000;
  const warnings = [
    newHost && 'New host — joined in the last two weeks.',
    host && !host.stripeConnected && !e.isFree && 'Host hasn’t connected a bank yet, so payouts will wait until they do.',
    !e.coverUri && 'No cover photo — the app will show a designed flyer instead.',
    durH > 14 && `Runs ${Math.round(durH)} hours — check the times.`,
    e.items.some((i) => i.price > 60) && 'An item costs more than $60.',
    /cash app|venmo|zelle|call me|text me|\d{3}[-.\s]\d{3}[-.\s]\d{4}/i.test(`${e.description} ${e.tagline}`) && 'The description mentions outside payment or a phone number.',
  ].filter(Boolean) as string[];

  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="card pad row wrap sticky" style={{ zIndex: 5, gap: 10 }}>
        <div className="grow" style={{ minWidth: 180 }}><div className="small muted">Sent {ago(e.updatedAt)}</div><h2 className="ellipsis">{e.title}</h2></div>
        <button className="btn danger" onClick={() => onAction('reject')}><Icon name="x" size={16} />Reject</button>
        <button className="btn ink" onClick={() => onAction('changes')}><Icon name="edit" size={16} />Ask for changes</button>
        <button className="btn ok" onClick={() => onAction('approve')}><Icon name="check" size={16} />Approve</button>
      </div>

      {warnings.length > 0 && <div className="notice"><Icon name="alert" /><div>{warnings.map((w) => <div key={w}>{w}</div>)}</div></div>}

      <div className="grid cols-review" style={{ gap: 16 }}>
        <div className="col" style={{ gap: 12 }}>
          <Flyer e={e} />
          {e.videoUri && <video src={e.videoUri} controls muted style={{ width: '100%', borderRadius: 14 }} />}
        </div>
        <div className="col" style={{ gap: 16 }}>
          <div className="card pad col">
            <dl className="kv">
              <dt>When</dt><dd>{when(e.start)} – {time(e.end)}</dd>
              <dt>Where</dt><dd>{e.venue.name}<div className="small muted">{e.venue.address} <a className="small" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.venue.address)}`} target="_blank" rel="noreferrer noopener">Map ↗</a></div></dd>
              <dt>Type</dt><dd>{e.category}{e.isPrivate ? ' · Private (ask to come)' : ''}{e.donations ? ' · Takes donations' : ''}</dd>
              <dt>Capacity</dt><dd>{e.capacity} guests</dd>
            </dl>
            {e.tagline && <div style={{ fontWeight: 600 }}>“{e.tagline}”</div>}
            <div style={{ whiteSpace: 'pre-wrap' }}>{e.description || <span className="muted">No description.</span>}</div>
          </div>
          <div className="card">
            <div className="card-head"><h3>{e.isFree ? 'Free · RSVP' : 'Menu & tickets'}</h3></div>
            {!e.isFree && (
              <table className="t"><tbody>
                {e.items.map((i) => (
                  <tr key={i.id} style={{ cursor: 'default' }}>
                    <td><div style={{ fontWeight: 600 }}>{i.name}</div><div className="row wrap small" style={{ gap: 4, marginTop: 2 }}>{i.tags?.map((t) => <span key={t} className="badge plain ok">{t}</span>)}{i.allergens && <span className="muted">Contains: {i.allergens}</span>}</div></td>
                    <td className="num">{dollars(i.price)}</td><td className="num muted">× {i.qty}</td>
                  </tr>
                ))}
              </tbody></table>
            )}
            {!!e.pickupSlots?.length && <div className="card-body small muted" style={{ borderTop: '1px solid var(--line)' }}>Pickup windows: {e.pickupSlots.map((s) => time(s.start)).join(' · ')} ({e.pickupSlots[0].capacity} orders each)</div>}
          </div>
        </div>
      </div>

      <div className="grid g2">
        <div className="card pad col">
          <div className="row"><Avatar name={host?.name ?? '?'} uri={host?.avatarUri} size={44} /><div className="grow"><h3>{host?.groupName ?? host?.name ?? 'Unknown host'}</h3><div className="small muted">{host?.name} · joined {ago(host?.joinedAt)}</div></div>{newHost && <span className="badge warn">New</span>}</div>
          <div className="grid g3" style={{ gap: 8 }}>
            <div className="card pad" style={{ padding: 10, boxShadow: 'none' }}><div className="small muted">Live before</div><b style={{ fontSize: 20 }}>{past.length}</b></div>
            <div className="card pad" style={{ padding: 10, boxShadow: 'none' }}><div className="small muted">Plates sold</div><b style={{ fontSize: 20 }}>{sold}</b></div>
            <div className="card pad" style={{ padding: 10, boxShadow: 'none' }}><div className="small muted">Reports</div><b style={{ fontSize: 20, color: flags ? 'var(--bad)' : undefined }}>{flags}</b></div>
          </div>
          <div className="row wrap small" style={{ gap: 6 }}>
            {hostReviews.length > 0 ? <><Stars n={avg} /><span className="muted">{hostReviews.length} reviews</span></> : <span className="muted">No reviews yet</span>}
            {rejected > 0 && <span className="badge bad">{rejected} rejected before</span>}
            <span className={`badge ${host?.stripeConnected ? 'ok' : 'warn'}`}>{host?.stripeConnected ? 'Bank connected' : 'No bank yet'}</span>
            <span className="badge plain">{host?.plan} plan</span>
          </div>
        </div>
        <div className="card pad col">
          <h3>Checklist</h3>
          <div className="grid g2" style={{ gap: 8 }}>
            {CHECKS.map((c) => (
              <label key={c.key} className="check"><input type="checkbox" checked={checks[c.key] === true} onChange={(ev) => setChecks({ ...checks, [c.key]: ev.target.checked })} />{c.label}</label>
            ))}
          </div>
          <textarea className="textarea" style={{ minHeight: 70 }} placeholder="Private note to include if you ask for changes…" value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={400} />
        </div>
      </div>
    </div>
  );
}
