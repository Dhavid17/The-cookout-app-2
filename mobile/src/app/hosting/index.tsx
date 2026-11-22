import React from 'react';
import { Screen } from '@/components/ui';
import { HostDashboard } from '@/components/HostDashboard';

/** Host dashboard as a pushed screen — used by admins who also host. */
export default function HostingHome() {
  return <Screen><HostDashboard showBack /></Screen>;
}
