import React, { useEffect, useState } from 'react';
import { Share, View } from 'react-native';
import { Sheet } from './Sheet';
import { Button, Txt } from './ui';
import { clearLastCrash, readLastCrash } from '@/services/crashLog';

/**
 * If the app closed (or hit an error) last time, offer to share what happened. The report stays on the phone
 * unless the person taps Share, which opens the normal share menu (WhatsApp, email, …).
 */
export function CrashReport() {
  const [report, setReport] = useState<string | null>(null);
  useEffect(() => {
    // A moment after launch, so it never competes with the first screen.
    const t = setTimeout(() => setReport(readLastCrash()), 1500);
    return () => clearTimeout(t);
  }, []);
  if (!report) return null;
  const close = () => { clearLastCrash(); setReport(null); };
  const share = async () => {
    try { await Share.share({ title: 'The Cookout problem report', message: `The Cookout problem report\n\n${report}` }); } catch { /* cancelled */ }
    close();
  };
  const first = report.split('\n').find((l) => /Exception|Error/.test(l)) ?? '';
  return (
    <Sheet visible onClose={close} title="Sorry about that" sub="The Cookout ran into a problem last time.">
      <View style={{ gap: 12 }}>
        <Txt muted>Sharing the report sends the technical details, so it can be fixed fast. It doesn’t include your password or payment details.</Txt>
        {!!first && <Txt v="small" muted numberOfLines={3}>{first.trim()}</Txt>}
        <Button title="Share report" icon="share-outline" onPress={share} />
        <Button kind="secondary" title="Not now" onPress={close} />
      </View>
    </Sheet>
  );
}
