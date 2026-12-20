/** Bring a friend: share your link; when they buy their first plate, you both get a service fee free. */
import React from 'react';
import { ScrollView, Share } from 'react-native';
import { Button, Card, Header, Row, Screen, Txt } from '@/components/ui';
import { useMe } from '@/store/app';
import { money } from '@/lib/format';

export default function Invite() {
  const me = useMe();
  if (!me) return null;
  const link = `https://the-cookout-92ffe.web.app/i/${me.id}`;
  const credits = me.feeCredits ?? 0;
  return (
    <Screen>
      <Header title="Bring a friend" sub="You both eat for less" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }}>
        <Card style={{ gap: 8 }}>
          <Txt v="h2">Your next fee is on us</Txt>
          <Txt muted>Send your link to a friend who isn’t on Cookout yet. When they buy their first plate, you both get one service fee ({money(2.5)}) waived. It comes off your next order automatically.</Txt>
        </Card>
        <Row gap={10}>
          <Card style={{ flex: 1, alignItems: 'center' }}><Txt v="h1">{credits}</Txt><Txt v="small" muted>Free fees waiting</Txt></Card>
          <Card style={{ flex: 1, alignItems: 'center' }}><Txt v="h1">{me.referrals ?? 0}</Txt><Txt v="small" muted>Friends who came</Txt></Card>
        </Row>
        <Button title="Share my link" icon="share-outline" onPress={() => Share.share({ message: `Come find plates and cookouts near us on Cookout. When you buy your first plate we both get a fee off: ${link}` })} />
        <Txt v="small" muted center>Works for new accounts in their first week. One reward per friend.</Txt>
      </ScrollView>
    </Screen>
  );
}
