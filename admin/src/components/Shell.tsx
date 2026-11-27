import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon, Logo } from './Icon';
import { Avatar, ModePill, Toast } from './ui';
import { LIVE } from '@/config';
import { isStuckOrder, useData } from '@/data/store';
import { signOut, useSession } from '@/auth/session';

type NavItem = { to: string; label: string; icon: string; count?: number; hot?: boolean };

export function Shell({ children }: { children: ReactNode }) {
  const s = useSession();
  const counts = useData((d) => ({
    events: d.events.filter((e) => e.status === 'pending').length,
    orders: d.orders.filter(isStuckOrder).length,
    reviews: d.reviews.filter((r) => r.status === 'pending').length,
    reports: d.reports.filter((r) => r.status === 'open').length,
    support: d.support.filter((t) => t.status === 'open').length,
  }));
  const [open, setOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { const t = localStorage.getItem('cc-theme'); if (t === 'light' || t === 'dark') return t; } catch { /* storage blocked */ }
    return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const loc = useLocation();
  useEffect(() => { document.documentElement.dataset.theme = theme; try { localStorage.setItem('cc-theme', theme); } catch { /* private mode */ } }, [theme]);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPalette((p) => !p); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const work: NavItem[] = [
    { to: '/review', label: 'Review desk', icon: 'inbox', count: counts.events, hot: true },
    { to: '/orders', label: 'Orders', icon: 'card', count: counts.orders, hot: true },
    { to: '/support', label: 'Support', icon: 'help', count: counts.support, hot: true },
    { to: '/reports', label: 'Reports', icon: 'flag', count: counts.reports, hot: true },
    { to: '/reviews', label: 'Reviews', icon: 'star', count: counts.reviews },
  ];
  const manage: NavItem[] = [
    { to: '/events', label: 'Events', icon: 'calendar' },
    { to: '/people', label: 'People', icon: 'users' },
    { to: '/broadcast', label: 'Announcements', icon: 'megaphone' },
    { to: '/audit', label: 'Activity log', icon: 'list' },
    { to: '/settings', label: 'Settings & team', icon: 'gear' },
  ];
  const name = s.state === 'ready' ? s.name : '';
  const email = s.state === 'ready' ? s.email : '';
  const link = (n: NavItem) => (
    <NavLink key={n.to} to={n.to} className={({ isActive }) => `nav ${isActive ? 'active' : ''}`}>
      <Icon name={n.icon} />{n.label}
      {!!n.count && <span className={`count ${n.hot ? '' : 'quiet'}`}>{n.count}</span>}
    </NavLink>
  );
  return (
    <div className="app">
      <nav className={`side ${open ? 'open' : ''}`} aria-label="Main">
        <div className="brand">
          <span className="brand-mark"><Logo /></span>
          <div><div className="brand-name">The Cookout</div><div className="brand-sub">Command Center</div></div>
        </div>
        {link({ to: '/', label: 'Overview', icon: 'home' })}
        <div className="nav-label">Needs a person</div>
        {work.map(link)}
        <div className="nav-label">Manage</div>
        {manage.map(link)}
        <div className="side-foot">
          <Avatar name={name || 'Admin'} size={32} />
          <div className="grow"><div className="ellipsis" style={{ fontWeight: 600 }}>{name}</div><div className="ellipsis small" style={{ color: 'var(--side-muted)' }}>{email}</div></div>
          <button className="btn ghost sm icon" style={{ color: 'var(--side-ink)' }} title="Sign out" aria-label="Sign out" onClick={() => void signOut()}><Icon name="logout" size={16} /></button>
        </div>
      </nav>
      {open && <div className="scrim" style={{ zIndex: 40 }} onClick={() => setOpen(false)} />}
      <div className="main">
        <header className="top">
          <button className="btn ghost icon menu-btn" aria-label="Open menu" onClick={() => setOpen(true)}><Icon name="menu" /></button>
          <button className="search-btn" onClick={() => setPalette(true)}>
            <Icon name="search" size={17} /><span className="ph">Find a member, event, order or ticket code…</span><span className="kbd">⌘</span><span className="kbd">K</span>
          </button>
          <div className="right row">
            <ModePill live={LIVE} />
            <button className="btn ghost icon" aria-label="Switch theme" title="Switch theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
      {palette && <Palette onClose={() => setPalette(false)} />}
      <Toast />
    </div>
  );
}

/** ⌘K: jump to any member, event, order or ticket, or any page. */
function Palette({ onClose }: { onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const d = useData((x) => x);
  useEffect(() => input.current?.focus(), []);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    const pages = [
      ['Overview', '/'], ['Review desk', '/review'], ['Orders', '/orders'], ['Stuck orders', '/orders?tab=stuck'], ['Support', '/support'], ['Reports', '/reports'],
      ['Reviews', '/reviews'], ['Events', '/events'], ['People', '/people'], ['Announcements', '/broadcast'], ['Activity log', '/audit'], ['Settings & team', '/settings'],
    ].filter(([l]) => !t || l.toLowerCase().includes(t)).map(([label, to]) => ({ grp: 'Pages', label, sub: '', to, icon: 'arrow' }));
    if (!t) return pages.slice(0, 8);
    const people = d.members.filter((m) => `${m.name} ${m.email} ${m.groupName ?? ''}`.toLowerCase().includes(t)).slice(0, 6)
      .map((m) => ({ grp: 'People', label: m.groupName ?? m.name, sub: `${m.email} · ${m.role}`, to: `/people?id=${m.id}`, icon: 'user' }));
    const events = d.events.filter((e) => `${e.title} ${e.venue.address}`.toLowerCase().includes(t)).slice(0, 6)
      .map((e) => ({ grp: 'Events', label: e.title, sub: e.status, to: e.status === 'pending' ? `/review?id=${e.id}` : `/events?id=${e.id}`, icon: 'calendar' }));
    const orders = d.orders.filter((o) => o.id.toLowerCase().includes(t)).slice(0, 4)
      .map((o) => ({ grp: 'Orders', label: o.id, sub: `${o.eventTitle} · $${(o.amountCents / 100).toFixed(2)}`, to: `/orders?id=${o.id}`, icon: 'card' }));
    const tickets = d.tickets.filter((x) => x.code.toLowerCase() === t).slice(0, 3)
      .map((x) => ({ grp: 'Tickets', label: `Ticket ${x.code}`, sub: d.events.find((e) => e.id === x.eventId)?.title ?? '', to: x.paymentIntentId ? `/orders?id=${x.paymentIntentId}` : `/people?id=${x.userId}`, icon: 'ticket' }));
    return [...tickets, ...people, ...events, ...orders, ...pages];
  }, [q, d]);
  const go = (to: string) => { nav(to); onClose(); };
  let last = '';
  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="palette" role="dialog" aria-label="Search">
        <input ref={input} value={q} placeholder="Search everything…" aria-label="Search everything"
          onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'ArrowDown') { e.preventDefault(); setI((x) => Math.min(results.length - 1, x + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI((x) => Math.max(0, x - 1)); }
            if (e.key === 'Enter' && results[i]) go(results[i].to);
          }} />
        <div className="res">
          {results.length === 0 && <div className="empty small">Nothing matches “{q}”.</div>}
          {results.map((r, n) => {
            const head = r.grp !== last ? <div className="grp">{r.grp}</div> : null;
            last = r.grp;
            return (
              <div key={r.grp + r.to + n}>
                {head}
                <div className={`it ${n === i ? 'on' : ''}`} onMouseEnter={() => setI(n)} onClick={() => go(r.to)}>
                  <Icon name={r.icon} size={16} />
                  <div className="grow"><div className="ellipsis" style={{ fontWeight: 500 }}>{r.label}</div>{r.sub && <div className="small muted ellipsis">{r.sub}</div>}</div>
                  {n === i && <span className="kbd">↵</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}
