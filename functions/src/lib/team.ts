/** Co-hosts. A manager can edit the event and run the door; a door helper can only check guests in. */
export type CohostRole = 'manager' | 'door';
export type Cohost = { uid: string; role: CohostRole; name?: string };
type Ev = { hostId?: string; cohosts?: Cohost[] } | undefined;

export const roleOf = (e: Ev, uid: string): 'host' | CohostRole | null =>
  !e ? null : e.hostId === uid ? 'host' : (e.cohosts ?? []).find((c) => c.uid === uid)?.role ?? null;
export const canDoor = (e: Ev, uid: string) => roleOf(e, uid) !== null;
export const canManage = (e: Ev, uid: string) => { const r = roleOf(e, uid); return r === 'host' || r === 'manager'; };
export const MAX_COHOSTS = 10;
