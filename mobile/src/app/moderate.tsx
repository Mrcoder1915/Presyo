import { useCallback, useEffect, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { Button, Note, styles } from '../components/ui';
import { api } from '../lib/api';
import { peso } from '../lib/format';
import { useApp } from '../state/app';

type Held = Awaited<ReturnType<typeof api.heldReports>>;

export default function Moderate() {
  const { t, refresh } = useApp();
  const [held, setHeld] = useState<Held | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    api.heldReports().then((h) => { setHeld(h); setFailed(false); }).catch(() => setFailed(true));
  }, []);
  useEffect(reload, [reload]);

  const decide = (id: number, approve: boolean, ban = false) =>
    api.moderate(id, approve, ban).then(() => { reload(); refresh(); }).catch(() => setFailed(true));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {failed ? <Note tone="warn">{t('failed')}</Note> : null}
      {held && !held.length ? <Note>{t('nothingHeld')}</Note> : null}
      {held?.map((r) => (
        <View key={r.report_id} style={styles.card}>
          <Text style={styles.fieldText}>{r.item}: {peso(r.price)}</Text>
          <Note>{r.market_name} · {r.observed_on} · {r.at_market ? t('verified') : t('unverified')}</Note>
          {r.photoUrl ? <Image source={{ uri: r.photoUrl }} style={{ height: 220, borderRadius: 8 }} resizeMode="contain" /> : null}
          <Button label={t('approve')} onPress={() => decide(r.report_id, true)} />
          <Button kind="secondary" label={t('reject')} onPress={() => decide(r.report_id, false)} />
          <Button kind="danger" label={t('rejectBan')} onPress={() => decide(r.report_id, false, true)} />
        </View>
      ))}
    </ScrollView>
  );
}
