import React from 'react';
import { Header, Screen } from '@/components/ui';
import { TicketsList } from '@/components/TicketsList';

export default function MyTickets() {
  return (
    <Screen>
      <Header title="My Tickets" />
      <TicketsList />
    </Screen>
  );
}
