/** Ask local cooks for catering quotes. */
import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Button, Chip, Field, Header, Row, Screen, Txt } from '@/components/ui';
import { useMe } from '@/store/app';
import { useCommunity } from '@/store/community';
import { DIET_LABEL, type DietTag } from '@/data/types';

export default function NewCatering() {
  const me = useMe();
  const [occasion, setOccasion] = useState('');
  const [date, setDate] = useState(new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10));
  const [headcount, setHeadcount] = useState('30');
  const [budget, setBudget] = useState('');
  const [area, setArea] = useState((me?.area ?? '').split(',')[0]);
  const [notes, setNotes] = useState('');
  const [diet, setDiet] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const okDate = /^\d{4}-\d{2}-\d{2}$/.test(date) && new Date(date).getTime() > Date.now() - 86400000;
  const n = Number(headcount);
  const ready = occasion.trim().length >= 2 && okDate && n >= 5 && area.trim().length >= 2;
  return (
    <Screen>
      <Header title="Ask for quotes" sub="Cooks near you reply with a price" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 12 }} keyboardShouldPersistTaps="handled">
        <Field label="What’s the occasion?" value={occasion} onChangeText={setOccasion} placeholder="Family reunion, office lunch, graduation" maxLength={60} />
        <Row gap={10}>
          <Field style={{ flex: 1 }} label="Date" value={date} onChangeText={setDate} placeholder="2027-03-14" keyboardType="numbers-and-punctuation" error={date && !okDate ? 'Use a future date like 2027-03-14' : undefined} />
          <Field style={{ flex: 1 }} label="How many people" value={headcount} onChangeText={(t) => setHeadcount(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" error={headcount && n < 5 ? 'At least 5' : undefined} />
        </Row>
        <Row gap={10}>
          <Field style={{ flex: 1 }} label="Neighborhood" value={area} onChangeText={setArea} maxLength={60} />
          <Field style={{ flex: 1 }} label="Budget ($, optional)" value={budget} onChangeText={(t) => setBudget(t.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" />
        </Row>
        <Txt v="small" muted>Diet needs</Txt>
        <Row gap={6} style={{ flexWrap: 'wrap' }}>
          {(Object.keys(DIET_LABEL) as DietTag[]).map((d) => <Chip key={d} label={DIET_LABEL[d]} active={diet.includes(d)} onPress={() => setDiet(diet.includes(d) ? diet.filter((x) => x !== d) : [...diet, d])} />)}
        </Row>
        <Field label="Anything else" value={notes} onChangeText={setNotes} multiline maxLength={600} placeholder="Menu ideas, serving style, setup, allergies" />
        <Button title="Send to cooks nearby" icon="paper-plane-outline" disabled={!ready} loading={busy} onPress={async () => {
          setBusy(true);
          const id = await useCommunity.getState().postCatering({ occasion: occasion.trim(), date, headcount: n, budget: Number(budget) || 0, area: area.trim(), notes: notes.trim() || undefined, diet });
          setBusy(false);
          if (id) router.replace(`/catering/${id}`);
        }} />
      </ScrollView>
    </Screen>
  );
}
