import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { colors } from '../components/theme';
import { Button, Note, styles } from '../components/ui';
import { areaName, defaultPlace, marketsIn, provinces, regions, searchTowns, towns } from '../lib/data';
import { detectPlace } from '../lib/location';
import type { Town } from '../lib/types';
import { useApp } from '../state/app';

type Row = { key: string; label: string; detail?: string; onPress(): void };
const byName = (a: Row, b: Row) => a.label.localeCompare(b.label);

export default function TownPicker() {
  const { t, setPlace } = useApp();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string | null>(null);
  const [province, setProvince] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const choose = (town: Town) => { setPlace(defaultPlace(town)); close(); };
  const townRow = (town: Town): Row => ({
    key: town.code, label: town.name,
    detail: `${areaName(town)}${marketsIn(town.code).length ? ' · 🏪' : ''}`,
    onPress: () => choose(town),
  });

  // Search everything, or drill down: region, then province, then town.
  let rows: Row[];
  if (query.trim()) rows = searchTowns(query).map(townRow);
  else if (!region) {
    rows = Object.entries(regions)
      .sort(([, a], [, b]) => a.localeCompare(b))
      .map(([code, name]) => ({ key: code, label: name, onPress: () => setRegion(code) }));
  } else {
    const inRegion = towns.filter((town) => town.region === region);
    const codes = [...new Set(inRegion.map((town) => town.province).filter((p): p is string => !!p))];
    if (!province && codes.length) {
      rows = [
        ...codes.map((code) => ({ key: code, label: provinces[code], onPress: () => setProvince(code) })),
        ...inRegion.filter((town) => !town.province).map(townRow), // independent cities
      ].sort(byName);
    } else rows = inRegion.filter((town) => !province || town.province === province).map(townRow).sort(byName);
  }

  const locate = async () => {
    setBusy(true);
    const place = await detectPlace();
    setBusy(false);
    if (place) { setPlace(place); close(); } else setFailed(true);
  };

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <Button kind="secondary" label={busy ? t('locating') : `📍 ${t('useLocation')}`} disabled={busy} onPress={locate} />
        {failed ? <Note tone="warn">{t('locationFailed')}</Note> : null}
        <TextInput style={styles.input} placeholder={t('searchTown')} placeholderTextColor={colors.muted}
          value={query} onChangeText={setQuery} autoCorrect={false} />
        {region && !query ? (
          <Button kind="secondary" label={`‹ ${province ? provinces[province] : regions[region]}`}
            onPress={() => (province ? setProvince(null) : setRegion(null))} />
        ) : null}
      </View>
      <FlatList data={rows} keyExtractor={(r) => r.key} keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable style={styles.option} onPress={item.onPress}>
            <Text style={styles.fieldText}>{item.label}</Text>
            {item.detail ? <Note>{item.detail}</Note> : null}
          </Pressable>
        )} />
    </View>
  );
}
