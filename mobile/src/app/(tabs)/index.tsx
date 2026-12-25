import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PriceItem } from '../../components/PriceItem';
import { colors } from '../../components/theme';
import { Button, Chip, Note, Select, styles as ui } from '../../components/ui';
import { usePrices } from '../../hooks/usePrices';
import { api } from '../../lib/api';
import { areaName, defaultPlace, marketsIn, NCR, towns, townByCode } from '../../lib/data';
import { snapshotDate } from '../../lib/demo';
import { shortDate } from '../../lib/format';
import { categories } from '../../lib/i18n';
import { detectPlace } from '../../lib/location';
import type { Category } from '../../lib/types';
import { useApp } from '../../state/app';

const manila = defaultPlace(towns.find((t) => t.region === NCR && marketsIn(t.code).length)!);

function Welcome() {
  const { t, setPlace, lang, setLang } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const locate = async () => {
    setBusy(true);
    setFailed(false);
    const place = await detectPlace();
    setBusy(false);
    if (place) setPlace(place);
    else setFailed(true);
  };

  return (
    <View style={[ui.screen, ui.content, { justifyContent: 'center' }]}>
      <Text style={styles.title}>{t('welcomeTitle')}</Text>
      <Note>{t('welcomeBody')}</Note>
      <Button label={busy ? t('locating') : t('useLocation')} disabled={busy} onPress={locate} />
      <Button kind="secondary" label={t('chooseTown')} onPress={() => router.push('/town')} />
      {failed ? <Note tone="warn">{t('locationFailed')}</Note> : null}
      <View style={[ui.row, { justifyContent: 'center' }]}>
        <Chip label="Tagalog" selected={lang === 'tl'} onPress={() => setLang('tl')} />
        <Chip label="English" selected={lang === 'en'} onPress={() => setLang('en')} />
      </View>
    </View>
  );
}

export default function Home() {
  const { t, lang, setLang, place, setPlace, refresh } = useApp();
  const router = useRouter();
  const [category, setCategory] = useState<Category>('meat');
  const { rows, offlineSince, failed } = usePrices(place);
  const town = place ? townByCode(place.town) : undefined;
  // Metro Manila figures appear only as a labelled reference where there is no local price.
  const needsReference = !!town && town.region !== NCR && !!rows?.some((r) => r.price === null);
  const reference = usePrices(needsReference ? manila : null).rows;

  const open = useCallback((id: number) => router.push({ pathname: '/item/[id]', params: { id } }), [router]);
  const report = useCallback((id: number) => router.push({ pathname: '/submit', params: { item: id } }), [router]);

  if (!place || !town) return <Welcome />;
  const local = marketsIn(town.code);

  return (
    <View style={ui.screen}>
      <View style={styles.header}>
        <View style={styles.line}>
          <Pressable accessibilityRole="button" style={{ flexShrink: 1 }} onPress={() => router.push('/town')}>
            <Text style={styles.town}>📍 {town.name} ▾</Text>
            <Note>{areaName(town)}</Note>
          </Pressable>
          <Chip label={lang === 'tl' ? 'EN' : 'TL'} selected={false} onPress={() => setLang(lang === 'tl' ? 'en' : 'tl')} />
        </View>
        {local.length ? (
          <Select value={place.market} placeholder={t('chooseMarket')}
            options={local.map((m) => ({ value: m.id, label: `🏪 ${m.name}` }))}
            onChange={(market) => setPlace({ town: town.code, market: Number(market) })} />
        ) : <Note>{t('noMarket')}</Note>}
      </View>
      {api.demo ? <Text style={styles.banner}>{t('demo', { date: shortDate(snapshotDate, lang) })}</Text> : null}
      {offlineSince ? (
        <Text style={styles.banner}>{t('offline', { time: new Date(offlineSince).toLocaleString('en-PH') })}</Text>
      ) : null}
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {categories.map((c) => (
            <Chip key={c.id} label={c[lang]} selected={category === c.id} onPress={() => setCategory(c.id)} />
          ))}
        </ScrollView>
      </View>
      {failed ? (
        <View style={ui.content}>
          <Note tone="warn">{t('noData')}</Note>
          <Button label={t('retry')} onPress={refresh} />
        </View>
      ) : !rows ? (
        <View style={ui.content}><ActivityIndicator color={colors.accent} /><Note>{t('loading')}</Note></View>
      ) : (
        <FlatList
          data={rows.filter((r) => r.category === category)}
          keyExtractor={(r) => String(r.commodity_id)}
          refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
          renderItem={({ item }) => (
            <PriceItem row={item} townCode={town.code} onPress={open} onReport={report}
              reference={reference?.find((r) => r.commodity_id === item.commodity_id && r.scope === 'region')?.price} />
          )}
        />
      )}
      <Button label={`＋ ${t('report')}`} onPress={() => router.push('/submit')} style={{ margin: 12 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '800', color: colors.text },
  header: { paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  town: { fontSize: 18, fontWeight: '800', color: colors.text },
  banner: { backgroundColor: colors.banner, color: colors.warn, fontSize: 13, paddingHorizontal: 16, paddingVertical: 6 },
  tabs: { paddingHorizontal: 16, paddingVertical: 8, gap: 8 },
});
