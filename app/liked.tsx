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
import {
    View, Text, StyleSheet, FlatList, TouchableOpacity,
    RefreshControl, Image, Dimensions, Alert,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../utils/supabase';
import { ScreenHeader } from '../components/ScreenHeader';
import { PRIMARY } from '../constants/colors';
import { Product, Apartment, FeedType } from '../types';
import { useAppTheme } from '../contexts/ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_GAP = 10;
const CARD_PADDING = 12;
const CARD_WIDTH = (SCREEN_WIDTH - CARD_PADDING * 2 - CARD_GAP) / 2;

interface LikedItem {
    id: string;
    title: string;
    description: string | null;
    price: number | null;
    image_url: string | null;
    item_type: 'product' | 'apartment';
}

export default function LikedScreen() {
    const router = useRouter();
    const [items, setItems] = useState<LikedItem[]>([]);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<'all' | 'product' | 'apartment'>('all');
    const { colors } = useAppTheme();

    const fetchLikedItems = useCallback(async () => {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                setItems([]);
                return;
            }

            let query = supabase
                .from('likes')
                .select('item_id, item_type')
                .eq('user_id', session.user.id)
                .order('created_at', { ascending: false });

            if (filter !== 'all') {
                query = query.eq('item_type', filter);
            }

            const { data: likes, error: likesError } = await query;
            if (likesError) throw likesError;

            if (!likes || likes.length === 0) {
                setItems([]);
                return;
            }

            const productIds = likes.filter((l) => l.item_type === 'product').map((l) => l.item_id);
            const apartmentIds = likes.filter((l) => l.item_type === 'apartment').map((l) => l.item_id);

            const results: LikedItem[] = [];

            if (productIds.length > 0) {
                const { data, error } = await supabase
                    .from('products')
                    .select('id, title, description, price, image_url')
                    .in('id', productIds);
                if (error) throw error;
                if (data) {
                    results.push(...data.map((p) => ({ ...p, item_type: 'product' as const })));
                }
            }

            if (apartmentIds.length > 0) {
                const { data, error } = await supabase
                    .from('apartments')
                    .select('id, title, description, price, image_url')
                    .in('id', apartmentIds);
                if (error) throw error;
                if (data) {
                    results.push(...data.map((a) => ({ ...a, item_type: 'apartment' as const })));
                }
            }

            // Maintain likes order
            const orderMap = new Map(likes.map((l, i) => [l.item_id, i]));
            results.sort((a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0));

            setItems(results);
        } catch (e: any) {
            console.error('Error fetching liked items:', e.message);
            Alert.alert('Error', 'No se pudieron cargar tus favoritos.');
        }
    }, [filter]);

    useEffect(() => {
        fetchLikedItems();
    }, [fetchLikedItems]);

    async function onRefresh() {
        setRefreshing(true);
        await fetchLikedItems();
        setRefreshing(false);
    }

    async function removeLike(itemId: string, itemType: string) {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;

            const { error } = await supabase
                .from('likes')
                .delete()
                .eq('user_id', session.user.id)
                .eq('item_id', itemId)
                .eq('item_type', itemType);

            if (error) throw error;

            setItems((prev) => prev.filter((i) => i.id !== itemId));
        } catch (e: any) {
            console.error('Error removing like:', e.message);
            Alert.alert('Error', 'No se pudo eliminar de favoritos.');
        }
    }

    function renderItem({ item }: { item: LikedItem }) {
        return (
            <TouchableOpacity
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                activeOpacity={0.8}
                onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id, type: item.item_type } })}
            >
                {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={styles.cardImage} />
                ) : (
                    <View style={styles.cardImagePlaceholder}>
                        <Text style={styles.placeholderEmoji}>
                            {item.item_type === 'product' ? 'Producto' : 'Piso'}
                        </Text>
                    </View>
                )}

                <TouchableOpacity
                    style={styles.unlikeButton}
                    onPress={() => removeLike(item.id, item.item_type)}
                >
                    <FontAwesome name="heart" size={18} color={PRIMARY} />
                </TouchableOpacity>

                <View style={styles.cardBody}>
                    <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
                    {item.price != null && (
                        <Text style={styles.cardPrice}>
                            {item.price.toFixed(2).replace('.', ',')}€{item.item_type === 'apartment' ? '/mes' : ''}
                        </Text>
                    )}
                </View>
            </TouchableOpacity>
        );
    }

    function renderEmpty() {
        return (
            <View style={styles.emptyState}>
                <FontAwesome name="heart-o" size={48} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.text }]}>No tienes favoritos</Text>
                <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Dale like a los anuncios que te gusten</Text>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader
                title="Favoritos"
                rightIcon={
                    <TouchableOpacity onPress={() => router.back()}>
                        <FontAwesome name="close" size={22} color="#fff" />
                    </TouchableOpacity>
                }
            />

            {/* Filter bar */}
            <View style={[styles.filterBar, { borderBottomColor: colors.border }]}>
                {(['all', 'product', 'apartment'] as const).map((t) => (
                    <TouchableOpacity
                        key={t}
                        style={[styles.filterBtn, filter === t && styles.filterBtnActive]}
                        onPress={() => setFilter(t)}
                    >
                        <Text style={[styles.filterText, { color: colors.textSecondary }, filter === t && styles.filterTextActive]}>
                            {t === 'all' ? 'Todo' : t === 'product' ? 'Productos' : 'Pisos'}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            <FlatList
                data={items}
                renderItem={renderItem}
                keyExtractor={(item) => item.id}
                numColumns={2}
                columnWrapperStyle={styles.row}
                contentContainerStyle={items.length === 0 ? styles.emptyContent : styles.listContent}
                ListEmptyComponent={renderEmpty}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    filterBar: {
        flexDirection: 'row',
        padding: 12,
        gap: 8,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    filterBtn: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 8,
        alignItems: 'center',
        backgroundColor: '#f0f0f0',
    },
    filterBtnActive: {
        backgroundColor: PRIMARY,
    },
    filterText: {
        fontSize: 13,
        fontWeight: '600',
        color: '#888',
    },
    filterTextActive: {
        color: '#fff',
    },
    emptyContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    listContent: {
        padding: CARD_PADDING,
        paddingBottom: 30,
    },
    row: {
        justifyContent: 'space-between',
    },
    emptyState: {
        alignItems: 'center',
        gap: 8,
    },
    emptyText: {
        fontSize: 18,
        color: '#888',
        marginTop: 8,
    },
    emptySubtext: {
        fontSize: 14,
        color: '#aaa',
    },
    card: {
        backgroundColor: '#fff',
        borderRadius: 12,
        marginBottom: CARD_GAP,
        width: CARD_WIDTH,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
        overflow: 'hidden',
    },
    cardImage: {
        width: '100%',
        height: CARD_WIDTH,
        resizeMode: 'cover',
    },
    cardImagePlaceholder: {
        width: '100%',
        height: CARD_WIDTH,
        backgroundColor: '#f0f0f0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    placeholderEmoji: {
        fontSize: 32,
    },
    unlikeButton: {
        position: 'absolute',
        top: 8,
        right: 8,
        backgroundColor: 'rgba(255,255,255,0.9)',
        borderRadius: 16,
        width: 32,
        height: 32,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    cardBody: {
        padding: 10,
    },
    cardTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#222',
        marginBottom: 4,
    },
    cardPrice: {
        fontSize: 15,
        fontWeight: 'bold',
        color: PRIMARY,
    },
});
