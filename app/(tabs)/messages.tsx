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

import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../utils/supabase';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { Conversation } from '../../types';
import { useBadges } from '../../utils/BadgeContext';

const ARCHIVED_KEY = 'archived_conversations';

async function getArchivedIds(): Promise<string[]> {
    try {
        const raw = await AsyncStorage.getItem(ARCHIVED_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch {
        return [];
    }
}

async function setArchivedIds(ids: string[]): Promise<void> {
    await AsyncStorage.setItem(ARCHIVED_KEY, JSON.stringify(ids));
}

export default function MessagesScreen() {
    const { colors } = useAppTheme();
    const [allConversations, setAllConversations] = useState<Conversation[]>([]);
    const [archivedIds, setArchivedIdsState] = useState<string[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [showArchived, setShowArchived] = useState(false);
    const router = useRouter();
    const { markMessagesRead } = useBadges();

    // Load archived IDs from local storage
    useEffect(() => {
        getArchivedIds().then(setArchivedIdsState);
        markMessagesRead();
    }, []);

    const fetchConversations = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            const { data, error } = await supabase
                .from('conversations')
                .select(`
                    id,
                    created_at,
                    buyer_id,
                    seller_id,
                    product_id,
                    apartment_id,
                    products(id, title, image_url),
                    apartments(id, title, image_url),
                    buyer:profiles!conversations_buyer_id_fkey(id, display_name, avatar_url),
                    seller:profiles!conversations_seller_id_fkey(id, display_name, avatar_url),
                    messages(id, content, created_at)
                `)
                .or(`buyer_id.eq.${session.user.id},seller_id.eq.${session.user.id}`)
                .order('created_at', { ascending: false });

            if (error) throw error;

            const formatted: Conversation[] = (data || []).map((conv: any) => {
                const isBuyer = conv.buyer_id === session.user.id;
                const otherParticipant = isBuyer ? conv.seller : conv.buyer;
                const item = conv.products || conv.apartments;

                const msgs = Array.isArray(conv.messages) ? conv.messages : [];
                const lastMsg = msgs.length > 0
                    ? [...msgs].sort((a: any, b: any) =>
                        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                    )[0]
                    : undefined;

                return {
                    ...conv,
                    other_participant: otherParticipant,
                    item_title: item?.title || 'Anuncio sin título',
                    item_image: item?.image_url,
                    last_message: lastMsg
                };
            });

            setAllConversations(formatted);
        } catch (e: any) {
            Alert.alert('Error al cargar mensajes', e.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchConversations();

        const channel = supabase
            .channel('messages_list_refresh')
            .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, () => {
                fetchConversations();
            })
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [fetchConversations]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchConversations();
    };

    // Filter conversations based on archived state
    const displayedConversations = allConversations.filter(conv =>
        showArchived ? archivedIds.includes(conv.id) : !archivedIds.includes(conv.id)
    );

    async function toggleArchive(conversationId: string) {
        const isCurrentlyArchived = archivedIds.includes(conversationId);
        const newIds = isCurrentlyArchived
            ? archivedIds.filter(id => id !== conversationId)
            : [...archivedIds, conversationId];

        setArchivedIdsState(newIds);
        await setArchivedIds(newIds);
    }

    function handleLongPress(item: Conversation) {
        const isArchived = archivedIds.includes(item.id);
        Alert.alert(
            isArchived ? 'Desarchivar chat' : 'Archivar chat',
            `¿Quieres ${isArchived ? 'desarchivar' : 'archivar'} esta conversación?`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: isArchived ? 'Desarchivar' : 'Archivar',
                    onPress: () => toggleArchive(item.id)
                }
            ]
        );
    }

    function renderConversation({ item }: { item: Conversation }) {
        return (
            <TouchableOpacity
                style={[styles.convCard, { backgroundColor: colors.card }]}
                onPress={() => router.push({ pathname: '/chat/[id]', params: { id: item.id } })}
                onLongPress={() => handleLongPress(item)}
            >
                <View style={styles.avatarContainer}>
                    {item.other_participant?.avatar_url ? (
                        <Image source={{ uri: item.other_participant.avatar_url }} style={styles.avatar} />
                    ) : (
                        <View style={styles.avatarPlaceholder}>
                            <Text style={styles.avatarText}>
                                {(item.other_participant?.display_name || '?')[0].toUpperCase()}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.convInfo}>
                    <View style={styles.convHeader}>
                        <Text style={[styles.participantName, { color: colors.text }]} numberOfLines={1}>
                            {item.other_participant?.display_name || 'Usuario'}
                        </Text>
                        {item.last_message && (
                            <Text style={[styles.timeText, { color: colors.textSecondary }]}>
                                {new Date(item.last_message.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </Text>
                        )}
                    </View>

                    <Text style={[styles.itemTitle, { color: colors.textSecondary }]} numberOfLines={1}>
                        {item.item_title}
                    </Text>

                    <Text style={[styles.lastMessage, { color: colors.textSecondary }]} numberOfLines={1}>
                        {item.last_message?.content || 'Sin mensajes todavía'}
                    </Text>
                </View>

                {item.item_image && (
                    <Image source={{ uri: item.item_image }} style={styles.itemImage} />
                )}
            </TouchableOpacity>
        );
    }

    if (loading && !refreshing) {
        return (
            <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        );
    }

    const archivedCount = allConversations.filter(c => archivedIds.includes(c.id)).length;

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader title="Mensajes" />

            <View style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    style={[styles.tab, !showArchived && styles.activeTab]}
                    onPress={() => setShowArchived(false)}
                >
                    <Text style={[styles.tabText, { color: !showArchived ? PRIMARY : colors.textSecondary }]}>
                        Chats
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tab, showArchived && styles.activeTab]}
                    onPress={() => setShowArchived(true)}
                >
                    <Text style={[styles.tabText, { color: showArchived ? PRIMARY : colors.textSecondary }]}>
                        Archivados{archivedCount > 0 ? ` (${archivedCount})` : ''}
                    </Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={displayedConversations}
                renderItem={renderConversation}
                keyExtractor={(item) => item.id}
                contentContainerStyle={displayedConversations.length === 0 ? styles.emptyContent : styles.list}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <FontAwesome name={showArchived ? 'archive' : 'comments-o'} size={40} color={colors.textMuted} />
                        <Text style={[styles.emptyText, { color: colors.text }]}>
                            {showArchived ? 'No hay chats archivados' : 'No tienes mensajes'}
                        </Text>
                        <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>
                            {showArchived
                                ? 'Mantén pulsado un chat para archivarlo'
                                : 'Tus conversaciones aparecerán aquí'}
                        </Text>
                    </View>
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    centered: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    tabBar: {
        flexDirection: 'row',
        paddingHorizontal: 15,
        borderBottomWidth: 1,
    },
    tab: {
        paddingVertical: 12,
        paddingHorizontal: 20,
        marginRight: 10,
    },
    activeTab: {
        borderBottomWidth: 2,
        borderBottomColor: PRIMARY,
    },
    tabText: {
        fontSize: 15,
        fontWeight: '600',
    },
    list: {
        paddingVertical: 10,
    },
    emptyContent: {
        flex: 1,
        justifyContent: 'center',
    },
    convCard: {
        flexDirection: 'row',
        padding: 15,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
        alignItems: 'center',
    },
    avatarContainer: {
        marginRight: 15,
    },
    avatar: {
        width: 54,
        height: 54,
        borderRadius: 27,
    },
    avatarPlaceholder: {
        width: 54,
        height: 54,
        borderRadius: 27,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        color: '#fff',
        fontSize: 20,
        fontWeight: 'bold',
    },
    convInfo: {
        flex: 1,
        justifyContent: 'center',
    },
    convHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 2,
    },
    participantName: {
        fontSize: 16,
        fontWeight: 'bold',
        flex: 1,
    },
    timeText: {
        fontSize: 12,
    },
    itemTitle: {
        fontSize: 13,
        fontWeight: '500',
        marginBottom: 2,
    },
    lastMessage: {
        fontSize: 14,
    },
    itemImage: {
        width: 44,
        height: 44,
        borderRadius: 6,
        marginLeft: 10,
        backgroundColor: '#f0f0f0',
    },
    emptyContainer: {
        alignItems: 'center',
        padding: 40,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: 16,
    },
    emptyText: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    emptySubtext: {
        fontSize: 15,
        textAlign: 'center',
    },
});
