import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import QRCode from 'qrcode';
import type { MultiFactorResolver, TotpSecret } from 'firebase/auth';
import { Icon, Logo } from '@/components/Icon';
import { LIVE } from '@/config';
import { backToSignIn, finishEnroll, resetPassword, signIn, signOut, startEnroll, verifyCode } from '@/auth/session';

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-art" aria-hidden="true">
        <div className="rays" /><div className="sun" />
        <div className="row" style={{ position: 'relative' }}>
          <span className="brand-mark"><Logo /></span>
          <div><div className="brand-name">The Cookout</div><div className="brand-sub" style={{ color: '#bfb2a8' }}>Command Center</div></div>
        </div>
        <div style={{ position: 'relative' }}>
          <h1>Keep the<br />grill<br />honest.</h1>
          <p style={{ maxWidth: 420, color: '#d9cdc2', marginTop: 18 }}>Review flyers, fix stuck payments, answer members and keep every cookout safe — all in one place.</p>
        </div>
      </section>
      <section className="auth-form">{children}</section>
    </div>
  );
}

export function SignIn({ note }: { note?: string }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (forgot) { setBusy(true); await resetPassword(email); setBusy(false); setSent(true); return; }
    setBusy(true); setErr(null);
    const r = await signIn(email, pw);
    setBusy(false);
    if (r) setErr(r);
  };
  return (
    <Frame>
      <div className="eyebrow">Team only · {forgot ? 'Reset password' : 'Sign in'}</div>
      <h1 className="title" style={{ fontSize: 52 }}>{forgot ? 'Forgot it?' : 'Welcome back.'}</h1>
      <p className="muted" style={{ margin: 0 }}>{forgot ? 'We’ll email you a link to choose a new password.' : 'There’s no sign-up here. The owner adds team members from Settings.'}</p>
      {!LIVE && <div className="notice info"><Icon name="eye" /><div>This copy has no database keys, so it opens with <b>sample data</b>. Press Sign in to look around — nothing real can change.</div></div>}
      {note && <div className="notice"><Icon name="lock" />{note}</div>}
      <form className="col" style={{ gap: 14 }} onSubmit={submit}>
        <div className="field">
          <label className="label" htmlFor="em">Email</label>
          <input id="em" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required={LIVE} placeholder="you@thecookout.app" />
        </div>
        {!forgot && (
          <div className="field">
            <label className="label" htmlFor="pw">Password</label>
            <div className="row" style={{ gap: 6 }}>
              <input id="pw" className="input" type={show ? 'text' : 'password'} autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required={LIVE} placeholder="Your password" />
              <button type="button" className="btn icon" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}><Icon name={show ? 'eye' : 'lock'} /></button>
            </div>
          </div>
        )}
        {err && <div className="notice bad" role="alert"><Icon name="alert" />{err}</div>}
        {sent && <div className="notice ok"><Icon name="check" />If that email is on the team, a reset link is on its way.</div>}
        <button className="btn primary lg" disabled={busy}>{busy ? 'One moment…' : forgot ? 'Send reset link' : 'Sign in'}</button>
        <button type="button" className="btn ghost" onClick={() => { setForgot(!forgot); setErr(null); setSent(false); }}>{forgot ? 'Back to sign in' : 'Forgot password?'}</button>
      </form>
      <div className="row small muted" style={{ gap: 8 }}><Icon name="shield" size={15} />Two-step sign-in required · Session ends when you close the tab</div>
    </Frame>
  );
}

export function Mfa({ resolver }: { resolver: MultiFactorResolver }) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    const r = await verifyCode(resolver, code);
    setBusy(false); if (r) { setErr(r); setCode(''); }
  };
  return (
    <Frame>
      <div className="eyebrow">Step 2 of 2</div>
      <h1 className="title" style={{ fontSize: 52 }}>Enter your code.</h1>
      <p className="muted" style={{ margin: 0 }}>Open your authenticator app and type the 6-digit code for The Cookout Admin.</p>
      <form className="col" style={{ gap: 14 }} onSubmit={submit}>
        <input className="input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus aria-label="6-digit code" />
        {err && <div className="notice bad" role="alert"><Icon name="alert" />{err}</div>}
        <button className="btn primary lg" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify'}</button>
        <button type="button" className="btn ghost" onClick={backToSignIn}>Use a different account</button>
      </form>
    </Frame>
  );
}

export function Enroll({ email }: { email: string }) {
  const [setup, setSetup] = useState<{ secret: TotpSecret; uri: string; key: string } | null>(null);
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void startEnroll().then(async (r) => {
      if (typeof r === 'string') { setErr(r); return; }
      setSetup(r); setQr(await QRCode.toDataURL(r.uri, { margin: 1, width: 220, color: { dark: '#17110F', light: '#FFFFFF' } }));
    });
  }, []);
  return (
    <Frame>
      <div className="eyebrow">One-time setup · {email}</div>
      <h1 className="title" style={{ fontSize: 48 }}>Turn on two-step sign-in.</h1>
      <p className="muted" style={{ margin: 0 }}>Admins can approve events, refund money and suspend accounts, so a password alone isn’t enough. Scan this with Google Authenticator, 1Password, Authy or any authenticator app.</p>
      {setup && (
        <div className="row card pad" style={{ gap: 18, alignItems: 'center' }}>
          {qr && <img src={qr} width={150} height={150} alt="QR code to add The Cookout Admin to your authenticator app" style={{ borderRadius: 12 }} />}
          <div className="col grow" style={{ gap: 6 }}>
            <div className="label" style={{ margin: 0 }}>Can’t scan? Enter this key</div>
            <div className="mono" style={{ wordBreak: 'break-all', fontSize: 14 }}>{setup.key.match(/.{1,4}/g)?.join(' ')}</div>
          </div>
        </div>
      )}
      <form className="col" style={{ gap: 14 }} onSubmit={async (e) => {
        e.preventDefault(); if (!setup) return; setBusy(true); setErr(null);
        const r = await finishEnroll(setup.secret, code); setBusy(false); if (r) setErr(r);
      }}>
        <input className="input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="6-digit code" placeholder="••••••" disabled={!setup} />
        {err && <div className="notice bad" role="alert"><Icon name="alert" />{err}</div>}
        <button className="btn primary lg" disabled={busy || !setup || code.length !== 6}>{busy ? 'Saving…' : 'Turn it on'}</button>
        <button type="button" className="btn ghost" onClick={() => void signOut()}>Sign out</button>
      </form>
    </Frame>
  );
}

export function Denied({ email, reason }: { email: string; reason: string }) {
  return (
    <Frame>
      <div className="eyebrow">Signed in as {email}</div>
      <h1 className="title" style={{ fontSize: 56 }}>No access.</h1>
      <div className="notice bad"><Icon name="ban" />{reason}</div>
      <p className="muted" style={{ margin: 0 }}>Should you be on the team? Ask the owner to add this email in Settings → Team, then sign in again.</p>
      <button className="btn ink lg" onClick={() => void signOut()}>Sign out</button>
    </Frame>
  );
}

export function Loading() {
  return <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><span className="brand-mark" style={{ width: 54, height: 54, animation: 'pulse 1.2s infinite' }}><Logo size={32} /></span></div>;
}
