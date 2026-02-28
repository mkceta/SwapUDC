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

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Configure how notifications appear when the app is in the foreground
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

export async function registerForPushNotificationsAsync(): Promise<string | null> {
    try {
        // Push notifications only work on physical devices
        if (!Device.isDevice) {
            return null;
        }

        // Check existing permissions
        const { status: existingStatus } = await Notifications.getPermissionsAsync();
        let finalStatus = existingStatus;

        // Request permissions if not already granted
        if (existingStatus !== 'granted') {
            const { status } = await Notifications.requestPermissionsAsync();
            finalStatus = status;
        }

        if (finalStatus !== 'granted') {
            return null;
        }

        // Get the Expo push token
        const projectId = Constants.expoConfig?.extra?.eas?.projectId;
        const tokenData = await Notifications.getExpoPushTokenAsync({
            projectId: projectId,
        });

        // Set up Android notification channel
        if (Platform.OS === 'android') {
            Notifications.setNotificationChannelAsync('default', {
                name: 'default',
                importance: Notifications.AndroidImportance.MAX,
                vibrationPattern: [0, 250, 250, 250],
                lightColor: '#FF231F7C',
            });
        }

        return tokenData.data;
    } catch (error) {
        // Gracefully handle Expo Go limitations or missing projectId
        console.log('Push notifications not available in this environment');
        return null;
    }
}

export async function saveTokenToSupabase(token: string): Promise<void> {
    try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) return;

        const { error } = await supabase
            .from('profiles')
            .update({ expo_push_token: token })
            .eq('id', session.user.id);

        if (error) {
            console.error('Error saving push token:', error.message);
        } else {
            console.log('Push token saved successfully');
        }
    } catch (e: any) {
        console.error('Error saving push token:', e.message);
    }
}

export async function sendNotification(
    recipientUserId: string,
    title: string,
    body: string,
    data?: Record<string, any>
): Promise<void> {
    try {
        const { error } = await supabase
            .from('notifications')
            .insert({
                user_id: recipientUserId,
                title,
                body,
                data: data || null,
            });

        if (error) {
            console.error('Error inserting notification:', error.message);
        }
    } catch (e: any) {
        console.error('Error sending notification:', e.message);
    }
}
