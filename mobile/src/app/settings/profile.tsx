import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, Button, Chip, Field, Header, Row, Screen, Txt, tap } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { INTERESTS } from '@/data/types';
import { useTheme } from '@/theme/ThemeProvider';

export default function EditProfile() {
  const me = useMe()!;
  const { c } = useTheme();
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio ?? '');
  const [area, setArea] = useState(me.area);
  const [avatarUri, setAvatar] = useState(me.avatarUri);
  const [interests, setInterests] = useState(me.interests);
  const [groupName, setGroupName] = useState(me.groupName ?? '');
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled) setAvatar(r.assets[0].uri);
  };
  return (
    <Screen>
      <Header title="Edit profile" />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={pick} style={{ alignSelf: 'center' }} accessibilityLabel="Change photo">
          <Avatar name={name} uri={avatarUri} size={104} />
          <View style={{ position: 'absolute', right: 0, bottom: 2, width: 34, height: 34, borderRadius: 17, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: c.bg }}><Ionicons name="camera" size={15} color={c.bg} /></View>
        </Pressable>
        <Field label="Name" value={name} onChangeText={setName} />
        {me.role !== 'guest' && <Field label="Host as a group (optional)" value={groupName} onChangeText={setGroupName} placeholder="Church, club or team name" hint="Your events will show this name instead of yours." />}
        <Field label="Area" value={area} onChangeText={setArea} placeholder="Neighborhood or city" />
        <Field label="Bio" value={bio} onChangeText={setBio} multiline placeholder="What should guests know about you?" maxLength={240} />
        <Txt v="label" muted>Interests</Txt>
        <Row gap={8} style={{ flexWrap: 'wrap' }}>
          {INTERESTS.map((i) => <Chip key={i} label={i} active={interests.includes(i)} onPress={() => setInterests(interests.includes(i) ? interests.filter((x) => x !== i) : [...interests, i])} />)}
        </Row>
        <Button title="Save changes" disabled={name.trim().length < 2} onPress={() => { useApp.getState().updateMe({ name: name.trim(), bio: bio.trim(), area: area.trim(), avatarUri, interests, groupName: groupName.trim() || undefined }); tap('success'); router.back(); }} />
      </ScrollView>
    </Screen>
  );
}
