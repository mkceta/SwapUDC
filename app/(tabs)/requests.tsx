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
    View, Text, TextInput, TouchableOpacity, StyleSheet,
    Alert, FlatList, RefreshControl, KeyboardAvoidingView, Platform,
    Modal, Image, ActivityIndicator, ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { supabase } from '../../utils/supabase';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { useBadges } from '../../utils/BadgeContext';

const PRODUCT_CATEGORIES = ['Ropa', 'Entradas', 'Material escolar', 'Electrónica', 'Libros', 'Hogar', 'Otros'];
const APARTMENT_CATEGORIES = ['Riazor', 'Los Mallos', 'Campus', 'Monte Alto', 'Centro', 'Os Castros', 'Otras'];

type RequestType = 'product' | 'apartment';

interface Comment {
    id: string;
    content: string;
    created_at: string;
    user_id: string;
    profiles: { id: string; display_name: string | null; avatar_url: string | null } | null;
}

interface RequestItem {
    id: string;
    user_id: string;
    title: string;
    description: string | null;
    type: RequestType;
    budget: number | null;
    created_at: string;
    category: string | null;
    profiles: { id: string; email: string; display_name: string | null; avatar_url: string | null } | null;
}

export default function RequestsScreen() {
    const { colors } = useAppTheme();
    const router = useRouter();
    const [requests, setRequests] = useState<RequestItem[]>([]);
    const [refreshing, setRefreshing] = useState(false);
    const [filterType, setFilterType] = useState<RequestType | 'all'>('all');
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);

    // Create form state
    const [modalVisible, setModalVisible] = useState(false);
    const [newType, setNewType] = useState<RequestType>('product');
    const [newTitle, setNewTitle] = useState('');
    const [newDescription, setNewDescription] = useState('');
    const [newBudget, setNewBudget] = useState('');
    const [newCategory, setNewCategory] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);

    // Filters
    const [filterCategory, setFilterCategory] = useState<string | null>(null);
    const [searchText, setSearchText] = useState('');
    const [searchActive, setSearchActive] = useState(false);

    // Apartment-specific request filters
    const [newMinRooms, setNewMinRooms] = useState('');
    const [newPreferredLocation, setNewPreferredLocation] = useState('');
    const [newNeedsFurnished, setNewNeedsFurnished] = useState(false);
    const [newNeedsHeating, setNewNeedsHeating] = useState(false);
    const [newNeedsElevator, setNewNeedsElevator] = useState(false);
    const [newNeedsParking, setNewNeedsParking] = useState(false);
    const [newAllowsPets, setNewAllowsPets] = useState(false);

    // Comments state
    const [expandedRequest, setExpandedRequest] = useState<string | null>(null);
    const [comments, setComments] = useState<Record<string, Comment[]>>({});
    const [commentText, setCommentText] = useState('');
    const [loadingComments, setLoadingComments] = useState<string | null>(null);
    const [postingComment, setPostingComment] = useState(false);

    const { markRequestsSeen } = useBadges();

    useEffect(() => {
        (async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (session) setCurrentUserId(session.user.id);
        })();
        markRequestsSeen();
    }, []);

    const fetchRequests = useCallback(async () => {
        try {
            let query = supabase
                .from('requests')
                .select('*, profiles(id, email, display_name, avatar_url)')
                .order('created_at', { ascending: false });

            if (filterType !== 'all') {
                query = query.eq('type', filterType);
            }

            if ((filterType === 'product' || filterType === 'apartment') && filterCategory) {
                query = query.eq('category', filterCategory);
            }

            if (searchText.trim()) {
                query = query.or(`title.ilike.%${searchText}%,description.ilike.%${searchText}%`);
            }

            const { data, error } = await query;
            if (error) console.error('Error fetching requests:', error.message);
            setRequests((data as RequestItem[]) ?? []);
        } catch (e) {
            console.error('Network error:', e);
        }
    }, [filterType, filterCategory, searchText]);

    useEffect(() => {
        fetchRequests();
    }, [fetchRequests]);

    async function onRefresh() {
        setRefreshing(true);
        await fetchRequests();
        setRefreshing(false);
    }

    async function handleCreate() {
        if (!newTitle.trim()) {
            Alert.alert('Error', 'El título es obligatorio');
            return;
        }

        if (newType === 'product' && !newCategory) {
            Alert.alert('Error', 'Selecciona una categoría');
            return;
        }

        setCreating(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                Alert.alert('Error', 'Debes iniciar sesión');
                setCreating(false);
                return;
            }

            const insertData: any = {
                user_id: session.user.id,
                title: newTitle.trim(),
                description: newDescription.trim() || null,
                type: newType,
                budget: newBudget ? parseFloat(newBudget) : null,
                category: newType === 'product' ? newCategory : null,
            };

            if (newType === 'apartment') {
                insertData.min_rooms = newMinRooms ? parseInt(newMinRooms) : null;
                insertData.preferred_location = newPreferredLocation.trim() || null;
                insertData.needs_furnished = newNeedsFurnished;
                insertData.needs_heating = newNeedsHeating;
                insertData.needs_elevator = newNeedsElevator;
                insertData.needs_parking = newNeedsParking;
                insertData.allows_pets_needed = newAllowsPets;
            }

            const { error } = await supabase.from('requests').insert(insertData);

            if (error) {
                Alert.alert('Error', error.message);
            } else {
                Alert.alert('Publicado', 'Tu solicitud se ha creado correctamente.');
                setNewTitle('');
                setNewDescription('');
                setNewBudget('');
                setNewMinRooms('');
                setNewPreferredLocation('');
                setNewNeedsFurnished(false);
                setNewNeedsHeating(false);
                setNewNeedsElevator(false);
                setNewNeedsParking(false);
                setNewAllowsPets(false);
                setNewCategory(null);
                setModalVisible(false);
                fetchRequests();
            }
        } catch (e) {
            Alert.alert('Error', 'Error de conexión. Inténtalo de nuevo.');
        } finally {
            setCreating(false);
        }
    }

    async function fetchComments(requestId: string) {
        setLoadingComments(requestId);
        try {
            const { data, error } = await supabase
                .from('request_comments')
                .select('*, profiles!request_comments_user_id_profiles_fkey(id, display_name, avatar_url)')
                .eq('request_id', requestId)
                .order('created_at', { ascending: true });

            if (error) throw error;
            setComments(prev => ({ ...prev, [requestId]: (data as Comment[]) || [] }));
        } catch (e: any) {
            console.error('Error fetching comments:', e.message);
        } finally {
            setLoadingComments(null);
        }
    }

    async function handlePostComment(requestId: string) {
        if (!commentText.trim()) return;
        if (!currentUserId) {
            Alert.alert('Error', 'Debes iniciar sesión para comentar');
            return;
        }

        setPostingComment(true);
        try {
            const { error } = await supabase.from('request_comments').insert({
                request_id: requestId,
                user_id: currentUserId,
                content: commentText.trim(),
            });

            if (error) throw error;
            setCommentText('');
            fetchComments(requestId);
        } catch (e: any) {
            Alert.alert('Error', 'No se pudo publicar el comentario');
        } finally {
            setPostingComment(false);
        }
    }

    async function handleDeleteRequest(requestId: string) {
        Alert.alert('Eliminar solicitud', '¿Estás seguro?', [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Eliminar', style: 'destructive', onPress: async () => {
                    try {
                        const { error } = await supabase.from('requests').delete().eq('id', requestId);
                        if (error) throw error;
                        fetchRequests();
                    } catch (e: any) {
                        Alert.alert('Error', 'No se pudo eliminar');
                    }
                }
            }
        ]);
    }

    function toggleComments(requestId: string) {
        if (expandedRequest === requestId) {
            setExpandedRequest(null);
        } else {
            setExpandedRequest(requestId);
            if (!comments[requestId]) {
                fetchComments(requestId);
            }
        }
        setCommentText('');
    }

    async function startChatWithUser(userId: string) {
        if (!currentUserId) {
            Alert.alert('Error', 'Debes iniciar sesión');
            return;
        }
        if (currentUserId === userId) {
            Alert.alert('Aviso', 'No puedes contactar contigo mismo');
            return;
        }

        try {
            // Check existing conversation without a product/apartment context
            const { data: existing } = await supabase
                .from('conversations')
                .select('id')
                .or(`and(buyer_id.eq.${currentUserId},seller_id.eq.${userId}),and(buyer_id.eq.${userId},seller_id.eq.${currentUserId})`)
                .is('product_id', null)
                .is('apartment_id', null)
                .maybeSingle();

            if (existing) {
                router.push({ pathname: '/chat/[id]', params: { id: existing.id } });
                return;
            }

            const { data: newConv, error } = await supabase
                .from('conversations')
                .insert({ buyer_id: currentUserId, seller_id: userId })
                .select('id')
                .single();

            if (error) throw error;
            router.push({ pathname: '/chat/[id]', params: { id: newConv.id } });
        } catch (e: any) {
            Alert.alert('Error', 'No se pudo iniciar la conversación');
        }
    }

    function getTypeLabel(type: RequestType) {
        return type === 'product' ? 'Material' : 'Piso';
    }

    function getTimeAgo(dateStr: string) {
        const diff = Date.now() - new Date(dateStr).getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Ahora';
        if (mins < 60) return `Hace ${mins}m`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `Hace ${hours}h`;
        const days = Math.floor(hours / 24);
        return `Hace ${days}d`;
    }

    function renderComment(comment: Comment) {
        return (
            <View key={comment.id} style={styles.commentItem}>
                <TouchableOpacity
                    onPress={() => comment.profiles?.id && router.push({ pathname: '/user/[id]', params: { id: comment.profiles.id } })}
                >
                    {comment.profiles?.avatar_url ? (
                        <Image source={{ uri: comment.profiles.avatar_url }} style={styles.commentAvatar} />
                    ) : (
                        <View style={styles.commentAvatarPlaceholder}>
                            <Text style={styles.commentAvatarLetter}>
                                {(comment.profiles?.display_name || '?')[0].toUpperCase()}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>
                <View style={styles.commentBody}>
                    <View style={styles.commentHeader}>
                        <TouchableOpacity
                            onPress={() => comment.profiles?.id && router.push({ pathname: '/user/[id]', params: { id: comment.profiles.id } })}
                        >
                            <Text style={[styles.commentAuthor, { color: colors.text }]}>
                                {comment.profiles?.display_name || 'Anónimo'}
                            </Text>
                        </TouchableOpacity>
                        <Text style={styles.commentTime}>{getTimeAgo(comment.created_at)}</Text>
                    </View>
                    <Text style={[styles.commentContent, { color: colors.textSecondary }]}>
                        {comment.content}
                    </Text>
                </View>
            </View>
        );
    }

    function renderItem({ item }: { item: RequestItem }) {
        const isOwner = currentUserId === item.user_id;
        const isExpanded = expandedRequest === item.id;
        const itemComments = comments[item.id] || [];
        const isLoadingComments = loadingComments === item.id;

        return (
            <View style={[styles.card, { backgroundColor: colors.card }]}>
                {/* Header: badge + time + owner actions */}
                <View style={styles.cardTop}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                        <View style={[styles.typeBadge, item.type === 'apartment' && styles.typeBadgeApartment]}>
                            <Text style={styles.typeBadgeText}>{getTypeLabel(item.type)}</Text>
                        </View>
                        {item.category && (
                            <View style={[styles.catBadge, { backgroundColor: colors.chipBg }]}>
                                <Text style={[styles.catBadgeText, { color: colors.textSecondary }]}>{item.category}</Text>
                            </View>
                        )}
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Text style={styles.timeAgo}>{getTimeAgo(item.created_at)}</Text>
                        {isOwner && (
                            <TouchableOpacity onPress={() => handleDeleteRequest(item.id)}>
                                <FontAwesome name="trash-o" size={16} color="#ccc" />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Content */}
                <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
                {item.description && (
                    <Text style={[styles.cardDesc, { color: colors.textSecondary }]} numberOfLines={4}>{item.description}</Text>
                )}
                {item.budget != null && (
                    <Text style={styles.cardBudget}>
                        Presupuesto: {item.budget.toFixed(2).replace('.', ',')}€{item.type === 'apartment' ? '/mes' : ''}
                    </Text>
                )}

                {/* Author row with avatar, name, and actions */}
                <View style={styles.authorRow}>
                    <TouchableOpacity
                        style={styles.authorInfo}
                        onPress={() => item.profiles?.id && router.push({ pathname: '/user/[id]', params: { id: item.profiles.id } })}
                    >
                        {item.profiles?.avatar_url ? (
                            <Image source={{ uri: item.profiles.avatar_url }} style={styles.authorAvatar} />
                        ) : (
                            <View style={styles.authorAvatarPlaceholder}>
                                <Text style={styles.authorAvatarLetter}>
                                    {(item.profiles?.display_name || item.profiles?.email || '?')[0].toUpperCase()}
                                </Text>
                            </View>
                        )}
                        <Text style={[styles.authorName, { color: colors.text }]}>
                            {item.profiles?.display_name || 'Anónimo'}
                        </Text>
                        <FontAwesome name="chevron-right" size={10} color="#ccc" />
                    </TouchableOpacity>

                    <View style={styles.authorActions}>
                        {!isOwner && (
                            <TouchableOpacity
                                style={styles.actionBtn}
                                onPress={() => item.user_id && startChatWithUser(item.user_id)}
                            >
                                <FontAwesome name="envelope-o" size={14} color={PRIMARY} />
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={[styles.actionBtn, isExpanded && styles.actionBtnActive]}
                            onPress={() => toggleComments(item.id)}
                        >
                            <FontAwesome name="comment-o" size={14} color={isExpanded ? '#fff' : PRIMARY} />
                            {itemComments.length > 0 && (
                                <Text style={[styles.commentCount, isExpanded && { color: '#fff' }]}>
                                    {itemComments.length}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Comments section */}
                {isExpanded && (
                    <View style={[styles.commentsSection, { borderTopColor: colors.border }]}>
                        {isLoadingComments ? (
                            <ActivityIndicator size="small" color={PRIMARY} style={{ marginVertical: 12 }} />
                        ) : (
                            <>
                                {itemComments.length === 0 && (
                                    <Text style={styles.noComments}>Sin comentarios todavía</Text>
                                )}
                                {itemComments.map(renderComment)}

                                {/* Comment input */}
                                <View style={styles.commentInputRow}>
                                    <TextInput
                                        style={[styles.commentInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Escribe un comentario..."
                                        placeholderTextColor={colors.placeholder}
                                        value={commentText}
                                        onChangeText={setCommentText}
                                        multiline
                                        maxLength={500}
                                    />
                                    <TouchableOpacity
                                        style={[styles.sendBtn, (!commentText.trim() || postingComment) && { opacity: 0.4 }]}
                                        onPress={() => handlePostComment(item.id)}
                                        disabled={!commentText.trim() || postingComment}
                                    >
                                        <FontAwesome name="send" size={16} color="#fff" />
                                    </TouchableOpacity>
                                </View>
                            </>
                        )}
                    </View>
                )}
            </View>
        );
    }

    function renderEmpty() {
        return (
            <View style={styles.emptyState}>
                <FontAwesome name="clipboard" size={40} color={colors.textMuted} />
                <Text style={[styles.emptyText, { color: colors.text }]}>No hay solicitudes</Text>
                <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>¡Crea una para pedir lo que necesitas!</Text>
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader title="Solicitudes" />

            <View style={[styles.filterBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
                {!searchActive ? (
                    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8 }}>
                            {(['all', 'product', 'apartment'] as const).map((t) => (
                                <TouchableOpacity
                                    key={t}
                                    style={[styles.filterBtn, filterType === t && styles.filterBtnActive]}
                                    onPress={() => { setFilterType(t); setFilterCategory(null); }}
                                >
                                    <Text style={[styles.filterText, filterType === t && styles.filterTextActive]}>
                                        {t === 'all' ? 'Todo' : t === 'product' ? 'Material' : 'Pisos'}
                                    </Text>
                                </TouchableOpacity>
                            ))}

                            {(filterType === 'product' || filterType === 'apartment') && (
                                <>
                                    <View style={{ width: 1, height: 20, backgroundColor: colors.border, marginHorizontal: 4 }} />
                                    {(filterType === 'product' ? PRODUCT_CATEGORIES : APARTMENT_CATEGORIES).map((cat) => (
                                        <TouchableOpacity
                                            key={cat}
                                            style={[styles.catFilterBtn, filterCategory === cat && styles.catFilterBtnActive]}
                                            onPress={() => setFilterCategory(filterCategory === cat ? null : cat)}
                                        >
                                            <Text style={[styles.catFilterText, filterCategory === cat && styles.catFilterTextActive]}>{cat}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </>
                            )}
                        </ScrollView>
                        <TouchableOpacity onPress={() => setSearchActive(true)} style={styles.searchIconBtn}>
                            <FontAwesome name="search" size={16} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={[styles.searchInputWrap, { backgroundColor: colors.inputBg, borderColor: PRIMARY }]}>
                        <FontAwesome name="search" size={14} color={PRIMARY} style={styles.searchIcon} />
                        <TextInput
                            style={[styles.searchInput, { color: colors.text }]}
                            placeholder="Buscar en solicitudes..."
                            placeholderTextColor={colors.placeholder}
                            value={searchText}
                            onChangeText={setSearchText}
                            autoFocus
                            returnKeyType="search"
                        />
                        <TouchableOpacity onPress={() => { setSearchActive(false); setSearchText(''); }} style={styles.searchClear}>
                            <FontAwesome name="times-circle" size={18} color={colors.textMuted} />
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            <FlatList
                data={requests}
                renderItem={renderItem}
                keyExtractor={(item) => item.id}
                contentContainerStyle={requests.length === 0 ? styles.emptyContent : styles.listContent}
                ListEmptyComponent={renderEmpty}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
            />

            {/* FAB */}
            <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                <Text style={styles.fabText}>+</Text>
            </TouchableOpacity>

            {/* Create modal */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={() => setModalVisible(false)}
            >
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.modalContainer, { backgroundColor: colors.card }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <TouchableOpacity onPress={() => setModalVisible(false)}>
                            <Text style={styles.modalCancel}>Cancelar</Text>
                        </TouchableOpacity>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Nueva solicitud</Text>
                        <View style={{ width: 60 }} />
                    </View>

                    <ScrollView
                        style={{ flex: 1 }}
                        contentContainerStyle={{ flexGrow: 1 }}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.mContent}>
                            <Text style={[styles.label, { color: colors.text }]}>¿Qué necesitas?</Text>
                            <View style={styles.typeSelector}>
                                <TouchableOpacity
                                    style={[styles.typeButton, { backgroundColor: colors.card, borderColor: colors.border }, newType === 'product' && styles.typeButtonActive]}
                                    onPress={() => setNewType('product')}
                                >
                                    <Text style={[styles.typeButtonText, newType === 'product' && styles.typeButtonTextActive]}>Material</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.typeButton, { backgroundColor: colors.card, borderColor: colors.border }, newType === 'apartment' && styles.typeButtonActive]}
                                    onPress={() => setNewType('apartment')}
                                >
                                    <Text style={[styles.typeButtonText, newType === 'apartment' && styles.typeButtonTextActive]}>Piso</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Título <Text style={styles.required}>*</Text></Text>
                            <TextInput
                                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                placeholder={newType === 'product' ? 'Ej: Busco calculadora científica' : 'Ej: Busco piso cerca del campus'}
                                placeholderTextColor={colors.placeholder}
                                value={newTitle}
                                onChangeText={setNewTitle}
                                maxLength={200}
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Descripción</Text>
                            <TextInput
                                style={[styles.input, styles.textArea, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                placeholder="Describe lo que necesitas con más detalle..."
                                placeholderTextColor={colors.placeholder}
                                value={newDescription}
                                onChangeText={setNewDescription}
                                multiline
                                numberOfLines={4}
                                textAlignVertical="top"
                                maxLength={2000}
                            />

                            {(newType === 'product' || newType === 'apartment') && (
                                <>
                                    <Text style={[styles.label, { color: colors.text }]}>{newType === 'product' ? 'Categoría' : 'Zona Preferida'} <Text style={styles.required}>*</Text></Text>
                                    <View style={styles.chipsContainer}>
                                        {(newType === 'product' ? PRODUCT_CATEGORIES : APARTMENT_CATEGORIES).map((cat) => (
                                            <TouchableOpacity
                                                key={cat}
                                                style={[styles.chip, newCategory === cat && styles.chipActive]}
                                                onPress={() => setNewCategory(newCategory === cat ? null : cat)}
                                            >
                                                <Text style={[styles.chipText, newCategory === cat && styles.chipTextActive]}>{cat}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </>
                            )}

                            <Text style={[styles.label, { color: colors.text }]}>Presupuesto maximo (EUR, opcional)</Text>
                            <TextInput
                                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                placeholder={newType === 'product' ? 'Tu presupuesto' : 'Maximo mensual'}
                                placeholderTextColor={colors.placeholder}
                                value={newBudget}
                                onChangeText={setNewBudget}
                                keyboardType="numeric"
                            />

                            {newType === 'apartment' && (
                                <>
                                    <View style={styles.dividerLine} />
                                    <Text style={[styles.sectionLabel, { color: colors.text }]}>Filtros de piso</Text>

                                    <Text style={[styles.label, { color: colors.text }]}>Habitaciones minimas</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: 2"
                                        placeholderTextColor={colors.placeholder}
                                        value={newMinRooms}
                                        onChangeText={setNewMinRooms}
                                        keyboardType="numeric"
                                    />

                                    <Text style={[styles.label, { color: colors.text }]}>Zona preferida</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: Cerca del campus, Riazor..."
                                        placeholderTextColor={colors.placeholder}
                                        value={newPreferredLocation}
                                        onChangeText={setNewPreferredLocation}
                                    />

                                    <Text style={[styles.label, { color: colors.text }]}>Necesidades</Text>
                                    <View style={styles.toggleGrid}>
                                        {[
                                            { label: 'Amueblado', val: newNeedsFurnished, set: setNewNeedsFurnished, icon: 'bed' as const },
                                            { label: 'Calefaccion', val: newNeedsHeating, set: setNewNeedsHeating, icon: 'fire' as const },
                                            { label: 'Ascensor', val: newNeedsElevator, set: setNewNeedsElevator, icon: 'arrow-up' as const },
                                            { label: 'Parking', val: newNeedsParking, set: setNewNeedsParking, icon: 'car' as const },
                                            { label: 'Mascotas', val: newAllowsPets, set: setNewAllowsPets, icon: 'paw' as const },
                                        ].map((item) => (
                                            <TouchableOpacity
                                                key={item.label}
                                                style={[
                                                    styles.toggleChip,
                                                    { borderColor: item.val ? PRIMARY : colors.border, backgroundColor: item.val ? `${PRIMARY}15` : colors.inputBg },
                                                ]}
                                                onPress={() => item.set(!item.val)}
                                            >
                                                <FontAwesome name={item.icon} size={14} color={item.val ? PRIMARY : '#999'} />
                                                <Text style={[styles.toggleChipText, { color: item.val ? PRIMARY : colors.textSecondary }]}>{item.label}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </>
                            )}

                            <TouchableOpacity
                                style={[styles.submitBtn, creating && styles.submitBtnDisabled]}
                                onPress={handleCreate}
                                disabled={creating}
                            >
                                <Text style={styles.submitBtnText}>
                                    {creating ? 'Publicando...' : 'Publicar solicitud'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </ScrollView>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    filterBar: {
        flexDirection: 'row',
        padding: 12,
        gap: 8,
        borderBottomWidth: 1,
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
        padding: 12,
        paddingBottom: 80,
    },
    emptyState: {
        alignItems: 'center',
    },
    emptyIcon: {
        fontSize: 48,
        marginBottom: 16,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    emptySubtext: {
        fontSize: 14,
        marginTop: 8,
    },
    // Card
    card: {
        borderRadius: 14,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOpacity: 0.04,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        elevation: 2,
    },
    cardTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    typeBadge: {
        backgroundColor: '#FDF0F7',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
    },
    typeBadgeApartment: {
        backgroundColor: '#EEF6FF',
    },
    typeBadgeText: {
        fontSize: 12,
        fontWeight: '600',
        color: PRIMARY,
    },
    timeAgo: {
        fontSize: 12,
        color: '#aaa',
    },
    cardTitle: {
        fontSize: 17,
        fontWeight: 'bold',
        marginBottom: 6,
    },
    cardDesc: {
        fontSize: 14,
        marginBottom: 8,
        lineHeight: 20,
    },
    cardBudget: {
        fontSize: 14,
        fontWeight: '600',
        color: PRIMARY,
        marginBottom: 8,
    },
    // Author row
    authorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 4,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.04)',
    },
    authorInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    authorAvatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
    },
    authorAvatarPlaceholder: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    authorAvatarLetter: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    authorName: {
        fontSize: 13,
        fontWeight: '600',
    },
    authorActions: {
        flexDirection: 'row',
        gap: 6,
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.08)',
        backgroundColor: 'rgba(0,0,0,0.02)',
    },
    actionBtnActive: {
        backgroundColor: PRIMARY,
        borderColor: PRIMARY,
    },
    commentCount: {
        fontSize: 12,
        fontWeight: '600',
        color: PRIMARY,
    },
    // Comments section
    commentsSection: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
    },
    noComments: {
        fontSize: 13,
        color: '#aaa',
        textAlign: 'center',
        marginBottom: 10,
    },
    // Category badges
    catBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 4,
        justifyContent: 'center',
    },
    catBadgeText: {
        fontSize: 11,
        fontWeight: '500',
    },
    catFilterBar: {
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
    },
    catFilterContent: {
        paddingHorizontal: 12,
        gap: 8,
    },
    catFilterBtn: {
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 20,
        backgroundColor: '#f5f5f5',
        borderWidth: 1,
        borderColor: '#eee',
    },
    catFilterBtnActive: {
        backgroundColor: PRIMARY,
        borderColor: PRIMARY,
    },
    catFilterText: {
        fontSize: 13,
        color: '#666',
    },
    catFilterTextActive: {
        color: '#fff',
        fontWeight: 'bold',
    },
    // Form extras
    chipsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 16,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#ddd',
        backgroundColor: '#fff',
    },
    chipActive: {
        borderColor: PRIMARY,
        backgroundColor: '#FDF0F7',
    },
    chipText: {
        fontSize: 13,
        color: '#666',
    },
    chipTextActive: {
        color: PRIMARY,
        fontWeight: 'bold',
    },
    commentItem: {
        flexDirection: 'row',
        marginBottom: 12,
        gap: 10,
    },
    commentAvatar: {
        width: 30,
        height: 30,
        borderRadius: 15,
    },
    commentAvatarPlaceholder: {
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#ddd',
        justifyContent: 'center',
        alignItems: 'center',
    },
    commentAvatarLetter: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    commentBody: {
        flex: 1,
    },
    commentHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 2,
    },
    commentAuthor: {
        fontSize: 13,
        fontWeight: '600',
    },
    commentTime: {
        fontSize: 11,
        color: '#aaa',
    },
    commentContent: {
        fontSize: 13,
        lineHeight: 18,
    },
    commentInputRow: {
        flexDirection: 'row',
        gap: 8,
        alignItems: 'flex-end',
        marginTop: 4,
    },
    commentInput: {
        flex: 1,
        minHeight: 36,
        maxHeight: 80,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 14,
    },
    sendBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    // FAB
    fab: {
        position: 'absolute',
        bottom: 24,
        right: 20,
        backgroundColor: PRIMARY,
        width: 56,
        height: 56,
        borderRadius: 28,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
        elevation: 6,
    },
    fabText: {
        color: '#fff',
        fontSize: 28,
        fontWeight: 'bold',
        marginTop: -2,
    },
    // Modal
    modalContainer: {
        flex: 1,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
    },
    modalCancel: {
        fontSize: 16,
        color: PRIMARY,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: 'bold',
    },
    mContent: {
        padding: 20,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 8,
        marginTop: 10,
    },
    required: {
        color: PRIMARY,
        fontWeight: 'bold',
    },
    typeSelector: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 10,
    },
    typeButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 10,
        borderWidth: 2,
        borderColor: '#ddd',
        alignItems: 'center',
    },
    typeButtonActive: {
        borderColor: PRIMARY,
        backgroundColor: '#FDF0F7',
    },
    typeButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#888',
    },
    typeButtonTextActive: {
        color: PRIMARY,
    },
    input: {
        height: 50,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 15,
        marginBottom: 15,
        fontSize: 16,
    },
    textArea: {
        height: 100,
        paddingTop: 12,
    },
    submitBtn: {
        backgroundColor: PRIMARY,
        height: 50,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 15,
    },
    submitBtnDisabled: {
        opacity: 0.6,
    },
    submitBtnText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    dividerLine: {
        height: 1,
        backgroundColor: '#E8E8E8',
        marginVertical: 12,
    },
    sectionLabel: {
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 10,
    },
    toggleGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 15,
    },
    toggleChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        borderWidth: 1.5,
    },
    toggleChipText: {
        fontSize: 13,
        fontWeight: '600',
    },
    // Search & Filter Bar
    searchIconBtn: {
        padding: 8,
        borderRadius: 8,
        backgroundColor: 'rgba(0,0,0,0.02)',
    },
    searchInputWrap: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        height: 38,
        borderRadius: 20,
        paddingHorizontal: 12,
        borderWidth: 1.5,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        marginLeft: 8,
        padding: 0,
    },
    searchIcon: {
        marginRight: 4,
    },
    searchClear: {
        padding: 4,
    },
});
