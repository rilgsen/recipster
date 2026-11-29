import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { Fredoka_500Medium } from '@expo-google-fonts/fredoka/500Medium';
import { useFonts } from 'expo-font';
import { Stack, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactElement } from 'react';
import { View } from 'react-native';

import { Timerabgleich } from '@/components/timerabgleich';
import { SpeicherfehlerHier } from '@/components/speicherfehler';
import { Basis, Schrift } from '@/constants/theme';
import { de } from '@/i18n/de';
import { richteMitteilungenEin } from '@/lib/mitteilungen';
import { useStore, ZustandsAnbieter } from '@/store/store';

SplashScreen.preventAutoHideAsync();
richteMitteilungenEin();

/**
 * Ein Modal (Einstellungen, Editor, Vorrat, Auswahl) liegt über der Warnung, die der Anbieter
 * über der App zeigt. Deshalb steht sie in jedem Modal noch einmal oben im Inhalt (S8-4).
 */
function MitSpeicherwarnung({ options, children }: { options: { presentation?: string }; children: ReactElement }) {
  if (options.presentation !== 'modal') {
    return children;
  }
  return (
    <View style={{ flex: 1 }}>
      <SpeicherfehlerHier eingebettet />
      {children}
    </View>
  );
}

/**
 * Die Erstauswahl mit dem Allergenhinweis gilt für jeden Einstieg, auch für einen direkten
 * Aufruf einer Rezeptseite oder des Editors. Der Anbieter zeigt Bildschirme erst nach dem Laden.
 */
function Erstauswahl() {
  const router = useRouter();
  const segmente = useSegments();
  const { zustand } = useStore();
  const offen = !zustand.gesehen.start && segmente[0] !== 'start';
  useEffect(() => {
    if (offen) {
      router.replace('/start');
    }
  }, [offen, router]);
  return null;
}

export default function RootLayout() {
  const [geladen, fehler] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    Fraunces_600SemiBold,
    Fredoka_500Medium,
  });

  useEffect(() => {
    if (geladen || fehler) {
      SplashScreen.hideAsync();
    }
  }, [geladen, fehler]);

  if (!geladen && !fehler) {
    return null;
  }

  return (
    <ZustandsAnbieter>
      <StatusBar style="dark" />
      <Stack
        screenLayout={MitSpeicherwarnung}
        screenOptions={{
          contentStyle: { backgroundColor: Basis.hintergrund },
          headerStyle: { backgroundColor: Basis.hintergrund },
          headerShadowVisible: false,
          headerTintColor: Basis.text,
          headerTitleStyle: { fontFamily: Schrift.textFett },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: '' }} />
        <Stack.Screen name="vorrat" options={{ title: de.vorrat.titel, presentation: 'modal' }} />
        <Stack.Screen name="auswahl" options={{ title: de.woche.wahlTitel, presentation: 'modal' }} />
        <Stack.Screen name="rezept/[id]" options={{ title: '', headerBackButtonDisplayMode: 'minimal' }} />
        <Stack.Screen name="eigenes" options={{ title: de.eigenes.titelNeu, presentation: 'modal' }} />
        <Stack.Screen name="start" options={{ headerShown: false, title: '' }} />
        <Stack.Screen name="kochen/[id]" options={{ title: '', headerBackButtonDisplayMode: 'minimal' }} />
        <Stack.Screen
          name="einstellungen"
          options={{ title: de.einstellungen.titel, presentation: 'modal' }}
        />
      </Stack>
      <Erstauswahl />
      <Timerabgleich />
    </ZustandsAnbieter>
  );
}
