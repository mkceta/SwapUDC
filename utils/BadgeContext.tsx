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

import React, { createContext, useContext, useCallback, useEffect, useState, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { AppState } from 'react-native';

interface BadgeContextType {
    unreadMessages: number;
    unseenRequests: number;
    unreadNotifications: number;
    refreshBadges: () => Promise<void>;
    markMessagesRead: () => void;
    markRequestsSeen: () => void;
    markNotificationsRead: () => void;
}

const BadgeContext = createContext<BadgeContextType>({
    unreadMessages: 0,
    unseenRequests: 0,
    unreadNotifications: 0,
    refreshBadges: async () => { },
    markMessagesRead: () => { },
    markRequestsSeen: () => { },
    markNotificationsRead: () => { },
});

export const useBadges = () => useContext(BadgeContext);

const MSG_LAST_SEEN_KEY = 'badge_messages_last_seen';
const REQ_LAST_SEEN_KEY = 'badge_requests_last_seen';

export function BadgeProvider({ children }: { children: React.ReactNode }) {
    const [unreadMessages, setUnreadMessages] = useState(0);
    const [unseenRequests, setUnseenRequests] = useState(0);
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const refreshBadges = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.user) return;

            const userId = session.user.id;

            // ── Unread messages ──
            // Get all conversations the user is part of
            const { data: convos } = await supabase
                .from('conversations')
                .select('id')
                .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);

            if (convos && convos.length > 0) {
                const lastSeenStr = await AsyncStorage.getItem(MSG_LAST_SEEN_KEY);
                const lastSeen = lastSeenStr || '1970-01-01T00:00:00Z';

                const convoIds = convos.map(c => c.id);

                // Count messages NOT sent by user, after last seen time
                const { count } = await supabase
                    .from('messages')
                    .select('*', { count: 'exact', head: true })
                    .in('conversation_id', convoIds)
                    .neq('sender_id', userId)
                    .gt('created_at', lastSeen);

                setUnreadMessages(count || 0);
            } else {
                setUnreadMessages(0);
            }

            // ── Unseen requests ──
            const lastReqSeenStr = await AsyncStorage.getItem(REQ_LAST_SEEN_KEY);
            const lastReqSeen = lastReqSeenStr || '1970-01-01T00:00:00Z';

            const { count: reqCount } = await supabase
                .from('requests')
                .select('*', { count: 'exact', head: true })
                .neq('user_id', userId)
                .gt('created_at', lastReqSeen);

            setUnseenRequests(reqCount || 0);

            // ── Unread notifications ──
            const { count: notifCount } = await supabase
                .from('notifications')
                .select('*', { count: 'exact', head: true })
                .eq('user_id', userId)
                .eq('read', false);

            setUnreadNotifications(notifCount || 0);

        } catch (e) {
            console.error('Error refreshing badges:', e);
        }
    }, []);

    const markMessagesRead = useCallback(async () => {
        await AsyncStorage.setItem(MSG_LAST_SEEN_KEY, new Date().toISOString());
        setUnreadMessages(0);
    }, []);

    const markRequestsSeen = useCallback(async () => {
        await AsyncStorage.setItem(REQ_LAST_SEEN_KEY, new Date().toISOString());
        setUnseenRequests(0);
    }, []);

    const markNotificationsRead = useCallback(async () => {
        setUnreadNotifications(0);
    }, []);

    useEffect(() => {
        refreshBadges();

        // Refresh every 30 seconds
        intervalRef.current = setInterval(refreshBadges, 30000);

        // Also refresh when app comes to foreground
        const sub = AppState.addEventListener('change', (state) => {
            if (state === 'active') refreshBadges();
        });

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            sub.remove();
        };
    }, [refreshBadges]);

    return (
        <BadgeContext.Provider value={{
            unreadMessages,
            unseenRequests,
            unreadNotifications,
            refreshBadges,
            markMessagesRead,
            markRequestsSeen,
            markNotificationsRead,
        }}>
            {children}
        </BadgeContext.Provider>
    );
}
