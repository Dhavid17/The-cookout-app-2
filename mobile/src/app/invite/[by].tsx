/** Someone's invite link (thecookout://invite/<their id>): remember who invited you, then carry on into the app. */
import { useEffect } from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useApp } from '@/store/app';
import { useCommunity } from '@/store/community';

export default function InviteLink() {
  const { by } = useLocalSearchParams<{ by: string }>();
  const signedIn = useApp((s) => !!s.meId);
  useEffect(() => { if (by && /^[A-Za-z0-9_-]{1,64}$/.test(by)) void useCommunity.getState().claimReferral(by); }, [by]);
  return <Redirect href={signedIn ? '/discover' : '/sign-in'} />;
}
