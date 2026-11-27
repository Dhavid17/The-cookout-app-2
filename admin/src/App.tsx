import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Shell } from '@/components/Shell';
import { initSession, useSession } from '@/auth/session';
import { useData } from '@/data/store';
import { Denied, Enroll, Loading, Mfa, SignIn } from '@/pages/Auth';
import { Overview } from '@/pages/Overview';
import { Review } from '@/pages/Review';
import { Orders } from '@/pages/Orders';
import { Events } from '@/pages/Events';
import { People } from '@/pages/People';
import { Reports, Reviews, Support } from '@/pages/Inbox';
import { Audit, Broadcast, Settings } from '@/pages/More';

export function App() {
  const s = useSession();
  const ready = useData((d) => d.ready);
  useEffect(() => { void initSession(); }, []);
  if (s.state === 'loading') return <Loading />;
  if (s.state === 'signedOut') return <SignIn note={s.note} />;
  if (s.state === 'mfa') return <Mfa resolver={s.resolver} />;
  if (s.state === 'enroll') return <Enroll email={s.email} />;
  if (s.state === 'denied') return <Denied email={s.email} reason={s.reason} />;
  if (!ready) return <Loading />;
  return (
    <HashRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/review" element={<Review />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/events" element={<Events />} />
          <Route path="/people" element={<People />} />
          <Route path="/support" element={<Support />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/reviews" element={<Reviews />} />
          <Route path="/broadcast" element={<Broadcast />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </HashRouter>
  );
}
