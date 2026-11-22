import React from 'react';
import { View } from 'react-native';
import { Screen, Txt } from '@/components/ui';
import { TicketsList } from '@/components/TicketsList';

export default function TicketsTab() {
  return (
    <Screen>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Txt v="display">My Tickets</Txt>
      </View>
      <TicketsList />
    </Screen>
  );
}
