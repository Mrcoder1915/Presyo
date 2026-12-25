import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '../components/theme';
import { AppProvider, useApp } from '../state/app';

function Screens() {
  const { ready, t } = useApp();
  if (!ready) return null;
  return (
    <Stack screenOptions={{ headerTintColor: colors.accent, headerTitleStyle: { color: colors.text } }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="town" options={{ title: t('chooseTown'), presentation: 'modal' }} />
      <Stack.Screen name="submit" options={{ title: t('submitTitle'), presentation: 'modal' }} />
      <Stack.Screen name="item/[id]" options={{ title: '' }} />
      <Stack.Screen name="moderate" options={{ title: t('moderation') }} />
      <Stack.Screen name="privacy" options={{ title: t('privacy') }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <StatusBar style="dark" />
      <Screens />
    </AppProvider>
  );
}
