import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Button, Note, styles } from '../../components/ui';
import { api } from '../../lib/api';
import { commodities, defaultPlace, townByCode } from '../../lib/data';
import { itemName } from '../../lib/format';
import type { Alert } from '../../lib/types';
import { useApp } from '../../state/app';

export default function Alerts() {
  const { t, lang, setPlace } = useApp();
  const router = useRouter();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(() => {
    api.getAlerts().then((a) => { setAlerts(a); setFailed(false); }).catch(() => setFailed(true));
  }, []);
  useFocusEffect(reload);

  return (
    <FlatList
      style={styles.screen}
      data={alerts}
      keyExtractor={(a) => `${a.townCode}-${a.commodityId}`}
      ListHeaderComponent={failed ? <View style={styles.content}><Note tone="warn">{t('failed')}</Note></View> : undefined}
      ListEmptyComponent={<View style={styles.content}><Note>{t('alertsEmpty')}</Note></View>}
      renderItem={({ item: a }) => {
        const item = commodities.find((c) => c.id === a.commodityId);
        const town = townByCode(a.townCode);
        if (!item || !town) return null;
        return (
          <View style={[styles.option, styles.row, { justifyContent: 'space-between' }]}>
            <Pressable style={{ flexShrink: 1 }} onPress={() => {
              setPlace(defaultPlace(town));
              router.push({ pathname: '/item/[id]', params: { id: item.id } });
            }}>
              <Text style={styles.fieldText}>{itemName(item, lang)} · {a.thresholdPct}%</Text>
              <Note>{town.name}</Note>
            </Pressable>
            <Button kind="secondary" label={t('remove')}
              onPress={() => api.removeAlert(a.townCode, a.commodityId).then(reload).catch(() => setFailed(true))} />
          </View>
        );
      }}
    />
  );
}
