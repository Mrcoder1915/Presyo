import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Chip, Label, Note, styles } from '../../components/ui';
import { api } from '../../lib/api';
import { commodities } from '../../lib/data';
import { altName, itemName, peso, scopeLabel, shortDate, unitName } from '../../lib/format';
import { getPushToken } from '../../lib/push';
import { load, save } from '../../lib/storage';
import type { HistoryRow } from '../../lib/types';
import { useApp } from '../../state/app';

export default function Item() {
  const { t, lang, place, version } = useApp();
  const router = useRouter();
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const item = commodities.find((c) => c.id === id);
  const [history, setHistory] = useState<HistoryRow[] | null>(null);
  const [threshold, setThreshold] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!place) return;
    const key = `history:${place.town}:${place.market ?? 0}:${id}`;
    load<HistoryRow[] | null>(key, null).then((saved) => saved && setHistory(saved));
    api.getHistory(place, id)
      .then((rows) => { setHistory(rows); save(key, rows); })
      .catch(() => setHistory((h) => h ?? []));
    api.getAlerts()
      .then((alerts) => setThreshold(alerts.find((a) => a.townCode === place.town && a.commodityId === id)?.thresholdPct ?? 0))
      .catch(() => {});
  }, [place, id, version]);

  if (!item || !place) return null;

  const choose = async (pct: number) => {
    const before = threshold;
    setThreshold(pct);
    setMessage(null);
    try {
      if (!pct) return await api.removeAlert(place.town, id);
      await api.setAlert({ townCode: place.town, commodityId: id, thresholdPct: pct });
      const token = await getPushToken();
      if (token) await api.saveProfile({ push_token: token });
      if (!token || api.demo) setMessage(t('alertsNeedPush'));
    } catch {
      setThreshold(before);
      setMessage(t('failed'));
    }
  };

  const max = Math.max(1, ...(history ?? []).map((h) => Number(h.price)));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: itemName(item, lang) }} />
      <Note>{altName(item, lang)} · /{unitName(item.unit)}</Note>

      <Label>{t('alertMe')}</Label>
      <View style={styles.row}>
        {[0, 5, 10, 15].map((pct) => (
          <Chip key={pct} label={pct ? `${pct}%` : t('alertOff')} selected={threshold === pct} onPress={() => choose(pct)} />
        ))}
      </View>
      {message ? <Note tone="warn">{message}</Note> : null}
      <Button label={`＋ ${t('report')}`} onPress={() => router.push({ pathname: '/submit', params: { item: id } })} />

      <Label>{t('history')}</Label>
      {history && !history.length ? <Note>{t('noHistory')}</Note> : null}
      {history?.map((h) => (
        <View key={`${h.price_date}-${h.scope}-${h.source}`} style={{ gap: 2 }}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Text style={styles.fieldText}>{shortDate(h.price_date, lang)}</Text>
            <Text style={[styles.fieldText, { fontWeight: '800' }]}>{peso(h.price)}</Text>
          </View>
          <View style={{ height: 4, width: `${(Number(h.price) / max) * 100}%`, borderRadius: 2,
            backgroundColor: h.source === 'da' ? '#8aa0c8' : '#0a7a3f' }} />
          <Note>
            {scopeLabel(h.scope, place.town, lang)} · {h.source === 'da' ? t('da')
              : `${h.is_verified ? t('verified') : t('unverified')} · ${t('reports', { n: h.report_count })}`}
          </Note>
        </View>
      ))}
    </ScrollView>
  );
}
