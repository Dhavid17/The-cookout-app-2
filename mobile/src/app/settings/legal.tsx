import React from 'react';
import { Linking, ScrollView } from 'react-native';
import { Card, Header, ListRow, Screen, Txt, Divider } from '@/components/ui';

const SITE = 'https://the-cookout-92ffe.web.app';

export default function Legal() {
  return (
    <Screen>
      <Header title="Terms & privacy" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
        <Txt muted>The full documents live on our website so they’re always up to date.</Txt>
        <Card style={{ paddingVertical: 4 }}>
          <ListRow icon="document-text-outline" title="Terms of service" onPress={() => Linking.openURL(`${SITE}/terms`)} />
          <Divider />
          <ListRow icon="lock-closed-outline" title="Privacy policy" onPress={() => Linking.openURL(`${SITE}/privacy`)} />
          <Divider />
          <ListRow icon="trash-outline" title="Delete account (web)" onPress={() => Linking.openURL(`${SITE}/delete-account`)} />
        </Card>
        <Txt v="h3">In plain words</Txt>
        <Txt muted>We use your location only to show events and food trucks near you. Payments are handled by Stripe — we never see or store your card number. Hosts see your name on their guest list. You can delete your account and data at any time from Settings.</Txt>
      </ScrollView>
    </Screen>
  );
}
