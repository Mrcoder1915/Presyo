import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { colors } from '../components/theme';
import { Button, Label, Note, Select, styles } from '../components/ui';
import { usePrices } from '../hooks/usePrices';
import { commodities, markets, marketsIn, townByCode } from '../lib/data';
import { altName, itemName, peso, unitName } from '../lib/format';
import { haversineM, isAtMarket } from '../lib/geo';
import type { Key } from '../lib/i18n';
import { getCoords } from '../lib/location';
import { takePhoto } from '../lib/photo';
import type { Coords } from '../lib/types';
import { useApp } from '../state/app';

export default function Submit() {
  const { t, lang, place, submit } = useApp();
  const router = useRouter();
  const params = useLocalSearchParams<{ item?: string }>();
  const [market, setMarket] = useState<number | null>(place?.market ?? null);
  const [item, setItem] = useState<number | null>(params.item ? Number(params.item) : null);
  const [text, setText] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coords | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Key | null>(null);
  const rows = usePrices(place).rows;

  useEffect(() => { getCoords().then(setCoords); }, []);

  if (!place) {
    return <View style={styles.content}><Button label={t('chooseTown')} onPress={() => router.replace('/town')} /></View>;
  }

  const chosen = commodities.find((c) => c.id === item);
  const here = markets.find((m) => m.id === market);
  const last = rows?.find((r) => r.commodity_id === item)?.price;

  let status = t('checking');
  if (!here) status = t('noGeofence');
  else if (coords === null) status = t('noGps');
  else if (coords) {
    const metres = Math.round(haversineM(coords.lat, coords.lng, here.lat, here.lng));
    status = isAtMarket(coords, here)
      ? t('here', { m: metres })
      : t('away', { km: metres < 1000 ? `${metres} m` : `${(metres / 1000).toFixed(1)} km` });
  }

  const send = async () => {
    if (!chosen) return setError(t('chooseItem'));
    const price = Number(text.replace(',', '.'));
    if (!(price >= chosen.min_price && price <= chosen.max_price)) {
      return setError(t('badPrice', { min: peso(chosen.min_price), max: peso(chosen.max_price) }));
    }
    setError(null);
    setBusy(true);
    try {
      const result = await submit({
        town: place.town, market, commodityId: chosen.id, price, photoUri: photo,
        coords: coords ?? null, observedAt: new Date().toISOString(),
      });
      setDone(result === 'queued' ? 'queued' : result.status === 'held' ? 'held' : 'sent');
    } catch {
      setError(t('failed'));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <View style={[styles.screen, styles.content, { justifyContent: 'center' }]}>
        <Text accessibilityLiveRegion="polite" style={styles.fieldText}>{t(done)}</Text>
        <Button label={t('another')} onPress={() => { setDone(null); setItem(null); setText(''); setPhoto(null); }} />
        <Button kind="secondary" label={t('done')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Label>{t('market')}</Label>
        <Select value={market ?? 0} placeholder={t('chooseMarket')}
          options={[
            ...marketsIn(place.town).map((m) => ({ value: m.id, label: m.name })),
            { value: 0, label: `${t('anyMarket')} (${townByCode(place.town)?.name})` },
          ]}
          onChange={(v) => setMarket(Number(v) || null)} />
        <Note tone={here && coords && isAtMarket(coords, here) ? 'good' : 'muted'}>{status}</Note>

        <Label>{t('item')}</Label>
        <Select value={item} placeholder={t('chooseItem')} searchPlaceholder={t('searchItem')}
          options={commodities.map((c) => ({ value: c.id, label: itemName(c, lang), detail: altName(c, lang) }))}
          onChange={(v) => setItem(Number(v))} />

        <Label>{t('pricePer', { unit: chosen ? unitName(chosen.unit) : 'kg' })}</Label>
        <TextInput accessibilityLabel={t('pricePer', { unit: chosen ? unitName(chosen.unit) : 'kg' })}
          style={[styles.input, { fontSize: 28, minHeight: 60 }]} keyboardType="decimal-pad" value={text}
          onChangeText={(v) => { setText(v); setError(null); }} placeholder="₱" placeholderTextColor={colors.muted} maxLength={8} />
        {last ? <Note>{t('lastSeen', { price: peso(last) })}</Note> : null}

        <Label>{t('proof')}</Label>
        {photo ? (
          <View style={styles.row}>
            <Image source={{ uri: photo }} style={{ width: 96, height: 96, borderRadius: 8 }} />
            <Button kind="secondary" label={t('remove')} onPress={() => setPhoto(null)} />
          </View>
        ) : (
          <View style={styles.row}>
            {(['camera', 'library'] as const).map((source) => (
              <Button key={source} kind="secondary" style={{ flex: 1 }}
                label={t(source === 'camera' ? 'camera' : 'gallery')}
                onPress={() => takePhoto(source).then((uri) => uri && setPhoto(uri)).catch(() => setError(t('failed')))} />
            ))}
          </View>
        )}
        <Note>{t('privacyHint')}</Note>

        {error ? <Note tone="warn">{error}</Note> : null}
        <Button label={t('submit')} disabled={busy || coords === undefined} onPress={send} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
