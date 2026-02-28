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

import React, { useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import {
    View, Text, StyleSheet, ScrollView, Image, TouchableOpacity,
    Dimensions, ActivityIndicator, Alert, NativeSyntheticEvent,
    NativeScrollEvent, TextInput, Modal, Linking, Platform,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../utils/supabase';
import { ImageViewer } from '../../components/ImageViewer';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { ListingDetail, UserStats } from '../../types';
import { sendNotification } from '../../utils/notifications';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function ListingDetailScreen() {
    const { id, type } = useLocalSearchParams<{ id: string; type: string }>();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors } = useAppTheme();
    const [item, setItem] = useState<ListingDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [isLiked, setIsLiked] = useState(false);
    const [buying, setBuying] = useState(false);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [fullscreenVisible, setFullscreenVisible] = useState(false);
    const [sellerStats, setSellerStats] = useState<UserStats>({ avg_rating: 0, review_count: 0, listing_count: 0 });
    const [deleting, setDeleting] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false);
    const [editTitle, setEditTitle] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editPrice, setEditPrice] = useState('');
    const [saving, setSaving] = useState(false);

    const isApartment = type === 'apartment';
    const table = isApartment ? 'apartments' : 'products';

    useEffect(() => {
        loadItem();
        checkLike();
    }, [id, type]);

    async function loadItem() {
        setLoading(true);
        try {
            const { data, error } = await supabase
                .from(table)
                .select('*, profiles(id, email, display_name, avatar_url, study_field, last_seen, show_study_field)')
                .eq('id', id)
                .single();

            if (error) {
                throw error;
            }
            setItem(data as ListingDetail);

            // Fetch seller stats
            if (data?.user_id) {
                const { data: statsData } = await supabase.rpc('get_user_stats', { user_uuid: data.user_id });
                if (statsData && statsData.length > 0) {
                    setSellerStats(statsData[0]);
                }
            }
        } catch (e: any) {
            console.error('Load error:', e.message);
            Alert.alert('Error', 'No se pudo cargar el anuncio.');
            router.back();
        } finally {
            setLoading(false);
        }
    }

    async function checkLike() {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) return;
            setCurrentUserId(session.user.id);

            const { data, error } = await supabase
                .from('likes')
                .select('id')
                .eq('user_id', session.user.id)
                .eq('item_id', id)
                .eq('item_type', isApartment ? 'apartment' : 'product')
                .maybeSingle();

            if (error) throw error;
            setIsLiked(!!data);
        } catch (e: any) {
            console.error('Error checking like:', e.message);
        }
    }

    async function handleBuy() {
        if (!item || isApartment) return;
        setBuying(true);

        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                Alert.alert('Inicia sesión', 'Debes estar conectado para realizar una compra.');
                return;
            }

            // 1. Create PaymentIntent via Edge Function
            const { data, error: fnError } = await supabase.functions.invoke('stripe-checkout', {
                body: {
                    listing_id: item.id,
                    listing_type: type === 'apartment' ? 'apartment' : 'product'
                }
            });

            if (fnError) throw fnError;
            const { url } = data;

            if (url) {
                // 2. Open Stripe Checkout in Browser
                await WebBrowser.openBrowserAsync(url);

                // 3. Inform user (webhook will handle the rest)
                Alert.alert(
                    'Pago iniciado',
                    'Por favor, completa el pago en el navegador. Recibirás una notificación cuando se confirme.'
                );
                loadItem(); // Refresh to check status
            }



        } catch (e: any) {
            console.error('Checkout error:', e.message);
            Alert.alert('Error', e.message || 'No se pudo procesar el pago.');
        } finally {
            setBuying(false);
        }
    }

    async function toggleLike() {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                Alert.alert('Inicia sesión', 'Debes estar conectado para dar me gusta.');
                return;
            }

            const itemType = isApartment ? 'apartment' : 'product';

            if (isLiked) {
                const { error } = await supabase
                    .from('likes')
                    .delete()
                    .eq('user_id', session.user.id)
                    .eq('item_id', id)
                    .eq('item_type', itemType);

                if (error) throw error;
                setIsLiked(false);
            } else {
                const { error } = await supabase.from('likes').insert({
                    user_id: session.user.id,
                    item_id: id,
                    item_type: itemType,
                });

                if (error) throw error;
                setIsLiked(true);

                // Send notification to the item owner
                if (item && item.user_id !== session.user.id) {
                    sendNotification(
                        item.user_id,
                        'Nuevo me gusta',
                        `A alguien le gusta tu ${isApartment ? 'piso' : 'producto'}: ${item.title}`,
                        { listing_id: id, listing_type: itemType }
                    );
                }
            }
        } catch (e: any) {
            console.error('Error toggling like:', e.message);
            Alert.alert('Error', 'No se pudo procesar tu "me gusta".');
        }
    }

    async function startChat() {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                Alert.alert('Inicia sesión', 'Debes estar conectado para contactar con el vendedor.');
                return;
            }

            if (session.user.id === item?.user_id) {
                Alert.alert('Aviso', 'No puedes contactar contigo mismo.');
                return;
            }

            // Check if conversation already exists
            const { data: existing, error: findError } = await supabase
                .from('conversations')
                .select('id')
                .eq(isApartment ? 'apartment_id' : 'product_id', id)
                .eq('buyer_id', session.user.id)
                .maybeSingle();

            if (findError) throw findError;

            if (existing) {
                router.push({ pathname: '/chat/[id]', params: { id: existing.id } });
                return;
            }

            // Create new conversation
            const { data: newConv, error: createError } = await supabase
                .from('conversations')
                .insert({
                    [isApartment ? 'apartment_id' : 'product_id']: id,
                    buyer_id: session.user.id,
                    seller_id: item?.user_id,
                })
                .select('id')
                .single();

            if (createError) throw createError;

            router.push({ pathname: '/chat/[id]', params: { id: newConv.id } });
        } catch (e: any) {
            console.error('Error starting chat:', e.message);
            Alert.alert('Error', 'No se pudo iniciar la conversación.');
        }
    }

    function formatDate(dateStr: string) {
        const d = new Date(dateStr);
        return d.toLocaleDateString('es-ES', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    }

    function getTimeAgo(dateStr: string) {
        const diff = Date.now() - new Date(dateStr).getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Ahora';
        if (mins < 60) return `Hace ${mins} min`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `Hace ${hours}h`;
        const days = Math.floor(hours / 24);
        if (days < 7) return `Hace ${days}d`;
        return formatDate(dateStr);
    }

    async function handleDelete() {
        if (!item) return;
        Alert.alert(
            'Eliminar anuncio',
            '¿Estás seguro de que quieres eliminar este anuncio? Esta acción no se puede deshacer.',
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Eliminar', style: 'destructive',
                    onPress: async () => {
                        setDeleting(true);
                        try {
                            // Delete related images from storage
                            if (item.image_urls && item.image_urls.length > 0) {
                                const paths = item.image_urls.map(url => {
                                    const parts = url.split('/listings/');
                                    return parts.length > 1 ? parts[1] : '';
                                }).filter(Boolean);
                                if (paths.length > 0) {
                                    await supabase.storage.from('listings').remove(paths);
                                }
                            }
                            const { error } = await supabase.from(table).delete().eq('id', item.id);
                            if (error) throw error;
                            Alert.alert('Eliminado', 'El anuncio se ha eliminado correctamente.');
                            router.back();
                        } catch (e: any) {
                            console.error('Delete error:', e.message);
                            Alert.alert('Error', 'No se pudo eliminar el anuncio.');
                        } finally {
                            setDeleting(false);
                        }
                    }
                }
            ]
        );
    }

    function openEditModal() {
        if (!item) return;
        setEditTitle(item.title);
        setEditDescription(item.description || '');
        setEditPrice(item.price != null ? item.price.toString() : '');
        setEditModalVisible(true);
    }

    async function handleSaveEdit() {
        if (!editTitle.trim()) {
            Alert.alert('Error', 'El título es obligatorio');
            return;
        }
        setSaving(true);
        try {
            const updateData: any = {
                title: editTitle.trim(),
                description: editDescription.trim() || null,
                price: editPrice ? parseFloat(editPrice) : null,
            };
            const { error } = await supabase.from(table).update(updateData).eq('id', id);
            if (error) throw error;
            setEditModalVisible(false);
            Alert.alert('Guardado', 'El anuncio se ha actualizado correctamente.');
            loadItem();
        } catch (e: any) {
            console.error('Edit error:', e.message);
            Alert.alert('Error', 'No se pudo guardar los cambios.');
        } finally {
            setSaving(false);
        }
    }

    function onImageScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
        const index = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
        setActiveImageIndex(index);
    }

    if (loading) {
        return (
            <View style={[styles.container, styles.centered, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        );
    }

    if (!item) return null;

    // Build images array: prefer image_urls, fallback to image_url
    const images: string[] = (item.image_urls && item.image_urls.length > 0)
        ? item.image_urls
        : item.image_url
            ? [item.image_url]
            : [];

    const isOwner = currentUserId === item.user_id;

    return (
        <>
            <View style={[styles.container, { backgroundColor: colors.background }]}>
                <ScrollView bounces={false} showsVerticalScrollIndicator={false}>

                    {/* ─── Image Carousel ─── */}
                    {images.length > 0 ? (
                        <View>
                            <ScrollView
                                horizontal
                                pagingEnabled
                                showsHorizontalScrollIndicator={false}
                                onScroll={onImageScroll}
                                scrollEventThrottle={16}
                            >
                                {images.map((uri, i) => (
                                    <TouchableOpacity
                                        key={i}
                                        activeOpacity={0.9}
                                        onPress={() => {
                                            setFullscreenVisible(true);
                                        }}
                                    >
                                        <Image source={{ uri }} style={styles.carouselImage} />
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                            {/* Dot indicators */}
                            {images.length > 1 && (
                                <View style={styles.dotContainer}>
                                    {images.map((_, i) => (
                                        <View
                                            key={i}
                                            style={[
                                                styles.dot,
                                                i === activeImageIndex && styles.dotActive,
                                            ]}
                                        />
                                    ))}
                                </View>
                            )}
                            {/* Photo counter */}
                            {images.length > 1 && (
                                <View style={styles.photoCounter}>
                                    <FontAwesome name="camera" size={12} color="#fff" />
                                    <Text style={styles.photoCounterText}>
                                        {activeImageIndex + 1}/{images.length}
                                    </Text>
                                </View>
                            )}
                        </View>
                    ) : (
                        <View style={styles.heroPlaceholder}>
                            <Text style={styles.heroPlaceholderEmoji}>
                                {isApartment ? 'Piso' : 'Producto'}
                            </Text>
                            <Text style={styles.heroPlaceholderText}>Sin fotos</Text>
                        </View>
                    )}

                    {/* Floating buttons over image */}
                    <TouchableOpacity
                        style={[styles.floatingBtn, styles.backBtn, { top: insets.top + 10 }]}
                        onPress={() => router.back()}
                    >
                        <FontAwesome name="arrow-left" size={18} color="#333" />
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.floatingBtn, styles.likeBtn, { top: insets.top + 10 }]}
                        onPress={toggleLike}
                    >
                        <FontAwesome
                            name={isLiked ? 'heart' : 'heart-o'}
                            size={20}
                            color={isLiked ? PRIMARY : '#333'}
                        />
                    </TouchableOpacity>

                    {/* ─── Content ─── */}
                    <View style={[styles.content, { backgroundColor: colors.card }]}>

                        {/* Header row: badge + time */}
                        <View style={styles.headerRow}>
                            <View style={[styles.typeBadge, isApartment && styles.typeBadgeApt]}>
                                <Text style={[styles.typeBadgeText, isApartment && styles.typeBadgeTextApt]}>
                                    {isApartment ? 'Piso' : 'Producto'}
                                </Text>
                            </View>
                            <Text style={styles.timeAgo}>{getTimeAgo(item.created_at)}</Text>
                        </View>

                        {/* Title */}
                        <Text style={[styles.title, { color: colors.text }]}>{item.title}</Text>

                        {/* Price */}
                        {item.price != null && (
                            <View style={styles.priceRow}>
                                <Text style={styles.price}>{item.price.toFixed(2).replace('.', ',')}€</Text>
                                {isApartment && <Text style={styles.priceUnit}>/mes</Text>}
                            </View>
                        )}

                        {/* ─── Quick Info (apartments) ─── */}
                        {isApartment && (item.location || item.rooms != null) && (
                            <View style={styles.quickInfo}>
                                {item.location && (
                                    <View style={[styles.infoChip, { backgroundColor: colors.chipBg }]}>
                                        <FontAwesome name="map-marker" size={16} color={PRIMARY} />
                                        <Text style={[styles.infoChipText, { color: colors.text }]}>{item.location}</Text>
                                    </View>
                                )}
                                {item.rooms != null && (
                                    <View style={[styles.infoChip, { backgroundColor: colors.chipBg }]}>
                                        <FontAwesome name="bed" size={14} color={PRIMARY} />
                                        <Text style={[styles.infoChipText, { color: colors.text }]}>{item.rooms} habitaciones</Text>
                                    </View>
                                )}
                            </View>
                        )}

                        {/* ─── Divider ─── */}
                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        {/* ─── Description ─── */}
                        {item.description ? (
                            <View style={styles.section}>
                                <Text style={[styles.sectionTitle, { color: colors.text }]}>Descripción</Text>
                                <Text style={[styles.description, { color: colors.textSecondary }]}>{item.description}</Text>
                            </View>
                        ) : (
                            <View style={styles.section}>
                                <Text style={styles.noDescription}>Sin descripción</Text>
                            </View>
                        )}

                        {/* ─── Map Section (apartments) ─── */}
                        {isApartment && item.latitude && item.longitude && (
                            <View style={styles.section}>
                                <View style={styles.mapHeader}>
                                    <View>
                                        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 2 }]}>Ubicación</Text>
                                        <Text style={[styles.mapSubtitle, { color: colors.textSecondary }]}>Zona aproximada del inmueble</Text>
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.openMapBtn, { borderColor: colors.border }]}
                                        onPress={() => {
                                            const scheme = Platform.select({ ios: 'maps:0,0?q=', android: 'geo:0,0?q=' });
                                            const latLng = `${item.latitude},${item.longitude}`;
                                            const label = item.title;
                                            const url = Platform.select({
                                                ios: `${scheme}${label}@${latLng}`,
                                                android: `${scheme}${latLng}(${label})`
                                            });
                                            if (url) Linking.openURL(url);
                                        }}
                                    >
                                        <FontAwesome name="external-link" size={14} color={PRIMARY} />
                                        <Text style={styles.openMapBtnText}>Abrir</Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={[styles.mapContainer, { borderColor: colors.border }]}>
                                    <MapView
                                        style={styles.map}
                                        initialRegion={{
                                            latitude: item.latitude,
                                            longitude: item.longitude,
                                            latitudeDelta: 0.01,
                                            longitudeDelta: 0.01,
                                        }}
                                        scrollEnabled={false}
                                        zoomEnabled={false}
                                        pitchEnabled={false}
                                        rotateEnabled={false}
                                    >
                                        <Marker
                                            coordinate={{ latitude: item.latitude, longitude: item.longitude }}
                                            pinColor={PRIMARY}
                                        />
                                    </MapView>
                                </View>
                            </View>
                        )}

                        {/* ─── Divider ─── */}
                        <View style={[styles.divider, { backgroundColor: colors.border }]} />

                        {/* ─── Seller Card ─── */}
                        <View style={styles.section}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Vendedor</Text>
                            <TouchableOpacity style={[styles.sellerCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]} onPress={() => router.push({ pathname: '/user/[id]', params: { id: item.user_id } })}>
                                {item.profiles?.avatar_url ? (
                                    <Image source={{ uri: item.profiles.avatar_url }} style={styles.sellerAvatar} />
                                ) : (
                                    <View style={styles.sellerAvatarPlaceholder}>
                                        <Text style={styles.sellerAvatarLetter}>
                                            {(item.profiles?.display_name || item.profiles?.email || '?')[0].toUpperCase()}
                                        </Text>
                                    </View>
                                )}
                                <View style={styles.sellerInfo}>
                                    <Text style={[styles.sellerName, { color: colors.text }]}>
                                        {item.profiles?.display_name || 'Sin nombre'}
                                    </Text>
                                    {(item.profiles as any)?.show_study_field !== false && (item.profiles as any)?.study_field && (
                                        <Text style={styles.sellerStudy}>{(item.profiles as any).study_field}</Text>
                                    )}
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                                        {sellerStats.avg_rating > 0 ? (
                                            <>
                                                <FontAwesome name="star" size={12} color="#FFB800" />
                                                <Text style={styles.sellerRating}>{sellerStats.avg_rating.toFixed(1)} ({sellerStats.review_count})</Text>
                                            </>
                                        ) : (
                                            <Text style={styles.sellerRating}>Sin valoraciones</Text>
                                        )}
                                        <Text style={styles.sellerDot}> · </Text>
                                        <Text style={styles.sellerRating}>{sellerStats.listing_count} anuncios</Text>
                                    </View>
                                </View>
                                <FontAwesome name="chevron-right" size={14} color={colors.textMuted} />
                            </TouchableOpacity>
                        </View>

                        {/* ─── Date ─── */}
                        <Text style={styles.dateText}>
                            Publicado el {formatDate(item.created_at)}
                        </Text>

                        {/* Spacer for bottom bar */}
                        <View style={{ height: 100 }} />
                    </View>
                </ScrollView>

                {/* ─── Bottom Action Bar ─── */}
                <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 10, backgroundColor: colors.card, borderTopColor: colors.border }]}>
                    <View style={styles.bottomRow}>
                        <View style={styles.bottomPriceCol}>
                            {item.price != null ? (
                                <>
                                    <Text style={styles.bottomPriceLabel}>Precio</Text>
                                    <Text style={[styles.bottomPrice, { color: colors.text }]}>
                                        {item.price.toFixed(2).replace('.', ',')}€{isApartment ? '/mes' : ''}
                                    </Text>
                                </>
                            ) : (
                                <Text style={styles.bottomPriceLabel}>Consultar precio</Text>
                            )}
                        </View>

                        {isOwner ? (
                            <View style={styles.bottomActions}>
                                <TouchableOpacity style={styles.editBtn} onPress={openEditModal}>
                                    <FontAwesome name="pencil" size={14} color="#fff" />
                                    <Text style={styles.smallBtnText}>Editar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={deleting}>
                                    <FontAwesome name="trash" size={14} color="#fff" />
                                    <Text style={styles.smallBtnText}>{deleting ? '...' : 'Eliminar'}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.bottomActions}>
                                <TouchableOpacity style={styles.contactBtn} onPress={startChat}>
                                    <FontAwesome name="envelope" size={14} color="#fff" />
                                    <Text style={styles.smallBtnText}>Contactar</Text>
                                </TouchableOpacity>
                                {item.price != null && !isApartment && (
                                    <TouchableOpacity
                                        style={[styles.buyBtn, buying && styles.buyBtnDisabled]}
                                        onPress={handleBuy}
                                        disabled={buying}
                                    >
                                        <FontAwesome name="credit-card" size={14} color="#fff" />
                                        <Text style={styles.smallBtnText}>{buying ? '...' : 'Comprar'}</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}

                        <TouchableOpacity style={[styles.bottomLikeBtn, { borderColor: colors.border }]} onPress={toggleLike}>
                            <FontAwesome
                                name={isLiked ? 'heart' : 'heart-o'}
                                size={20}
                                color={isLiked ? PRIMARY : '#999'}
                            />
                        </TouchableOpacity>
                    </View>
                </View>

            </View>

            {/* ─── Edit Modal ─── */}
            <Modal visible={editModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Editar anuncio</Text>

                        <Text style={[styles.modalLabel, { color: colors.text }]}>Título</Text>
                        <TextInput
                            style={[styles.modalInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                            value={editTitle}
                            onChangeText={setEditTitle}
                            placeholder="Título"
                            placeholderTextColor={colors.placeholder}
                            maxLength={200}
                        />

                        <Text style={[styles.modalLabel, { color: colors.text }]}>Descripción</Text>
                        <TextInput
                            style={[styles.modalInput, styles.modalTextArea, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                            value={editDescription}
                            onChangeText={setEditDescription}
                            placeholder="Descripción"
                            placeholderTextColor={colors.placeholder}
                            multiline
                            numberOfLines={4}
                            textAlignVertical="top"
                            maxLength={2000}
                        />

                        <Text style={[styles.modalLabel, { color: colors.text }]}>Precio (€)</Text>
                        <TextInput
                            style={[styles.modalInput, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                            value={editPrice}
                            onChangeText={setEditPrice}
                            placeholder="Precio"
                            placeholderTextColor={colors.placeholder}
                            keyboardType="numeric"
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setEditModalVisible(false)}
                            >
                                <Text style={styles.modalCancelText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalSaveBtn, saving && { opacity: 0.6 }]}
                                onPress={handleSaveEdit}
                                disabled={saving}
                            >
                                <Text style={styles.contactBtnText}>{saving ? 'Guardando...' : 'Guardar'}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <ImageViewer
                visible={fullscreenVisible}
                images={images}
                initialIndex={activeImageIndex}
                onClose={() => setFullscreenVisible(false)}
            />
        </>);
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    centered: {
        justifyContent: 'center',
        alignItems: 'center',
    },

    // ── Carousel ──
    carouselImage: {
        width: SCREEN_WIDTH,
        height: SCREEN_WIDTH * 0.8,
        resizeMode: 'cover',
    },
    dotContainer: {
        position: 'absolute',
        bottom: 16,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: 'rgba(255,255,255,0.5)',
    },
    dotActive: {
        backgroundColor: '#fff',
        width: 20,
        borderRadius: 4,
    },
    photoCounter: {
        position: 'absolute',
        bottom: 16,
        right: 16,
        backgroundColor: 'rgba(0,0,0,0.5)',
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 5,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    photoCounterText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
    },
    heroPlaceholder: {
        width: SCREEN_WIDTH,
        height: SCREEN_WIDTH * 0.55,
        backgroundColor: '#f0f0f0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroPlaceholderEmoji: {
        fontSize: 56,
    },
    heroPlaceholderText: {
        fontSize: 14,
        color: '#aaa',
        marginTop: 8,
    },

    // ── Floating buttons ──
    floatingBtn: {
        position: 'absolute',
        backgroundColor: 'rgba(255,255,255,0.95)',
        borderRadius: 22,
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 6,
        elevation: 4,
    },
    backBtn: {
        left: 16,
    },
    likeBtn: {
        right: 16,
    },

    // ── Content ──
    content: {
        paddingHorizontal: 20,
        paddingTop: 20,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
    },
    typeBadge: {
        backgroundColor: '#FDF0F7',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 8,
    },
    typeBadgeApt: {
        backgroundColor: '#EEF6FF',
    },
    typeBadgeText: {
        fontSize: 13,
        fontWeight: '700',
        color: PRIMARY,
    },
    typeBadgeTextApt: {
        color: '#3B82F6',
    },
    timeAgo: {
        fontSize: 13,
        color: '#aaa',
    },
    title: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#111',
        marginBottom: 8,
        lineHeight: 30,
    },
    priceRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        marginBottom: 16,
    },
    price: {
        fontSize: 28,
        fontWeight: '800',
        color: PRIMARY,
    },
    priceUnit: {
        fontSize: 16,
        color: '#999',
        marginLeft: 2,
    },

    // ── Quick Info ──
    quickInfo: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        marginBottom: 8,
    },
    infoChip: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f7f7f7',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        gap: 8,
    },
    infoChipText: {
        fontSize: 14,
        color: '#333',
        fontWeight: '500',
    },

    divider: {
        height: 1,
        backgroundColor: '#f0f0f0',
        marginVertical: 18,
    },

    // ── Sections ──
    buyBtn: {
        backgroundColor: '#000',
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 12,
        flex: 1,
        justifyContent: 'center',
        marginRight: 8,
    },
    buyBtnDisabled: {
        opacity: 0.6,
    },
    section: {
        marginBottom: 4,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: '#222',
        marginBottom: 12,
    },
    description: {
        fontSize: 15,
        color: '#444',
        lineHeight: 24,
    },
    noDescription: {
        fontSize: 15,
        color: '#bbb',
        fontStyle: 'italic',
    },

    // ── Seller Card ──
    sellerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fafafa',
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#f0f0f0',
    },
    sellerAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
    },
    sellerAvatarPlaceholder: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sellerAvatarLetter: {
        color: '#fff',
        fontSize: 20,
        fontWeight: 'bold',
    },
    sellerInfo: {
        flex: 1,
        marginLeft: 14,
    },
    sellerName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#222',
    },
    sellerEmail: {
        fontSize: 13,
        color: '#888',
        marginTop: 2,
    },
    sellerStudy: {
        fontSize: 13,
        color: PRIMARY,
        fontWeight: '500',
        marginTop: 1,
    },
    sellerRating: {
        fontSize: 12,
        color: '#999',
    },
    sellerDot: {
        fontSize: 12,
        color: '#ddd',
    },
    dateText: {
        fontSize: 13,
        color: '#bbb',
        textAlign: 'center',
        marginTop: 16,
    },

    // ── Bottom Bar ──
    bottomBar: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        paddingHorizontal: 16,
        paddingTop: 10,
        backgroundColor: '#fff',
        borderTopWidth: 1,
        borderTopColor: '#eee',
    },
    bottomRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    bottomPriceCol: {
        flex: 1,
        minWidth: 80,
    },
    bottomPriceLabel: {
        fontSize: 11,
        color: '#999',
    },
    bottomPrice: {
        fontSize: 18,
        fontWeight: '800',
        color: '#222',
    },
    bottomActions: {
        flexDirection: 'row',
        gap: 6,
    },
    contactBtn: {
        backgroundColor: PRIMARY,
        height: 40,
        paddingHorizontal: 14,
        borderRadius: 10,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    contactBtnText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: 'bold',
    },
    smallBtnText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    bottomLikeBtn: {
        width: 40,
        height: 40,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#eee',
        justifyContent: 'center',
        alignItems: 'center',
    },
    editBtn: {
        backgroundColor: '#4A90D9',
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 5,
    },
    deleteBtn: {
        backgroundColor: '#E74C3C',
        height: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 5,
    },
    // ── Edit Modal ──
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        borderRadius: 16,
        padding: 24,
        maxHeight: '80%',
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    modalLabel: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 6,
    },
    modalInput: {
        height: 48,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 14,
        fontSize: 15,
        marginBottom: 14,
    },
    modalTextArea: {
        height: 100,
        paddingTop: 12,
    },
    modalButtons: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    modalCancelBtn: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#ddd',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCancelText: {
        fontSize: 15,
        fontWeight: '600',
        color: '#888',
    },
    modalSaveBtn: {
        flex: 1,
        height: 48,
        borderRadius: 12,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    // ── Map Section ──
    mapHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    mapSubtitle: {
        fontSize: 13,
    },
    mapContainer: {
        height: 180,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        marginTop: 4,
    },
    map: {
        width: '100%',
        height: '100%',
    },
    openMapBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
    },
    openMapBtnText: {
        fontSize: 12,
        fontWeight: 'bold',
        color: PRIMARY,
    },
});
