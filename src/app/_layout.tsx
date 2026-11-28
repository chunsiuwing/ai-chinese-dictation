import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#F9F9FB' },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="dictation-setup" />
        <Stack.Screen name="dictation" />
        <Stack.Screen name="stroke-order" />
        <Stack.Screen name="revision-notes" />
      </Stack>
    </SafeAreaProvider>
  );
}
