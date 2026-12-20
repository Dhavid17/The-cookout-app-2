import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Card, Divider, Header, ListRow, Screen, Segmented, ToggleRow, Txt, Button } from '@/components/ui';
import { ConfirmSheet } from '@/components/Sheet';
import { useApp, useMe } from '@/store/app';
import { enablePush } from '@/services/notifications';
import Constants from 'expo-constants';
import { LIVE, SHOW_DEMO_TOOLS } from '@/services/config';
import { useT } from '@/lib/i18n';

export default function Settings() {
  const me = useMe();
  const theme = useApp((s) => s.themePref);
  const [out, setOut] = useState(false);
  const t = useT();
  if (!me) return null;
  const setNotif = (k: keyof typeof me.notif, v: boolean) => { if (v) enablePush(); useApp.getState().updateMe({ notif: { ...me.notif, [k]: v } }); };
  return (
    <Screen>
      <Header title={t('Settings')} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 20, paddingBottom: 60 }}>
        <Txt v="label" muted>{t('Language')}</Txt>
        <Segmented<'en' | 'es'> value={me.lang ?? 'en'} onChange={(v) => useApp.getState().updateMe({ lang: v })} options={[{ value: 'en', label: 'English' }, { value: 'es', label: 'Español' }]} />

        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="person-outline" title={t('Edit profile')} sub="Name, photo, area and interests" onPress={() => router.push('/settings/profile')} />
        </Card>

        <Txt v="label" muted>Notifications</Txt>
        <Card style={{ paddingVertical: 0 }}>
          <ToggleRow icon="chatbubble-outline" title={t('Messages')} value={me.notif.messages} onChange={(v) => setNotif('messages', v)} />
          <Divider />
          <ToggleRow icon="time-outline" title={t('Event changes')} sub="Time, place or cancelled" value={me.notif.eventChanges} onChange={(v) => setNotif('eventChanges', v)} />
          <Divider />
          <ToggleRow icon="location-outline" title={t('New events nearby')} sub="Weekly round-up" value={me.notif.nearby} onChange={(v) => setNotif('nearby', v)} />
          <Divider />
          <ToggleRow icon="hand-left-outline" title={t('Requests & RSVPs')} value={me.notif.requests} onChange={(v) => setNotif('requests', v)} />
          <Divider />
          <ListRow icon="chatbox-ellipses-outline" title={t('Text reminders')} sub={me.smsReminders ? `On · number ending ${me.phoneLast4 ?? ''}` : 'A text the day before and 2 hours before'} onPress={() => router.push('/settings/texts')} />
        </Card>

        <Txt v="label" muted>Appearance</Txt>
        <Segmented value={theme} onChange={(t) => useApp.getState().setTheme(t)} options={[{ value: 'system', label: 'Auto', icon: 'phone-portrait-outline' }, { value: 'light', label: 'Light', icon: 'sunny-outline' }, { value: 'dark', label: 'Dark', icon: 'moon-outline' }]} />

        <Txt v="label" muted>Privacy & safety</Txt>
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="ban-outline" title={t('Blocked people')} sub={`${me.blocked.length} blocked`} onPress={() => router.push('/settings/blocked')} />
        </Card>

        <Txt v="label" muted>Help</Txt>
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="compass-outline" title={t('Replay the app tour')} onPress={() => { useApp.getState().setTourDone('discover', false); router.replace({ pathname: '/discover', params: { tour: '1' } }); }} />
          <Divider />
          <ListRow icon="help-buoy-outline" title={t('Help & support')} onPress={() => router.push('/settings/help')} />
          <Divider />
          <ListRow icon="document-text-outline" title={t('Terms & privacy')} onPress={() => router.push('/settings/legal')} />
        </Card>

        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="log-out-outline" title={t('Sign out')} onPress={() => setOut(true)} right={<></>} />
          <Divider />
          <ListRow icon="trash-outline" title={t('Delete account')} danger onPress={() => router.push('/settings/delete-account')} />
        </Card>
        {SHOW_DEMO_TOOLS && <Button small kind="ghost" title="Reset demo data" onPress={() => { useApp.getState().resetDemo(); router.replace('/'); }} />}
        <Txt v="small" muted center>The Cookout App · v{Constants.expoConfig?.version ?? '2.0.0'}</Txt>
      </ScrollView>
      <ConfirmSheet visible={out} onClose={() => setOut(false)} title="Sign out?" body="You can sign back in any time. Your tickets stay safe." confirm="Sign out" onConfirm={async () => { if (LIVE) await (await import('@/services/auth')).signOut(); useApp.getState().signOut(); router.replace('/'); }} />
    </Screen>
  );
}
