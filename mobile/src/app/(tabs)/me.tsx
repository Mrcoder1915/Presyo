import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Button, Chip, Label, Note, styles } from '../../components/ui';
import { api } from '../../lib/api';
import { attribution, townByCode } from '../../lib/data';
import { useApp } from '../../state/app';

export default function Me() {
  const { t, lang, setLang, place, pending, sendPending, refresh } = useApp();
  const router = useRouter();
  const [moderator, setModerator] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    api.isModerator().then(setModerator).catch(() => setModerator(false));
    setConfirming(false);
    setMessage(null);
  }, []));

  const remove = async () => {
    try {
      await api.deleteAccount();
      setMessage(t('deleted'));
      refresh();
    } catch {
      setMessage(t('failed'));
    }
    setConfirming(false);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Label>{t('language')}</Label>
      <View style={styles.row}>
        <Chip label="Tagalog" selected={lang === 'tl'} onPress={() => setLang('tl')} />
        <Chip label="English" selected={lang === 'en'} onPress={() => setLang('en')} />
      </View>

      <Label>{t('location')}</Label>
      <Note>{place ? townByCode(place.town)?.name : '—'}</Note>
      <Button kind="secondary" label={t('changeTown')} onPress={() => router.push('/town')} />

      {pending ? (
        <>
          <Note tone="warn">{t('pending', { n: pending })}</Note>
          <Button label={t('sendNow')} onPress={() => sendPending()} />
        </>
      ) : null}
      {moderator ? <Button label={t('moderation')} onPress={() => router.push('/moderate')} /> : null}
      <Button kind="secondary" label={t('privacy')} onPress={() => router.push('/privacy')} />

      {confirming ? (
        <View style={styles.card}>
          <Note tone="warn">{t('deleteConfirm')}</Note>
          <Button kind="danger" label={t('delete')} onPress={remove} />
          <Button kind="secondary" label={t('cancel')} onPress={() => setConfirming(false)} />
        </View>
      ) : <Button kind="secondary" label={t('deleteData')} onPress={() => setConfirming(true)} />}
      {message ? <Note>{message}</Note> : null}
      <Note>{attribution}</Note>
    </ScrollView>
  );
}
