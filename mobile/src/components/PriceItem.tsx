import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { altName, itemName, peso, scopeLabel, shortDate, unitName } from '../lib/format';
import { phDate } from '../lib/prices';
import type { PriceRow } from '../lib/types';
import { useApp } from '../state/app';
import { colors } from './theme';

function Trend({ row }: { row: PriceRow }) {
  const { t } = useApp();
  if (!row.trend || row.price === null || row.change_pct === null) return null;
  if (row.trend === 'stable') return <Text style={styles.meta}>{t('stable')}</Text>;
  const up = row.trend === 'up';
  return <Text style={[styles.trend, { color: up ? colors.up : colors.down }]}>{up ? '↑' : '↓'} {Math.abs(row.change_pct)}%</Text>;
}

export const PriceItem = memo(function PriceItem({ row, townCode, reference, onPress, onReport }: {
  row: PriceRow; townCode: string; reference?: number | null; onPress(id: number): void; onReport(id: number): void;
}) {
  const { t, lang } = useApp();
  const badge = row.source === 'da' ? t('da') : row.is_verified ? t('verified') : t('unverified');
  const time = row.source === 'community' && row.updated_at && row.price_date === phDate()
    ? new Date(row.updated_at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' })
    : null;

  return (
    <Pressable accessibilityRole="button" style={styles.row} onPress={() => onPress(row.commodity_id)}>
      <View style={styles.top}>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.name}>{itemName(row, lang)}</Text>
          <Text style={styles.meta}>{altName(row, lang)}</Text>
        </View>
        <View style={styles.right}>
          <Text style={styles.price}>
            {row.price === null ? '—' : peso(row.price)}
            {row.price === null ? null : <Text style={styles.unit}>/{unitName(row.unit)}</Text>}
          </Text>
          <Trend row={row} />
        </View>
      </View>
      {row.price === null ? (
        <View>
          {reference ? <Text style={styles.meta}>{t('reference', { price: peso(reference) })}</Text> : null}
          <Text accessibilityRole="button" style={styles.link} onPress={() => onReport(row.commodity_id)}>
            {t('noPrice')} {t('beFirst')} →
          </Text>
        </View>
      ) : (
        <Text style={styles.meta}>
          {badge}{row.source === 'community' ? ` · ${t('reports', { n: row.report_count ?? 1 })}` : ''}
          {'\n'}{scopeLabel(row.scope!, townCode, lang)} · {time ?? shortDate(row.price_date!, lang)}
        </Text>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { paddingHorizontal: 16, paddingVertical: 12, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  top: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  right: { alignItems: 'flex-end' },
  name: { fontSize: 16, fontWeight: '700', color: colors.text },
  price: { fontSize: 22, fontWeight: '800', color: colors.text },
  unit: { fontSize: 13, fontWeight: '500', color: colors.muted },
  trend: { fontSize: 14, fontWeight: '700' },
  meta: { fontSize: 13, color: colors.muted },
  link: { fontSize: 14, fontWeight: '700', color: colors.accent, paddingVertical: 8 },
});
