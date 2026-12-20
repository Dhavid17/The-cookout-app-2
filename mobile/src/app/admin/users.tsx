import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Chip, Field, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { Sheet } from '@/components/Sheet';
import { PLAN_FEATURES, useApp } from '@/store/app';
import { useTheme } from '@/theme/ThemeProvider';
import type { Role, User } from '@/data/types';

export default function Users() {
  const { c } = useTheme();
  const users = useApp((s) => s.users);
  const meId = useApp((s) => s.meId);
  const [q, setQ] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [sel, setSel] = useState<User | null>(null);
  const list = users.filter((u) => (role === 'all' || u.role === role) && `${u.name} ${u.email} ${u.groupName ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const live = sel ? users.find((u) => u.id === sel.id) ?? null : null;
  return (
    <Screen>
      <Header title="Users" sub={`${users.length} accounts`} />
      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        <Field value={q} onChangeText={setQ} placeholder="Search name or email" right={<Ionicons name="search" size={18} color={c.muted} />} />
        <Row gap={8}>{(['all', 'guest', 'host', 'admin'] as const).map((r) => <Chip key={r} label={r[0].toUpperCase() + r.slice(1)} active={role === r} onPress={() => setRole(r)} />)}</Row>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 4, paddingBottom: 60 }}>
        {list.map((u) => (
          <Pressable accessibilityRole="button" key={u.id} onPress={() => setSel(u)}>
            <Row gap={12} style={{ paddingVertical: 10, opacity: u.suspended ? 0.5 : 1 }}>
              <Avatar name={u.name} uri={u.avatarUri} size={42} />
              <View style={{ flex: 1 }}><Txt v="h3" numberOfLines={1}>{u.name}</Txt><Txt v="small" muted numberOfLines={1}>{u.email}</Txt></View>
              {u.suspended ? <Pill tone="ink" label="Suspended" /> : <Pill tone={u.role === 'host' ? 'accent' : u.role === 'admin' ? 'ink' : 'soft'} label={u.role === 'host' ? `Host · ${PLAN_FEATURES[u.plan].label}` : u.role} />}
            </Row>
          </Pressable>
        ))}
      </ScrollView>
      <Sheet visible={!!live} onClose={() => setSel(null)} title={live?.name} sub={live?.email}>
        {live && live.id !== meId && (
          <>
            <Txt v="label" muted>Role</Txt>
            <Row gap={8}>{(['guest', 'host', 'admin'] as const).map((r) => <Chip key={r} label={r} active={live.role === r} onPress={() => useApp.getState().setRole(live.id, r)} />)}</Row>
            <Button kind={live.suspended ? 'secondary' : 'danger'} title={live.suspended ? 'Restore account' : 'Suspend account'} icon={live.suspended ? 'refresh' : 'ban-outline'} onPress={() => useApp.getState().setSuspended(live.id, !live.suspended)} />
          </>
        )}
        {live?.id === meId && <Txt muted>This is you.</Txt>}
      </Sheet>
    </Screen>
  );
}
