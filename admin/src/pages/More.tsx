import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Logo } from '@/components/Icon';
import { Avatar, Confirm, Empty } from '@/components/ui';
import { actions } from '@/data/actions';
import { memberName, useData } from '@/data/store';
import { resetPassword, signOut, useSession } from '@/auth/session';
import { IDLE_LOCK_MIN, LIVE } from '@/config';
import { ACTIONS, ago, when } from '@/lib/format';

export function Broadcast() {
  const members = useData((d) => d.members);
  const history = useData((d) => d.broadcasts);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<'all' | 'hosts' | 'guests'>('all');
  const [dlg, setDlg] = useState(false);
  const reach = members.filter((m) => !m.suspended && (audience === 'all' || (audience === 'hosts' ? m.role === 'host' : m.role === 'guest'))).length;
  const ok = title.trim().length >= 3 && body.trim().length >= 5;
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Push + in-app notification</div><h1 className="title">Announcements</h1></div></div>
      <div className="grid cols-broadcast" style={{ gap: 18 }}>
        <div className="card pad col" style={{ gap: 14 }}>
          <div className="field"><span className="label">Who gets it</span>
            <div className="tabs">{(['all', 'hosts', 'guests'] as const).map((a) => <button key={a} className={`tab ${audience === a ? 'on' : ''}`} onClick={() => setAudience(a)}>{{ all: 'Everyone', hosts: 'Hosts only', guests: 'Guests only' }[a]}</button>)}</div>
          </div>
          <div className="field"><label className="label" htmlFor="bt">Title ({title.length}/60)</label><input id="bt" className="input" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} placeholder="Cookout season is here 🔥" /></div>
          <div className="field"><label className="label" htmlFor="bb">Message ({body.length}/180)</label><textarea id="bb" className="textarea" value={body} maxLength={180} onChange={(e) => setBody(e.target.value)} placeholder="Short and useful. Tell people why to open the app today." /></div>
          <div className="notice info small"><Icon name="alert" size={16} />Use this sparingly — too many pushes and people turn notifications off. Max 5 an hour.</div>
          <div className="row"><span className="muted">Reaches about <b style={{ color: 'var(--ink)' }}>{reach.toLocaleString()}</b> people</span><button className="btn primary right" disabled={!ok} onClick={() => setDlg(true)}><Icon name="send" size={15} />Review & send</button></div>
        </div>
        <div className="col" style={{ gap: 12 }}>
          <div className="eyebrow">Preview on a phone</div>
          <div style={{ background: 'linear-gradient(160deg, #2b1f1b, #17110F)', borderRadius: 28, padding: '28px 16px 40px', minHeight: 260 }}>
            <div style={{ textAlign: 'center', color: '#fff', font: '300 46px var(--body)', marginBottom: 18 }}>{new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M/, '')}</div>
            <div style={{ background: 'rgba(255,255,255,.86)', backdropFilter: 'blur(10px)', borderRadius: 18, padding: 12, display: 'flex', gap: 10, color: '#17110F' }}>
              <span className="brand-mark" style={{ width: 34, height: 34, borderRadius: 9, flex: 'none' }}><Logo size={20} /></span>
              <div style={{ minWidth: 0 }}><div className="row small" style={{ gap: 6 }}><b>The Cookout</b><span style={{ marginLeft: 'auto', opacity: 0.6 }}>now</span></div>
                <div style={{ fontWeight: 600 }}>{title || 'Your title'}</div><div className="small" style={{ opacity: 0.8 }}>{body || 'Your message shows here.'}</div></div>
            </div>
          </div>
        </div>
      </div>
      <div className="card" style={{ marginTop: 18 }}>
        <div className="card-head"><h2>Sent</h2></div>
        {history.length === 0 ? <Empty title="Nothing sent yet" icon="megaphone" /> : (
          <table className="t"><thead><tr><th>Announcement</th><th>Audience</th><th className="num">Reached</th><th>By</th><th>When</th></tr></thead><tbody>
            {history.map((b) => <tr key={b.id} style={{ cursor: 'default' }}><td><b>{b.title}</b><div className="small muted ellipsis" style={{ maxWidth: 420 }}>{b.body}</div></td><td>{{ all: 'Everyone', hosts: 'Hosts', guests: 'Guests' }[b.audience]}</td><td className="num">{b.sent.toLocaleString()}</td><td>{memberName(b.by)}</td><td className="muted">{ago(b.at)}</td></tr>)}
          </tbody></table>
        )}
      </div>
      <Confirm open={dlg} title={`Send to ${reach.toLocaleString()} people?`} confirmLabel="Send now" typeToConfirm="SEND" onClose={() => setDlg(false)}
        onConfirm={async () => { const r = await actions.broadcast(title.trim(), body.trim(), audience); if (r) { setTitle(''); setBody(''); } }}
        body="It goes out as a push notification right away and can’t be recalled." />
    </>
  );
}

export function Audit() {
  const audit = useData((d) => d.audit);
  const events = useData((d) => d.events);
  const [who, setWho] = useState('all');
  const [kind, setKind] = useState('all');
  const team = useMemo(() => [...new Set(audit.map((a) => a.by))], [audit]);
  const list = audit.filter((a) => (who === 'all' || a.by === who) && (kind === 'all' || a.action.startsWith(kind)));
  const target = (a: (typeof audit)[number]) => {
    if (a.action.startsWith('event.')) return <Link to={`/events?id=${a.target}`}>{events.find((e) => e.id === a.target)?.title ?? a.target}</Link>;
    if (a.action.startsWith('user.')) return <Link to={`/people?id=${a.target}`}>{memberName(a.target)}</Link>;
    if (a.action.startsWith('order.')) return <Link to={`/orders?id=${a.target}`} className="mono">{a.target}</Link>;
    return null;
  };
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Every change the team makes is recorded and can’t be edited</div><h1 className="title">Activity log</h1></div>
        <div className="row">
          <select className="select" style={{ width: 'auto' }} value={who} onChange={(e) => setWho(e.target.value)} aria-label="Filter by team member"><option value="all">Whole team</option>{team.map((t) => <option key={t} value={t}>{memberName(t)}</option>)}</select>
          <select className="select" style={{ width: 'auto' }} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Filter by type">
            <option value="all">All actions</option><option value="event.">Events</option><option value="order.">Money</option><option value="user.">Accounts</option><option value="review.">Reviews</option><option value="report.">Reports</option><option value="support.">Support</option><option value="broadcast.">Announcements</option>
          </select>
        </div>
      </div>
      <div className="card pad timeline">
        {list.length === 0 && <Empty title="Nothing yet" icon="list" />}
        {list.map((a) => (
          <div key={a.id} className="tl">
            <Avatar name={memberName(a.by)} size={30} />
            <div style={{ minWidth: 0 }}>
              <div><b>{memberName(a.by)}</b> {ACTIONS[a.action] ?? a.action} {target(a)}</div>
              {(typeof a.note === 'string' || typeof a.reason === 'string') && <div className="small muted ellipsis">“{String(a.note ?? a.reason)}”</div>}
            </div>
            <span className="small muted" title={when(a.at)}>{ago(a.at)}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export function Settings() {
  const s = useSession();
  const team = useData((d) => d.members.filter((m) => m.role === 'admin'));
  const [sent, setSent] = useState(false);
  const [dlg, setDlg] = useState(false);
  const email = s.state === 'ready' ? s.email : '';
  return (
    <>
      <div className="page-head"><div><div className="eyebrow">Your account and the team</div><h1 className="title">Settings</h1></div></div>
      <div className="grid g2">
        <div className="card pad col" style={{ gap: 14 }}>
          <h2>Your account</h2>
          <dl className="kv"><dt>Email</dt><dd>{email}</dd><dt>Access</dt><dd><span className="badge pink">Team · admin</span></dd><dt>Two-step</dt><dd><span className="badge ok">On · authenticator app</span></dd><dt>Auto sign-out</dt><dd>After {IDLE_LOCK_MIN} minutes idle, and when the tab closes</dd></dl>
          {sent && <div className="notice ok"><Icon name="check" />Check your email for a link to set a new password.</div>}
          <div className="row wrap">
            <button className="btn" onClick={async () => { await resetPassword(email); setSent(true); }}><Icon name="lock" size={15} />Change password</button>
            <button className="btn ghost" onClick={() => void signOut()}><Icon name="logout" size={15} />Sign out</button>
          </div>
        </div>
        <div className="card pad col" style={{ gap: 12 }}>
          <div className="row"><h2>Team</h2><Link to="/people?tab=all" className="btn sm right">Add someone</Link></div>
          <div className="small muted">To add a team member, open their profile in People and set their role to Team. They must turn on two-step sign-in the first time they come here.</div>
          {team.map((m) => <Link key={m.id} to={`/people?id=${m.id}`} className="row" style={{ textDecoration: 'none' }}><Avatar name={m.name} size={32} /><div className="grow"><b>{m.name}</b><div className="small muted">{m.email}</div></div>{m.email === email && <span className="badge plain">You</span>}</Link>)}
        </div>
        <div className="card pad col" style={{ gap: 12 }}>
          <h2>Maintenance</h2>
          <div className="row"><div className="grow"><b>Fill in missing public profiles</b><div className="small muted">Creates the public profile (name, photo, area) for any account that doesn’t have one. Never changes existing ones.</div></div><button className="btn" onClick={() => setDlg(true)}><Icon name="tool" size={15} />Run</button></div>
        </div>
        <div className="card pad col" style={{ gap: 10 }}>
          <h2>How this console stays safe</h2>
          {[
            'Only accounts with the team role, a verified email and two-step sign-in get in.',
            'Every change runs on the server, which checks your access again — the browser can’t skip it.',
            'Money actions ask Stripe first and can’t run twice. Refunds need a fresh sign-in.',
            'Every action is written to the activity log, which nobody can edit or delete.',
            LIVE ? 'You’re looking at live data.' : 'This copy runs on sample data. Nothing you do here changes the real app.',
          ].map((t) => <div key={t} className="row small" style={{ alignItems: 'flex-start' }}><Icon name="shield" size={16} style={{ color: 'var(--ok)', marginTop: 2, flex: 'none' }} />{t}</div>)}
        </div>
      </div>
      <Confirm open={dlg} title="Fill in missing profiles?" confirmLabel="Run" onClose={() => setDlg(false)} onConfirm={() => actions.backfillProfiles()}
        body="Creates a public profile for every user who doesn’t have one. Never changes existing ones." />
    </>
  );
}
