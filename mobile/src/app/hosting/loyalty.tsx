/** The host's loyalty card: buy N plates, get one free. Guests see their stamps on your events. */
import React from 'react';
import { ScrollView } from 'react-native';
import { Card, Chip, Header, Row, Screen, Txt } from '@/components/ui';
import { LoyaltyCardView } from '@/components/Trust';
import { useMe } from '@/store/app';
import { useMore } from '@/store/more';

export default function Loyalty() {
  const me = useMe();
  if (!me) return null;
  const every = me.loyalty?.every ?? 0;
  return (
    <Screen>
      <Header title="Loyalty card" sub="Bring regulars back" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 16 }}>
        <Txt muted>Every paid plate earns a stamp. When the card is full, the guest’s next plate from you is free (you cover that plate; the service fee still applies). Stamps carry across all your events.</Txt>
        <Card style={{ gap: 10 }}>
          <Txt v="h3">Free plate after</Txt>
          <Row gap={8} style={{ flexWrap: 'wrap' }}>
            {[0, 5, 8, 10].map((n) => <Chip key={n} label={n ? `${n} plates` : 'Off'} active={every === n} onPress={() => useMore.getState().setLoyalty(n)} />)}
          </Row>
        </Card>
        {every > 0 && (
          <>
            <Txt v="h3">What guests see</Txt>
            <LoyaltyCardView every={every} stamps={Math.max(1, every - 2)} ready={false} hostName={me.groupName ?? me.name} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
