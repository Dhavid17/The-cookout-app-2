/** One catering request: the requester compares quotes and books one; a cook sends or updates their quote. */
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Avatar, Button, Card, Empty, Field, Header, Pill, Row, Screen, Txt } from '@/components/ui';
import { useApp, useMe } from '@/store/app';
import { useCommunity } from '@/store/community';
import { useQuotesLive } from '@/services/livePosts';
import { money } from '@/lib/format';
import { DIET_LABEL, type DietTag } from '@/data/types';

export default function CateringRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const users = useApp((s) => s.users);
  const r = useCommunity((s) => s.catering.find((x) => x.id === id));
  const quotes = useCommunity((s) => s.quotes.filter((q) => q.requestId === id));
  const mineReq = !!r && r.uid === me?.id;
  useQuotesLive(id, mineReq, me?.id ?? null);
  const myQuote = quotes.find((q) => q.uid === me?.id);
  const [price, setPrice] = useState(myQuote ? String(myQuote.price) : '');
  const [msg, setMsg] = useState(myQuote?.message ?? '');
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  if (!r) return <Screen><Header title="Catering" /><Empty icon="restaurant-outline" title="Request not found" body="It may have been closed." /></Screen>;
  const who = users.find((u) => u.id === r.uid);
  const chat = (uid: string) => router.push(`/chat/${useApp.getState().openThread(uid)}`);

  return (
    <Screen>
      <Header title={r.occasion} sub={`${r.headcount} people · ${r.date}`} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Card style={{ gap: 6 }}>
          <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{r.area}</Txt><Pill tone={r.status === 'open' ? 'green' : 'soft'} label={r.status === 'open' ? 'Open' : r.status === 'booked' ? 'Booked' : 'Closed'} /></Row>
          <Txt muted>{r.budget ? `Budget about ${money(r.budget)}` : 'No budget given'}{r.diet.length ? ` · ${r.diet.map((d) => DIET_LABEL[d as DietTag] ?? d).join(', ')}` : ''}</Txt>
          {!!r.notes && <Txt>{r.notes}</Txt>}
          {!mineReq && <Txt v="small" muted>Asked by {who?.name ?? 'a neighbor'}</Txt>}
        </Card>

        {mineReq ? (
          <View style={{ gap: 10 }}>
            <Txt v="h2">Quotes · {quotes.length}</Txt>
            {quotes.length === 0 && <Empty icon="time-outline" title="Waiting for quotes" body="Cooks near you got a heads-up. Quotes usually come in within a day." />}
            {quotes.sort((a, b) => a.price - b.price).map((q) => {
              const u = users.find((x) => x.id === q.uid);
              return (
                <Card key={q.uid} style={{ gap: 8 }}>
                  <Row gap={10}>
                    <Avatar name={u?.groupName ?? u?.name ?? 'Cook'} uri={u?.avatarUri} size={40} />
                    <View style={{ flex: 1 }}><Txt v="bodyStrong">{u?.groupName ?? u?.name ?? 'Cook'}</Txt>{q.status === 'accepted' && <Txt v="small" color="#2E7D4F">You booked them</Txt>}</View>
                    <Txt v="h2">{money(q.price)}</Txt>
                  </Row>
                  <Txt>{q.message}</Txt>
                  <Row gap={8}>
                    <Button small style={{ flex: 1 }} kind="secondary" title="Message" icon="chatbubble-outline" onPress={() => chat(q.uid)} />
                    {r.status === 'open' && <Button small style={{ flex: 1 }} title="Book them" onPress={() => useCommunity.getState().decideCatering(r.id, q.uid)} />}
                  </Row>
                </Card>
              );
            })}
            {r.status === 'open' && <Button small kind="ghost" title="Close this request" onPress={() => useCommunity.getState().decideCatering(r.id)} />}
          </View>
        ) : r.status === 'open' || myQuote ? (
          <Card style={{ gap: 10 }}>
            <Txt v="h3">{myQuote ? (myQuote.status === 'accepted' ? 'They booked you' : 'Your quote') : 'Send a quote'}</Txt>
            {myQuote?.status === 'accepted' ? (
              <Button title={`Message ${who?.name ?? 'them'}`} icon="chatbubble-outline" onPress={() => chat(r.uid)} />
            ) : (
              <>
                <Field label="Your price for everything ($)" value={price} onChangeText={(t) => setPrice(t.replace(/\D/g, '').slice(0, 7))} keyboardType="number-pad" />
                <Field label="What’s included" value={msg} onChangeText={setMsg} multiline maxLength={500} placeholder="Menu, setup, serving, delivery" />
                <Button title={myQuote ? 'Update quote' : 'Send quote'} disabled={!Number(price) || msg.trim().length < 5} loading={busy} onPress={async () => { setBusy(true); await useCommunity.getState().quoteCatering(r.id, Number(price), msg.trim()); setBusy(false); }} />
              </>
            )}
          </Card>
        ) : <Empty icon="lock-closed-outline" title="This request is closed" body="" />}
      </ScrollView>
    </Screen>
  );
}
