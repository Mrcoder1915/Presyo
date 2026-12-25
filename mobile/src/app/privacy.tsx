import { ScrollView, Text } from 'react-native';
import { styles } from '../components/ui';
import { useApp } from '../state/app';

export default function Privacy() {
  const { t } = useApp();
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={[styles.fieldText, { lineHeight: 24 }]}>{t('privacyBody')}</Text>
    </ScrollView>
  );
}
