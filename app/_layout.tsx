/*
 * Copyright (C) 2026 - SwapUDC Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 */

import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Alert } from 'react-native';
import 'react-native-reanimated';
import { useEffect, useState, useRef } from 'react';
import { supabase } from '../utils/supabase';
import { AppThemeProvider, useAppTheme } from '../contexts/ThemeContext';
import { BadgeProvider } from '../utils/BadgeContext';
import type { Session } from '@supabase/supabase-js';
import * as Notifications from 'expo-notifications';
import { registerForPushNotificationsAsync, saveTokenToSupabase } from '../utils/notifications';

export const unstable_settings = {
  anchor: '(tabs)',
};

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <BadgeProvider>
        <RootLayoutInner />
      </BadgeProvider>
    </AppThemeProvider>
  );
}

function RootLayoutInner() {
  const { isDark } = useAppTheme();
  const segments = useSegments();
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(false);
  const notificationResponseListener = useRef<Notifications.EventSubscription | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setInitialized(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  // Register for push notifications when authenticated
  useEffect(() => {
    if (!session) return;

    registerForPushNotificationsAsync().then((token) => {
      if (token) {
        saveTokenToSupabase(token);
      }
    });

    // Update last_seen
    supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', session.user.id).then(() => { });

    // Handle notification taps (navigate to relevant screen)
    notificationResponseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.conversation_id) {
        router.push({ pathname: '/chat/[id]', params: { id: String(data.conversation_id) } });
      } else if (data?.listing_id && data?.listing_type) {
        router.push({ pathname: '/listing/[id]', params: { id: String(data.listing_id), type: String(data.listing_type) } });
      }
    });

    return () => {
      if (notificationResponseListener.current) {
        notificationResponseListener.current.remove();
      }
    };
  }, [session]);

  // In-app realtime notifications (match alerts)
  useEffect(() => {
    if (!session) return;

    const channel = supabase
      .channel('in_app_notifications')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'notifications',
        filter: `user_id=eq.${session.user.id}`
      }, (payload: any) => {
        const notif = payload.new;
        if (notif?.data?.type === 'match') {
          Alert.alert(
            notif.title || 'Match encontrado',
            notif.body || 'Hay un anuncio que coincide con lo que buscas',
            [
              { text: 'Ignorar', style: 'cancel' },
              {
                text: 'Ver',
                onPress: () => {
                  const d = notif.data;
                  // Determine the best item to navigate to
                  // If source is a listing (product/apartment), show that
                  // If source is a request, show the matched listing instead
                  let targetId = d?.source_item_id;
                  let targetTable = d?.source_table;

                  // If the source is a request, user wants to see the matched listing
                  if (targetTable === 'requests') {
                    targetId = d?.match_item_id;
                    targetTable = d?.match_table;
                  }

                  // If still a request (both are requests), go to requests tab
                  if (targetTable === 'requests') {
                    router.push('/(tabs)/requests');
                    return;
                  }

                  if (targetId && targetTable) {
                    const type = targetTable === 'apartments' ? 'apartment' : 'product';
                    router.push({ pathname: '/listing/[id]', params: { id: String(targetId), type } });
                  }
                }
              }
            ]
          );
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  useEffect(() => {
    if (!initialized) return;

    const inAuthGroup = segments[0] === 'login' || segments[0] === 'register';

    if (!session && !inAuthGroup) {
      router.replace('/register');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, initialized, segments, router]);

  if (!initialized) return null;

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Login', headerShown: false }} />
        <Stack.Screen name="register" options={{ title: 'Register', headerShown: false }} />
        <Stack.Screen name="liked" options={{ headerShown: false, presentation: 'modal' }} />
        <Stack.Screen name="listing/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ headerShown: false }} />
        <Stack.Screen name="notifications" options={{ headerShown: false }} />
      </Stack>
      <StatusBar style={isDark ? 'light' : 'auto'} />
    </ThemeProvider>
  );
}
