import { useT } from '@/lib/i18n';
import React from 'react';
import { ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Avatar, Button, Card, Divider, IconBtn, ListRow, Pill, Row, Screen, Segmented, Txt, tap } from '@/components/ui';
import { useMore } from '@/store/more';
import { useApp, useMe, PLAN_FEATURES } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';

export default function Me() {
  const me = useMe()!;
  const t = useT();
  const friendList = useMore((st) => st.friends);
  const friendCount = friendList.filter((f) => f.status === 'accepted' && !!me && f.members.includes(me.id)).length;
  const friendReqs = friendList.filter((f) => f.status === 'pending' && f.to === me?.id).length;
  const helping = useApp((st) => st.events.filter((e) => e.cohosts?.some((x) => x.uid === st.meId) && new Date(e.end).getTime() > Date.now() && e.status !== 'cancelled').length);
  const { c, isDark } = useTheme();
  const themePref = useApp((s) => s.themePref);
  const myShifts = useApp((s) => s.volunteerApps.filter((a) => a.userId === s.meId && (a.status === 'pending' || a.status === 'approved')).length);
  const myPro = useApp((s) => s.pros.find((p) => p.id === s.meId));
  const bookingsWaiting = useApp((s) => s.bookings.filter((b) => b.proId === s.meId && b.status === 'pending').length);
  const tickets = useApp((s) => s.tickets.filter((t) => t.userId === s.meId).length);
  const saved = useApp((s) => (s.saved[s.meId ?? ''] ?? []).length);
  const hostOnboarded = useApp((s) => !!s.hostOnboarded[me.id]);
  const isHost = me.role === 'host' || (me.role === 'admin' && hostOnboarded);
  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 130 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt v="display">Me</Txt>
          <Row gap={8}>
            <IconBtn name={isDark ? 'sunny-outline' : 'moon-outline'} label={isDark ? 'Switch to light mode' : 'Switch to dark mode'} onPress={() => { tap(); useApp.getState().setTheme(isDark ? 'light' : 'dark'); }} />
            <IconBtn name="settings-outline" label="Settings" onPress={() => router.push('/settings')} />
          </Row>
        </Row>
        <Animated.View entering={FadeInDown.springify().damping(18)}>
          <Card style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
            <Avatar name={me.name} uri={me.avatarUri} size={68} />
            <View style={{ flex: 1, gap: 4 }}>
              <Txt v="h2">{me.name}</Txt>
              <Txt v="small" muted>{me.email}</Txt>
              <Row gap={6}>
                <Pill tone={me.role === 'admin' ? 'ink' : me.role === 'host' ? 'accent' : 'soft'} label={me.role === 'admin' ? 'Admin' : me.role === 'host' ? `Host · ${PLAN_FEATURES[me.plan].label}` : 'Guest'} />
                {!!me.area && <Pill tone="soft" icon="location-outline" label={me.area} />}
              </Row>
            </View>
            <IconBtn name="create-outline" label="Edit profile" onPress={() => router.push('/settings/profile')} />
          </Card>
        </Animated.View>

        <Row gap={10}>
          <Card style={{ flex: 1, padding: 14 }}><Txt v="h1">{tickets}</Txt><Txt v="small" muted>Tickets & RSVPs</Txt></Card>
          <Card style={{ flex: 1, padding: 14 }}><Txt v="h1">{saved}</Txt><Txt v="small" muted>Saved events</Txt></Card>
        </Row>

        <Card style={{ paddingVertical: 4 }}>
          {me.role !== 'guest' && <><ListRow icon="ticket-outline" title="My Tickets" sub="Plates, tickets and QR codes" onPress={() => router.push('/my-tickets')} /><Divider /></>}
          <ListRow icon="bookmark-outline" title="Saved" sub="Events you bookmarked" onPress={() => router.push('/saved')} />
          <Divider />
          <ListRow icon="heart-outline" title="Following" sub={`${me.following?.length ?? 0} host${me.following?.length === 1 ? '' : 's'} you follow`} onPress={() => router.push('/following')} />
          <Divider />
          <ListRow icon="gift-outline" title={t('Invite friends, get free fees')} sub={(me.feeCredits ?? 0) > 0 ? `${me.feeCredits} free fee${me.feeCredits === 1 ? '' : 's'} waiting` : 'You both save on your next order'} onPress={() => router.push('/invite')} />
          <Divider />
          <ListRow icon="restaurant-outline" title={t('Catering requests')} sub="Food for a party? Get quotes from cooks near you" onPress={() => router.push('/catering')} />
          <Divider />
          <ListRow icon="map-outline" title={t('Neighborhoods')} sub={me.followAreas?.length ? `Following ${me.followAreas.length}` : 'Follow the places you go'} onPress={() => router.push('/areas')} />
          <Divider />
          <ListRow icon="people-circle-outline" title={t('Friends')} sub={friendReqs ? `${friendReqs} request${friendReqs === 1 ? '' : 's'} waiting` : `${friendCount} friend${friendCount === 1 ? '' : 's'} on Cookout`} onPress={() => router.push('/friends')} />
          <Divider />
          {helping > 0 && <><ListRow icon="qr-code-outline" title="Events I help with" sub={`${helping} event${helping === 1 ? '' : 's'} · scan tickets at the door`} onPress={() => router.push('/helping')} /><Divider /></>}
          <ListRow icon="notifications-outline" title="Notifications" onPress={() => router.push('/notifications')} />
          <Divider />
          <View style={{ paddingHorizontal: 14, paddingVertical: 10, gap: 10 }}>
            <Txt v="label" muted>Appearance</Txt>
            <Segmented value={themePref} onChange={(t) => { tap(); useApp.getState().setTheme(t); }} options={[{ value: 'system', label: 'Auto', icon: 'phone-portrait-outline' }, { value: 'light', label: 'Light', icon: 'sunny-outline' }, { value: 'dark', label: 'Dark', icon: 'moon-outline' }]} />
          </View>
          <Divider />
          <ListRow icon="bus-outline" title="Trucks near you" sub="Food trucks serving right now" onPress={() => router.push('/trucks')} />
          <Divider />
          <ListRow icon="hand-right-outline" title="My volunteering" sub={myShifts ? `${myShifts} shift${myShifts === 1 ? '' : 's'}` : 'Shifts you offered to help with'} onPress={() => router.push('/volunteering')} />
        </Card>

        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="briefcase-outline" title={myPro ? 'My business page' : 'Offer your services'} sub={myPro ? `${myPro.category} · ${myPro.listed ? 'listed' : 'hidden'}` : 'DJ, planner, caterer, photographer… get booked by hosts'} onPress={() => router.push(myPro ? `/pros/${me.id}` : '/pros/edit')} />
          <Divider />
          <ListRow icon="calendar-number-outline" title="Bookings" sub={bookingsWaiting ? `${bookingsWaiting} request${bookingsWaiting === 1 ? '' : 's'} waiting` : 'Requests for you and pros you booked'} onPress={() => router.push('/pros/bookings')} />
          <Divider />
          <ListRow icon="people-outline" title="Find a pro" sub="DJs, planners, caterers & more for your event" onPress={() => router.push('/pros')} />
        </Card>

        <Card tone={isHost ? 'surface' : 'ink'} style={{ paddingVertical: isHost ? 4 : 18, gap: 10 }}>
          {isHost ? (
            <>
              <ListRow icon="flame-outline" title="Host dashboard" sub="Your events, sales and guests" onPress={() => router.push(me.role === 'host' ? '/hostboard' : '/hosting')} />
              <Divider />
              <ListRow icon="add-circle-outline" title="Create an event" onPress={() => router.push('/hosting/create')} />
              <Divider />
              <ListRow icon="ribbon-outline" title="Loyalty card" sub={me.loyalty?.every ? `Buy ${me.loyalty.every}, get one free` : 'Off · bring regulars back'} onPress={() => router.push('/hosting/loyalty')} />
              <Divider />
              <ListRow icon="shield-checkmark-outline" title="Get verified" sub={me.idVerified ? `ID checked${me.badges?.length ? ` · ${me.badges.length} badge${me.badges.length === 1 ? '' : 's'}` : ''}` : 'ID check and food safety badges'} onPress={() => router.push('/trust')} />
              <Divider />
              <ListRow icon="diamond-outline" title="Plans" sub={`You’re on ${PLAN_FEATURES[me.plan].label}${me.trialEndsAt ? ' (free month)' : ''}`} onPress={() => router.push('/hosting/plans')} />
              <Divider />
              <ListRow icon="cash-outline" title="Payouts" sub={me.stripeConnected ? 'Bank connected' : 'Connect your bank'} onPress={() => router.push('/hosting/payouts')} />
              <Divider />
              <ListRow icon="person-outline" title="My public profile" onPress={() => router.push(`/hosts/${me.id}`)} />
            </>
          ) : (
            <>
              <Txt v="label" color={c.accent2}>Got a recipe people talk about?</Txt>
              <Txt v="h1" color={c.bg}>Host your own cookout.</Txt>
              <Txt color={c.bg} style={{ opacity: 0.8 }}>Post a flyer, sell plates, and get paid after the event. Your first month of Platinum is on us.</Txt>
              <Button title="Start hosting" icon="flame" onPress={() => router.push('/hosting/onboarding')} style={{ marginTop: 6 }} />
            </>
          )}
        </Card>

        {me.role === 'admin' && (
          <Card style={{ paddingVertical: 4 }}>
            <ListRow icon="shield-checkmark-outline" title="Admin console" onPress={() => router.push('/console')} />
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}

