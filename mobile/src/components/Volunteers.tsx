/**
 * Volunteers, both sides.
 * - `VolunteerSection` (event page): guests see the open shifts, apply with the Volunteers Form, and see where
 *   their request stands (sent, confirmed, not this time) with a way to withdraw.
 * - `HostVolunteers` (event dashboard): the host reviews requests (Pending / Team / Declined, as in the Figma
 *   design), opens the full form, accepts or declines, messages volunteers, and adds or removes shifts.
 */
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Card, Empty, IconBtn, Pill, Row, Segmented, Txt, tap } from './ui';
import { ConfirmSheet, Sheet } from './Sheet';
import { useApp, useMe } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import { relTime } from '@/lib/format';
import type { CookoutEvent, VolunteerApp } from '@/data/types';

const LEVEL = { beginner: 'Beginner', experienced: 'Experienced' } as const;

export function VolunteerSection({ e, isOwner }: { e: CookoutEvent; isOwner: boolean }) {
  const me = useMe()!;
  const { c } = useTheme();
  const app = useApp((s) => s.volunteerApps.find((a) => a.id === `${e.id}_${me.id}`));
  const [confirm, setConfirm] = useState(false);
  if (e.volunteerRoles.length === 0) return null;
  const myRole = app ? e.volunteerRoles.find((r) => r.id === app.roleId) : undefined;
  const active = app && (app.status === 'pending' || app.status === 'approved');

  return (
    <View style={{ gap: 12 }}>
      <Txt v="h2">Lend a hand</Txt>
      {isOwner ? <Txt muted>Guests can apply for these shifts. Review requests in your event dashboard.</Txt>
        : !active && <Txt muted>The host is looking for volunteers. Pick a shift and fill in a short form.</Txt>}

      {!isOwner && app && active && (
        <Card style={{ gap: 10, borderWidth: 2, borderColor: app.status === 'approved' ? c.success : c.accent }}>
          <Row gap={10}>
            <Ionicons name={app.status === 'approved' ? 'checkmark-circle' : 'time'} size={26} color={app.status === 'approved' ? c.success : c.accent} />
            <View style={{ flex: 1 }}>
              <Txt v="h3">{app.status === 'approved' ? 'You’re on the team' : 'Request sent'}</Txt>
              <Txt v="small" muted>{myRole ? `${myRole.title} · ${myRole.shift}` : 'Your shift'}{app.status === 'pending' ? ' · waiting for the host' : ''}</Txt>
            </View>
          </Row>
          <Row gap={10}>
            <Button small kind="secondary" style={{ flex: 1 }} icon="chatbubble-outline" title="Message host" onPress={() => router.push(`/chat/${useApp.getState().openThread(e.hostId)}`)} />
            <Button small kind="ghost" style={{ flex: 1 }} title="Withdraw" onPress={() => setConfirm(true)} />
          </Row>
        </Card>
      )}
      {!isOwner && app?.status === 'declined' && <Txt v="small" muted>The host couldn’t fit you on {myRole?.title ?? 'that shift'}. You can apply for another one.</Txt>}

      {e.volunteerRoles.map((r) => {
        const full = r.takenBy.length >= r.slots;
        const mine = app?.roleId === r.id && active;
        const triedThis = app?.roleId === r.id && app.status === 'declined';
        return (
          <Card key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Txt v="h3">{r.title}</Txt>
              <Txt v="small" muted>{r.shift} · {full ? 'Full' : `${r.slots - r.takenBy.length} of ${r.slots} spots open`}</Txt>
            </View>
            {!isOwner && !active && (
              <Button small kind="ink" title={full ? 'Full' : 'Apply'} disabled={full || triedThis} onPress={() => { tap(); router.push(`/volunteer/${e.id}?role=${r.id}`); }} />
            )}
            {!isOwner && mine && <Pill tone={app?.status === 'approved' ? 'green' : 'soft'} label={app?.status === 'approved' ? 'Yours' : 'Requested'} />}
          </Card>
        );
      })}

      <ConfirmSheet
        visible={confirm} onClose={() => setConfirm(false)} danger
        title="Withdraw from volunteering?" body={app?.status === 'approved' ? 'Your spot opens up for someone else and the host is told.' : 'Your request to the host is cancelled.'}
        confirm="Withdraw" onConfirm={() => { setConfirm(false); useApp.getState().withdrawVolunteer(e.id); }}
      />
    </View>
  );
}

function Detail({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return <View style={{ gap: 2 }}><Txt v="label" muted>{label}</Txt><Txt>{value}</Txt></View>;
}

export function HostVolunteers({ e, onAddRole }: { e: CookoutEvent; onAddRole: () => void }) {
  const { c } = useTheme();
  const apps = useApp((s) => s.volunteerApps.filter((a) => a.eventId === e.id && a.status !== 'withdrawn'));
  const users = useApp((s) => s.users);
  const [tab, setTab] = useState<'pending' | 'approved' | 'declined'>('pending');
  const [open, setOpen] = useState<VolunteerApp | null>(null);
  const [removeRole, setRemoveRole] = useState<string | null>(null);
  const ended = new Date(e.end).getTime() < Date.now();
  const list = apps.filter((a) => a.status === tab).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const roleOf = (a: VolunteerApp) => e.volunteerRoles.find((r) => r.id === a.roleId);
  const count = (s: VolunteerApp['status']) => apps.filter((a) => a.status === s).length;
  const decide = (a: VolunteerApp, accept: boolean) => { tap(accept ? 'success' : 'light'); useApp.getState().respondVolunteer(a.id, accept); setOpen(null); };

  return (
    <View style={{ gap: 12 }}>
      <Txt v="h2">Shifts</Txt>
      {e.volunteerRoles.length === 0 && <Empty icon="hand-right-outline" title="No volunteer shifts yet" body="Post a shift and guests can apply from your event page with the Volunteers Form." />}
      {e.volunteerRoles.map((r) => (
        <Card key={r.id} style={{ gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}><Txt v="h3">{r.title}</Txt><Txt v="small" muted>{r.shift}</Txt></View>
            <Pill tone={r.takenBy.length >= r.slots ? 'green' : 'soft'} label={`${r.takenBy.length}/${r.slots} filled`} />
            {!ended && <IconBtn name="trash-outline" size={34} label={`Remove ${r.title}`} onPress={() => setRemoveRole(r.id)} />}
          </Row>
        </Card>
      ))}
      {!ended && <Button kind="ghost" icon="add" title="Add a volunteer shift" onPress={onAddRole} />}

      <Txt v="h2" style={{ marginTop: 8 }}>Volunteer requests</Txt>
      <Segmented value={tab} onChange={setTab} options={[
        { value: 'pending', label: `Pending${count('pending') ? ` (${count('pending')})` : ''}` },
        { value: 'approved', label: `Team (${count('approved')})` },
        { value: 'declined', label: 'Declined' },
      ]} />
      {list.length === 0 ? (
        <Txt muted center style={{ paddingVertical: 20 }}>{tab === 'pending' ? 'No requests waiting.' : tab === 'approved' ? 'Nobody confirmed yet.' : 'Nobody declined.'}</Txt>
      ) : list.map((a) => {
        const r = roleOf(a);
        const u = users.find((x) => x.id === a.userId);
        return (
          <Card key={a.id} style={{ gap: 10 }}>
            <Row gap={10}>
              <Avatar name={a.form.name} uri={u?.avatarUri} size={42} />
              <View style={{ flex: 1 }}>
                <Txt v="h3">{a.form.name}</Txt>
                <Txt v="small" muted>{r ? r.title : 'Removed shift'} · {relTime(a.createdAt)}</Txt>
              </View>
              <Pill tone="soft" label={a.form.preferredRole === 'lead' ? 'Wants to lead' : LEVEL[a.form.level]} />
            </Row>
            {a.form.skills.length > 0 && <Txt v="small" muted numberOfLines={2}>{a.form.skills.join(' · ')}</Txt>}
            <Row gap={8}>
              <Button small kind="secondary" style={{ flex: 1 }} title="View details" onPress={() => setOpen(a)} />
              {a.status === 'pending' && !ended && <>
                <Button small kind="ghost" style={{ flex: 1 }} title="Decline" onPress={() => decide(a, false)} />
                <Button small style={{ flex: 1 }} title="Accept" onPress={() => decide(a, true)} />
              </>}
              {a.status === 'approved' && <IconBtn name="chatbubble-outline" size={40} label={`Message ${a.form.name}`} onPress={() => router.push(`/chat/${useApp.getState().openThread(a.userId)}`)} />}
            </Row>
          </Card>
        );
      })}

      <Sheet visible={!!open} onClose={() => setOpen(null)} title={open?.form.name} sub={open ? `${roleOf(open)?.title ?? 'Removed shift'} · ${roleOf(open)?.shift ?? ''}` : undefined}>
        {open && (
          <View style={{ gap: 12 }}>
            <Row gap={10}>
              <Button small kind="secondary" style={{ flex: 1 }} icon="call-outline" title="Call" onPress={() => Linking.openURL(`tel:${open.form.phone.replace(/[^+0-9]/g, '')}`)} />
              <Button small kind="secondary" style={{ flex: 1 }} icon="chatbubble-outline" title="Message" onPress={() => { const id = open.userId; setOpen(null); router.push(`/chat/${useApp.getState().openThread(id)}`); }} />
            </Row>
            <Row gap={16} style={{ flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <Detail label="Phone" value={open.form.phone} />
              <Detail label="Email" value={open.form.email} />
              <Detail label="City" value={[open.form.city, open.form.state].filter(Boolean).join(', ')} />
            </Row>
            <Detail label="Emergency contact" value={`${open.form.emergencyName} (${open.form.emergencyRelation}) · ${open.form.emergencyPhone}`} />
            <Detail label="Experience" value={`${LEVEL[open.form.level]} · ${open.form.volunteeredBefore ? 'Has volunteered before' : 'First time volunteering'}${open.form.preferredRole === 'lead' ? ' · Happy to lead' : ''}`} />
            <Detail label="About their experience" value={open.form.experienceNote} />
            <Detail label="Interests" value={open.form.areas.join(', ')} />
            <Detail label="Skills" value={open.form.skills.join(', ')} />
            {open.status === 'pending' && !ended && (
              <Row gap={10}>
                <Button kind="ghost" style={{ flex: 1 }} title="Decline" onPress={() => decide(open, false)} />
                <Button style={{ flex: 1 }} title="Accept" onPress={() => decide(open, true)} />
              </Row>
            )}
            {open.status === 'approved' && !ended && <Button kind="ghost" title="Take off the team" onPress={() => decide(open, false)} />}
            {open.status === 'declined' && !ended && <Button kind="secondary" title="Accept after all" onPress={() => decide(open, true)} />}
          </View>
        )}
      </Sheet>
      <ConfirmSheet
        visible={!!removeRole} onClose={() => setRemoveRole(null)} danger
        title="Remove this shift?" body="Anyone who applied or was confirmed for it is told it was taken down."
        confirm="Remove shift" onConfirm={() => { if (removeRole) useApp.getState().removeVolunteerRole(e.id, removeRole); setRemoveRole(null); }}
      />
      {apps.length > 0 && <Txt v="small" muted center>Phone numbers and emergency contacts are only for organizing this event.</Txt>}
      <View style={{ height: 4, backgroundColor: c.bg }} />
    </View>
  );
}
