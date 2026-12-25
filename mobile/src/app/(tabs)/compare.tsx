import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { colors } from '../../components/theme';
import { Button, Label, Note, Select, styles } from '../../components/ui';
import { usePrices } from '../../hooks/usePrices';
import { areaName, defaultPlace, nearbyTowns, townByCode, towns } from '../../lib/data';
import { itemName, peso, unitName } from '../../lib/format';
import { compareRows, isLocal } from '../../lib/prices';
import type { PriceRow } from '../../lib/types';
import { useApp } from '../../state/app';

export default function Compare() {
  const { t, lang, place } = useApp();
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const here = place ? townByCode(place.town) : undefined;
  const near = place ? nearbyTowns(place.town) : [];
  const other = townByCode(picked ?? near[0]?.town.code ?? '');
  const mine = usePrices(place).rows;
  // Town-level for the other side, using its main market.
  const theirs = usePrices(other ? defaultPlace(other) : null).rows;

  if (!here || !other) {
    return <View style={styles.content}><Button label={t('chooseTown')} onPress={() => router.push('/town')} /></View>;
  }

  const rows = mine && theirs ? compareRows(mine, theirs) : [];
  const options = [
    ...near.map(({ town, km }) => ({ value: town.code, label: town.name, detail: `${areaName(town)} · ${km.toFixed(0)} km` })),
    ...towns.filter((x) => x.code !== here.code && !near.some((n) => n.town.code === x.code))
      .map((x) => ({ value: x.code, label: x.name, detail: areaName(x) })),
  ];
  const price = (r: PriceRow) => (isLocal(r) ? peso(r.price!) : t('noLocal'));

  return (
    <View style={styles.screen}>
      <View style={styles.content}>
        <Label>{t('compareWith')}</Label>
        <Select value={other.code} options={options} placeholder={t('chooseTown')} searchPlaceholder={t('searchTown')}
          onChange={(code) => setPicked(String(code))} />
      </View>
      <FlatList
        data={rows}
        keyExtractor={(r) => String(r.mine.commodity_id)}
        ListEmptyComponent={mine && theirs ? <View style={styles.content}><Note>{t('noCompare')}</Note></View> : undefined}
        renderItem={({ item: { mine: a, theirs: b, difference } }) => (
          <View style={styles.option}>
            <Text style={[styles.fieldText, { fontWeight: '700' }]}>{itemName(a, lang)} /{unitName(a.unit)}</Text>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={styles.fieldText}>{here.name}: {price(a)}</Text>
              <Text style={styles.fieldText}>{other.name}: {price(b)}</Text>
            </View>
            {difference === null ? null : (
              <Text style={{ fontWeight: '700', color: difference < 0 ? colors.down : difference > 0 ? colors.up : colors.muted }}>
                {difference === 0 ? t('same') : t(difference < 0 ? 'cheaper' : 'pricier', { price: peso(Math.abs(difference)) })}
              </Text>
            )}
          </View>
        )}
      />
    </View>
  );
}
