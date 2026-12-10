import type { CookoutEvent, Plan } from '@/data/types';

/** Events a host on the Free plan can create. The 4th needs Silver or higher. Matches functions/src/lib/plans.ts. */
export const FREE_EVENT_LIMIT = 3;

/** Every event the host has made counts (drafts, past and cancelled ones too); only events the team rejected don't. */
export const countsTowardLimit = (e: Pick<CookoutEvent, 'status'>) => e.status !== 'rejected';

export function freeEventsUsed(events: Pick<CookoutEvent, 'hostId' | 'status' | 'id'>[], hostId: string) {
  return events.filter((e) => e.hostId === hostId && !e.id.startsWith('local_') && countsTowardLimit(e)).length;
}

export const needsUpgradeForNewEvent = (plan: Plan, used: number) => plan === 'free' && used >= FREE_EVENT_LIMIT;
