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

import React, { useEffect, useState, useCallback } from 'react';
import {
    View, Text, StyleSheet, FlatList, TouchableOpacity,
    ActivityIndicator, RefreshControl, Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../utils/supabase';
import { PRIMARY } from '../constants/colors';
import { useAppTheme } from '../contexts/ThemeContext';
import { useBadges } from '../utils/BadgeContext';

interface Notification {
    id: string;
    user_id: string;
    title: string;
    body: string;
    data: any;
    read: boolean;
    created_at: string;
}

function getTimeAgo(dateStr: string): string {
    const now = Date.now();
    const then = new Date(dateStr).getTime();
    const diffMs = now - then;
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'Ahora';
    if (mins < 60) return `Hace ${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `Hace ${hours}h`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `Hace ${days}d`;
    return new Date(dateStr).toLocaleDateString('es-ES');
}

export default function NotificationsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors } = useAppTheme();
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const fetchNotifications = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            const { data, error } = await supabase
                .from('notifications')
                .select('*')
                .eq('user_id', session.user.id)
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) throw error;
            setNotifications(data || []);

            // Mark all as read
            await supabase
                .from('notifications')
                .update({ read: true })
                .eq('user_id', session.user.id)
                .eq('read', false);

        } catch (e) {
            console.error('Error fetching notifications:', e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    const { markNotificationsRead } = useBadges();

    useEffect(() => {
        fetchNotifications();
        markNotificationsRead();
    }, []);

    function handlePress(notif: Notification) {
        const d = notif.data;
        if (!d) return;

        // NEW: Prefer explicit target from AI matching
        if (d.target_path) {
            router.push({ pathname: d.target_path as any, params: d.target_params });
            return;
        }

        // Fallback for older notifications
        let targetId = d.source_item_id;
        let targetTable = d.source_table;

        // If source is a request, navigate to the matched listing instead
        if (targetTable === 'requests') {
            targetId = d.match_item_id;
            targetTable = d.match_table;
        }

        // If still a request, go to requests tab
        if (targetTable === 'requests') {
            router.push('/(tabs)/requests');
            return;
        }

        if (targetId && targetTable) {
            const type = targetTable === 'apartments' ? 'apartment' : 'product';
            router.push({ pathname: '/listing/[id]', params: { id: targetId, type } });
        }
    }

    function getMatchIcon(data: any): 'bell' | 'home' | 'shopping-bag' | 'bullhorn' {
        if (!data) return 'bell';
        if (data.match_table === 'apartments') return 'home';
        if (data.match_table === 'products') return 'shopping-bag';
        if (data.match_table === 'requests') return 'bullhorn';
        return 'bell';
    }

    function renderNotification({ item }: { item: Notification }) {
        const isMatch = item.data?.type === 'match';
        const iconName = getMatchIcon(item.data);

        return (
            <TouchableOpacity
                style={[
                    styles.card,
                    { backgroundColor: colors.card },
                    !item.read && styles.cardUnread,
                ]}
                onPress={() => handlePress(item)}
                activeOpacity={0.7}
            >
                <View style={[styles.iconContainer, { backgroundColor: isMatch ? '#FFF0F5' : '#F0F5FF' }]}>
                    <FontAwesome name={isMatch ? 'crosshairs' : iconName} size={20} color={PRIMARY} />
                </View>
                <View style={styles.cardContent}>
                    <View style={styles.cardHeader}>
                        <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                            {item.title}
                        </Text>
                        <Text style={[styles.cardTime, { color: colors.textMuted }]}>
                            {getTimeAgo(item.created_at)}
                        </Text>
                    </View>
                    <Text style={[styles.cardBody, { color: colors.textSecondary }]} numberOfLines={2}>
                        {item.body}
                    </Text>
                    {isMatch && (
                        <View style={styles.matchBadge}>
                            <Text style={styles.matchBadgeText}>Ver anuncio →</Text>
                        </View>
                    )}
                </View>
            </TouchableOpacity>
        );
    }

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: colors.headerBg }]}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                        <FontAwesome name="arrow-left" size={18} color="#fff" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Notificaciones</Text>
                    <View style={{ width: 36 }} />
                </View>
                <View style={styles.centered}>
                    <ActivityIndicator size="large" color={PRIMARY} />
                </View>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: colors.headerBg }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <FontAwesome name="arrow-left" size={18} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Notificaciones</Text>
                <View style={{ width: 36 }} />
            </View>

            {notifications.length === 0 ? (
                <View style={styles.centered}>
                    <FontAwesome name="bell-slash-o" size={48} color={colors.textMuted} />
                    <Text style={[styles.emptyText, { color: colors.text }]}>Sin notificaciones</Text>
                    <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>
                        Cuando haya matches con tus anuncios o solicitudes aparecerán aquí
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={notifications}
                    renderItem={renderNotification}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.list}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => { setRefreshing(true); fetchNotifications(); }}
                            tintColor={PRIMARY}
                        />
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 14,
        backgroundColor: PRIMARY,
    },
    backBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#fff',
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: '700',
        marginTop: 16,
    },
    emptySubtext: {
        fontSize: 14,
        textAlign: 'center',
        marginTop: 8,
        lineHeight: 20,
    },
    list: {
        padding: 12,
    },
    card: {
        flexDirection: 'row',
        padding: 14,
        borderRadius: 12,
        marginBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    cardUnread: {
        borderLeftWidth: 3,
        borderLeftColor: PRIMARY,
    },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: 22,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    matchEmoji: {
        fontSize: 22,
    },
    cardContent: {
        flex: 1,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    cardTitle: {
        fontSize: 15,
        fontWeight: '700',
        flex: 1,
    },
    cardTime: {
        fontSize: 12,
        marginLeft: 8,
    },
    cardBody: {
        fontSize: 13,
        lineHeight: 18,
    },
    matchBadge: {
        marginTop: 6,
        backgroundColor: '#FFF0F5',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        alignSelf: 'flex-start',
    },
    matchBadgeText: {
        fontSize: 12,
        fontWeight: '600',
        color: PRIMARY,
    },
});
