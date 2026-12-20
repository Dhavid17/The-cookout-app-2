/** How one event did: who saw it, where they came from, how fast things sold, who came back. */
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Card, Empty, Header, Row, Screen, Txt } from '@/components/ui';
import { useEvent } from '@/store/app';
import { useMore } from '@/store/more';
import { useTheme } from '@/theme/ThemeProvider';
import { money } from '@/lib/format';
import type { Insights } from '@/services/api2';

const SOURCE: Record<string, string> = { share: 'Shared links', discover: 'Discover', map: 'Map', host: 'Your own links', search: 'Search', app: 'Other app pages', follow: 'Followers' };

function soldIn(startIso: string, createdIso: string, outIso?: string) {
  if (!outIso) return null;
  const from = Math.max(new Date(createdIso || startIso).getTime(), 0);
  const ms = new Date(outIso).getTime() - from;
  if (ms <= 0) return 'right away';
  const h = Math.round(ms / 3600000);
  return h < 1 ? `${Math.max(1, Math.round(ms / 60000))} min` : h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
}

export default function EventInsights() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const e = useEvent(id);
  const { c } = useTheme();
  const [data, setData] = useState<Insights | null | undefined>(undefined);
  useEffect(() => { if (id) void useMore.getState().insights(id).then(setData); }, [id]);
  if (!e) return null;

  const sources = Object.entries(data?.sources ?? {}).sort((a, b) => b[1] - a[1]);
  const top = sources[0]?.[1] ?? 1;
  const conv = data && data.views ? Math.round((data.buyers / data.views) * 100) : 0;
  const Stat = ({ n, label }: { n: string; label: string }) => (
    <Card style={{ flex: 1, gap: 2, minWidth: 140 }}><Txt v="h1">{n}</Txt><Txt v="small" muted>{label}</Txt></Card>
  );

  return (
    <Screen>
      <Header title="Insights" sub={e.title} />
      {data === undefined ? <Empty icon="stats-chart-outline" title="Loading…" body="" /> : !data ? <Empty icon="cloud-offline-outline" title="Couldn’t load" body="Check your connection and try again." /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 48, gap: 14 }}>
          <Row gap={10} style={{ flexWrap: 'wrap' }}>
            <Stat n={String(data.views)} label="Page views" />
            <Stat n={`${conv}%`} label="Viewers who bought" />
            <Stat n={String(data.plates)} label="Plates and tickets" />
            <Stat n={money(data.revenue)} label="Your sales" />
            <Stat n={String(data.repeat)} label={`Repeat guests of ${data.buyers}`} />
            <Stat n={String(data.checkedIn)} label="Checked in" />
          </Row>

          <Card style={{ gap: 12 }}>
            <Txt v="h3">Where viewers came from</Txt>
            {sources.length === 0 ? <Txt muted>No views yet. Share your link to get started.</Txt> : sources.map(([k, n]) => (
              <View key={k} style={{ gap: 4 }} accessibilityLabel={`${SOURCE[k] ?? k}: ${n} views`}>
                <Row style={{ justifyContent: 'space-between' }}><Txt>{SOURCE[k] ?? k}</Txt><Txt v="bodyStrong">{n}</Txt></Row>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt }}><View style={{ width: `${(n / top) * 100}%`, height: 8, borderRadius: 4, backgroundColor: c.accent }} /></View>
              </View>
            ))}
          </Card>

          {e.items.length > 0 && (
            <Card style={{ gap: 10 }}>
              <Txt v="h3">How fast it sold</Txt>
              {e.items.map((it) => {
                const t = soldIn(e.start, e.createdAt, it.soldOutAt);
                return (
                  <Row key={it.id} style={{ justifyContent: 'space-between' }}>
                    <Txt style={{ flex: 1 }} numberOfLines={1}>{it.name}</Txt>
                    <Txt v="bodyStrong" color={t ? c.accent : c.muted}>{t ? `Sold out in ${t}` : `${it.sold} of ${it.qty}`}</Txt>
                  </Row>
                );
              })}
              {e.items.some((i) => i.soldOutAt) && <Txt v="small" muted>Selling out fast? Try a few more plates next time, or a higher price.</Txt>}
            </Card>
          )}
        </ScrollView>
      )}
    </Screen>
  );
}
