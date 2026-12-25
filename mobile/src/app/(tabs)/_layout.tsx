import { Tabs } from 'expo-router';
import { Platform, Text } from 'react-native';
import { colors } from '../../components/theme';
import { useApp } from '../../state/app';

const icon = (emoji: string) =>
  function TabIcon() {
    return <Text style={{ fontSize: 18, lineHeight: 22 }}>{emoji}</Text>;
  };

export default function TabsLayout() {
  const { t } = useApp();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.accent, tabBarLabelStyle: { fontSize: 12, lineHeight: 16 },
      // The web tab bar is too short for an icon and label; phones size it correctly.
      tabBarStyle: Platform.OS === 'web' ? { height: 64 } : undefined }}>
      <Tabs.Screen name="index" options={{ title: t('prices'), headerTitle: 'Presyo', tabBarIcon: icon('🏷️') }} />
      <Tabs.Screen name="compare" options={{ title: t('compare'), tabBarIcon: icon('⚖️') }} />
      <Tabs.Screen name="alerts" options={{ title: t('alerts'), tabBarIcon: icon('🔔') }} />
      <Tabs.Screen name="me" options={{ title: t('me'), tabBarIcon: icon('⚙️') }} />
    </Tabs>
  );
}
