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
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, Image, ScrollView, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../utils/supabase';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { UDC_DEGREES, UserStats, Review, Product, Apartment } from '../../types';
import { AchievementBadges } from '../../components/AchievementBadges';
import { checkAndGrantAchievements } from '../../utils/achievements';

export default function ProfileScreen() {
    const router = useRouter();
    const { colors } = useAppTheme();
    const [email, setEmail] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [bio, setBio] = useState('');
    const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [userId, setUserId] = useState<string | null>(null);
    const [studyField, setStudyField] = useState('');
    const [showStudyPicker, setShowStudyPicker] = useState(false);
    const [searchDegree, setSearchDegree] = useState('');
    const [stats, setStats] = useState<UserStats>({ avg_rating: 0, review_count: 0, listing_count: 0 });
    const [reviews, setReviews] = useState<Review[]>([]);
    const [listings, setListings] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'listings' | 'reviews'>('listings');

    useEffect(() => {
        loadProfile();
    }, []);

    async function loadProfile() {
        setLoading(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.user) {
                setLoading(false);
                return;
            }

            setUserId(session.user.id);
            setEmail(session.user.email ?? '');

            const { data } = await supabase
                .from('profiles')
                .select('display_name, bio, avatar_url, study_field')
                .eq('id', session.user.id)
                .single();

            if (data) {
                setDisplayName(data.display_name ?? '');
                setBio(data.bio ?? '');
                setAvatarUrl(data.avatar_url ?? null);
                setStudyField(data.study_field ?? '');
            }

            // Load stats, reviews, listings
            const uid = session.user.id;
            const { data: statsData } = await supabase.rpc('get_user_stats', { user_uuid: uid });
            if (statsData && statsData.length > 0) setStats(statsData[0]);

            const { data: reviewsData } = await supabase
                .from('reviews')
                .select('*, reviewer:profiles!reviews_reviewer_id_fkey(id, display_name, avatar_url)')
                .eq('reviewed_id', uid)
                .order('created_at', { ascending: false });
            setReviews(reviewsData || []);

            const { data: productsData } = await supabase.from('products').select('*').eq('user_id', uid).order('created_at', { ascending: false });
            const { data: apartmentsData } = await supabase.from('apartments').select('*').eq('user_id', uid).order('created_at', { ascending: false });
            const combined = [
                ...(productsData || []).map((p: any) => ({ ...p, _type: 'product' })),
                ...(apartmentsData || []).map((a: any) => ({ ...a, _type: 'apartment' })),
            ].sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setListings(combined);

            // Check and grant achievements
            checkAndGrantAchievements(session.user.id);
        } catch (e) {
            Alert.alert('Error', 'No se pudo cargar el perfil.');
        } finally {
            setLoading(false);
        }
    }

    async function saveProfile() {
        if (!userId) return;

        if (displayName.length > 100) {
            Alert.alert('Error', 'El nombre no puede superar 100 caracteres.');
            return;
        }
        if (bio.length > 500) {
            Alert.alert('Error', 'La biografía no puede superar 500 caracteres.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase
                .from('profiles')
                .update({
                    display_name: displayName.trim() || null,
                    bio: bio.trim() || null,
                    study_field: studyField || null,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', userId);

            if (error) {
                Alert.alert('Error', error.message);
            } else {
                Alert.alert('¡Guardado!', 'Tu perfil se ha actualizado correctamente.');
            }
        } catch (e) {
            Alert.alert('Error', 'Error de conexión. Inténtalo de nuevo.');
        } finally {
            setSaving(false);
        }
    }

    async function pickImage() {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [1, 1],
                quality: 0.7,
            });

            if (result.canceled || !result.assets[0]) return;
            if (!userId) return;

            const image = result.assets[0];
            const ext = image.uri.split('.').pop() ?? 'jpg';
            const filePath = `${userId}/avatar.${ext}`;

            const response = await fetch(image.uri);
            const blob = await response.blob();
            const arrayBuffer = await new Response(blob).arrayBuffer();

            const { error: uploadError } = await supabase.storage
                .from('avatars')
                .upload(filePath, arrayBuffer, {
                    contentType: image.mimeType ?? 'image/jpeg',
                    upsert: true,
                });

            if (uploadError) {
                Alert.alert('Error subiendo imagen', uploadError.message);
                return;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('avatars')
                .getPublicUrl(filePath);

            const urlWithCacheBust = `${publicUrl}?t=${Date.now()}`;

            const { error: updateError } = await supabase
                .from('profiles')
                .update({ avatar_url: publicUrl, updated_at: new Date().toISOString() })
                .eq('id', userId);

            if (updateError) {
                Alert.alert('Error', updateError.message);
            } else {
                setAvatarUrl(urlWithCacheBust);
            }
        } catch (e) {
            Alert.alert('Error', 'No se pudo actualizar la foto de perfil.');
        }
    }

    async function handleSignOut() {
        try {
            const { error } = await supabase.auth.signOut();
            if (error) Alert.alert('Error', error.message);
        } catch (e) {
            Alert.alert('Error', 'Error al cerrar sesión.');
        }
    }

    if (loading) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        );
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader
                title="Perfil"
                rightIcon={
                    <TouchableOpacity onPress={() => router.push('/settings')}>
                        <FontAwesome name="cog" size={22} color="#fff" />
                    </TouchableOpacity>
                }
            />
            <ScrollView contentContainerStyle={styles.content}>
                {/* Avatar */}
                <TouchableOpacity onPress={pickImage} style={styles.avatarContainer}>
                    {avatarUrl ? (
                        <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                    ) : (
                        <View style={styles.avatarPlaceholder}>
                            <Text style={styles.avatarText}>{email ? email[0].toUpperCase() : '?'}</Text>
                        </View>
                    )}
                    <View style={styles.editBadge}>
                        <Text style={styles.editBadgeText}>+</Text>
                    </View>
                </TouchableOpacity>

                <Text style={[styles.email, { color: colors.textMuted }]}>{email}</Text>

                {/* Display Name */}
                <Text style={[styles.label, { color: colors.text }]}>Nombre</Text>
                <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Tu nombre"
                    placeholderTextColor={colors.placeholder}
                    value={displayName}
                    onChangeText={setDisplayName}
                    maxLength={100}
                />

                {/* Bio */}
                <Text style={[styles.label, { color: colors.text }]}>Biografía</Text>
                <TextInput
                    style={[styles.input, styles.textArea, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Cuéntanos sobre ti..."
                    placeholderTextColor={colors.placeholder}
                    value={bio}
                    onChangeText={setBio}
                    multiline
                    numberOfLines={4}
                    textAlignVertical="top"
                    maxLength={500}
                />
                <Text style={styles.charCount}>{bio.length}/500</Text>

                {/* Study Field */}
                <View style={styles.rowItem}>
                    <Text style={[styles.labelInline, { color: colors.text }]}>Carrera</Text>
                    <TouchableOpacity
                        style={[styles.inputCompact, { backgroundColor: colors.inputBg, borderColor: showStudyPicker ? PRIMARY : colors.inputBorder }]}
                        onPress={() => setShowStudyPicker(!showStudyPicker)}
                        activeOpacity={0.7}
                    >
                        <Text style={studyField ? styles.pickerText : styles.pickerPlaceholder} numberOfLines={1}>
                            {studyField || 'Selecciona...'}
                        </Text>
                        <FontAwesome
                            name={showStudyPicker ? 'chevron-up' : 'chevron-down'}
                            size={12}
                            color={showStudyPicker ? PRIMARY : "#999"}
                        />
                    </TouchableOpacity>
                </View>

                {showStudyPicker && (
                    <View style={[styles.pickerDropdown, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <View style={styles.searchContainer}>
                            <FontAwesome name="search" size={12} color="#999" style={styles.searchIcon} />
                            <TextInput
                                style={[styles.searchInput, { color: colors.text }]}
                                placeholder="Buscar carrera..."
                                placeholderTextColor="#999"
                                value={searchDegree}
                                onChangeText={setSearchDegree}
                            />
                            {searchDegree.length > 0 && (
                                <TouchableOpacity onPress={() => setSearchDegree('')}>
                                    <FontAwesome name="times-circle" size={14} color="#999" />
                                </TouchableOpacity>
                            )}
                        </View>
                        <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled showsVerticalScrollIndicator={true}>
                            {UDC_DEGREES.filter(d => d.toLowerCase().includes(searchDegree.toLowerCase())).length > 0 ? (
                                UDC_DEGREES
                                    .filter(d => d.toLowerCase().includes(searchDegree.toLowerCase()))
                                    .map((degree) => (
                                        <TouchableOpacity
                                            key={degree}
                                            style={[
                                                styles.pickerOption,
                                                studyField === degree && [styles.pickerOptionActive, { backgroundColor: colors.inputBg }]
                                            ]}
                                            onPress={() => {
                                                setStudyField(degree);
                                                setShowStudyPicker(false);
                                                setSearchDegree('');
                                            }}
                                        >
                                            <Text style={[
                                                styles.pickerOptionText,
                                                { color: colors.text },
                                                studyField === degree && styles.pickerOptionTextActive
                                            ]}>
                                                {degree}
                                            </Text>
                                            {studyField === degree && <FontAwesome name="check" size={12} color={PRIMARY} />}
                                        </TouchableOpacity>
                                    ))
                            ) : (
                                <View style={styles.noResults}>
                                    <Text style={styles.noResultsText}>No se encontraron carreras</Text>
                                </View>
                            )}
                        </ScrollView>
                    </View>
                )}

                <TouchableOpacity
                    style={[styles.saveButton, saving && styles.buttonDisabled]}
                    onPress={saveProfile}
                    disabled={saving}
                >
                    <Text style={styles.saveButtonText}>{saving ? 'Guardando...' : 'Guardar perfil'}</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
                    <Text style={styles.signOutText}>Cerrar sesión</Text>
                </TouchableOpacity>

                {/* ── Stats Row ── */}
                <View style={styles.statsRow}>
                    <View style={styles.statItem}>
                        <View style={{ flexDirection: 'row', gap: 2 }}>
                            {[1, 2, 3, 4, 5].map((s) => (
                                <FontAwesome
                                    key={s}
                                    name={s <= stats.avg_rating ? 'star' : s - 0.5 <= stats.avg_rating ? 'star-half-o' : 'star-o'}
                                    size={14}
                                    color="#FFB800"
                                />
                            ))}
                        </View>
                        <Text style={styles.statLabel}>{stats.avg_rating > 0 ? Number(stats.avg_rating).toFixed(1) : '-'} ({stats.review_count})</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats.listing_count}</Text>
                        <Text style={styles.statLabel}>Anuncios</Text>
                    </View>
                </View>

                {/* ── Achievements ── */}
                {userId && <AchievementBadges userId={userId} />}

                {/* ── Tabs ── */}
                <View style={styles.tabs}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'listings' && styles.tabActive]}
                        onPress={() => setActiveTab('listings')}
                    >
                        <Text style={[styles.tabText, activeTab === 'listings' && styles.tabTextActive]}>Anuncios ({listings.length})</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'reviews' && styles.tabActive]}
                        onPress={() => setActiveTab('reviews')}
                    >
                        <Text style={[styles.tabText, activeTab === 'reviews' && styles.tabTextActive]}>Reseñas ({reviews.length})</Text>
                    </TouchableOpacity>
                </View>

                {/* ── Tab Content ── */}
                {activeTab === 'listings' ? (
                    listings.length > 0 ? (
                        listings.map((item: any) => (
                            <TouchableOpacity
                                key={item.id}
                                style={styles.listingCard}
                                onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id, type: item._type } })}
                            >
                                {item.image_url ? (
                                    <Image source={{ uri: item.image_url }} style={styles.listingImage} />
                                ) : (
                                    <View style={styles.listingPlaceholder}>
                                        <FontAwesome name={item._type === 'product' ? 'shopping-bag' : 'home'} size={18} color="#ccc" />
                                    </View>
                                )}
                                <View style={styles.listingInfo}>
                                    <Text style={styles.listingTitle} numberOfLines={1}>{item.title}</Text>
                                    {item.price != null && <Text style={styles.listingPrice}>{item.price.toFixed(2).replace('.', ',')}€</Text>}
                                </View>
                            </TouchableOpacity>
                        ))
                    ) : (
                        <Text style={styles.emptyTab}>Sin anuncios publicados</Text>
                    )
                ) : (
                    reviews.length > 0 ? (
                        reviews.map((item: any) => (
                            <View key={item.id} style={styles.reviewCard}>
                                <View style={styles.reviewHeader}>
                                    {item.reviewer?.avatar_url ? (
                                        <Image source={{ uri: item.reviewer.avatar_url }} style={styles.reviewAvatar} />
                                    ) : (
                                        <View style={styles.reviewAvatarPlaceholder}>
                                            <Text style={styles.reviewAvatarLetter}>{(item.reviewer?.display_name || '?')[0].toUpperCase()}</Text>
                                        </View>
                                    )}
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.reviewerName}>{item.reviewer?.display_name || 'Anónimo'}</Text>
                                        <View style={{ flexDirection: 'row', gap: 2 }}>
                                            {[1, 2, 3, 4, 5].map((s) => (
                                                <FontAwesome
                                                    key={s}
                                                    name={s <= item.rating ? 'star' : s - 0.5 <= item.rating ? 'star-half-o' : 'star-o'}
                                                    size={12}
                                                    color="#FFB800"
                                                />
                                            ))}
                                        </View>
                                    </View>
                                </View>
                                {item.comment && <Text style={styles.reviewComment}>{item.comment}</Text>}
                            </View>
                        ))
                    ) : (
                        <Text style={styles.emptyTab}>Sin reseñas todavía</Text>
                    )
                )}

                <View style={{ height: 30 }} />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    content: {
        alignItems: 'center',
        padding: 20,
        paddingBottom: 40,
    },
    avatarContainer: {
        marginTop: 20,
        marginBottom: 10,
        position: 'relative',
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
    },
    avatarPlaceholder: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: PRIMARY,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        color: '#fff',
        fontSize: 36,
        fontWeight: 'bold',
    },
    editBadge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: '#fff',
        borderRadius: 14,
        width: 28,
        height: 28,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOpacity: 0.15,
        shadowRadius: 3,
        elevation: 3,
    },
    editBadgeText: {
        fontSize: 14,
    },
    email: {
        fontSize: 14,
        color: '#888',
        marginBottom: 20,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
        alignSelf: 'flex-start',
    },
    input: {
        width: '100%',
        height: 50,
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 10,
        paddingHorizontal: 15,
        marginBottom: 15,
        fontSize: 16,
        backgroundColor: '#fff',
    },
    inputCompact: {
        flex: 1,
        height: 44,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#fff',
    },
    rowItem: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        gap: 12,
        marginBottom: 15,
    },
    labelInline: {
        fontSize: 16,
        fontWeight: '600',
        minWidth: 70,
    },
    textArea: {
        height: 100,
        paddingTop: 12,
        marginBottom: 4,
    },
    charCount: {
        alignSelf: 'flex-end',
        fontSize: 12,
        color: '#aaa',
        marginBottom: 15,
    },
    saveButton: {
        width: '100%',
        backgroundColor: PRIMARY,
        height: 50,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 5,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    saveButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    signOutButton: {
        width: '100%',
        borderWidth: 1,
        borderColor: PRIMARY,
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 15,
    },
    signOutText: {
        color: PRIMARY,
        fontSize: 16,
        fontWeight: 'bold',
    },
    pickerText: {
        fontSize: 16,
        color: '#222',
    },
    pickerPlaceholder: {
        fontSize: 14,
        color: '#999',
    },
    pickerDropdown: {
        width: '100%',
        borderRadius: 12,
        borderWidth: 1,
        marginTop: -5,
        marginBottom: 15,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        height: 44,
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 14,
        height: '100%',
    },
    noResults: {
        padding: 20,
        alignItems: 'center',
    },
    noResultsText: {
        fontSize: 14,
        color: '#999',
    },
    pickerOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f8f8f8',
    },
    pickerOptionActive: {
        backgroundColor: '#fff',
    },
    pickerOptionText: {
        fontSize: 15,
    },
    pickerOptionTextActive: {
        color: PRIMARY,
        fontWeight: 'bold',
    },

    // Stats
    statsRow: {
        flexDirection: 'row', width: '100%', backgroundColor: '#fff', paddingVertical: 16,
        paddingHorizontal: 20, borderRadius: 12, marginTop: 16,
        alignItems: 'center', justifyContent: 'space-around',
        shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
    },
    statItem: { alignItems: 'center', gap: 4 },
    statValue: { fontSize: 16, fontWeight: 'bold', color: '#222' },
    statLabel: { fontSize: 12, color: '#999' },
    statDivider: { width: 1, height: 30, backgroundColor: '#eee' },

    // Tabs
    tabs: { flexDirection: 'row', width: '100%', marginTop: 16, gap: 8 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', backgroundColor: '#e8e8e8' },
    tabActive: { backgroundColor: PRIMARY },
    tabText: { fontSize: 14, fontWeight: '600', color: '#888' },
    tabTextActive: { color: '#fff' },

    emptyTab: { textAlign: 'center', fontSize: 14, color: '#aaa', paddingVertical: 30 },

    // Listings
    listingCard: {
        flexDirection: 'row', width: '100%', backgroundColor: '#fff', marginTop: 10,
        borderRadius: 10, overflow: 'hidden',
        shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 3, elevation: 1,
    },
    listingImage: { width: 80, height: 80 },
    listingPlaceholder: { width: 80, height: 80, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
    listingInfo: { flex: 1, padding: 12, justifyContent: 'center' },
    listingTitle: { fontSize: 15, fontWeight: '600', color: '#222', marginBottom: 4 },
    listingPrice: { fontSize: 14, fontWeight: 'bold', color: PRIMARY },

    // Reviews
    reviewCard: { width: '100%', backgroundColor: '#fff', marginTop: 10, padding: 14, borderRadius: 10 },
    reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
    reviewAvatar: { width: 36, height: 36, borderRadius: 18 },
    reviewAvatarPlaceholder: { width: 36, height: 36, borderRadius: 18, backgroundColor: PRIMARY, justifyContent: 'center', alignItems: 'center' },
    reviewAvatarLetter: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
    reviewerName: { fontSize: 14, fontWeight: '600', color: '#222' },
    reviewComment: { fontSize: 14, color: '#555', lineHeight: 20 },
});
