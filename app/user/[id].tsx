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
import {
    View, Text, StyleSheet, ScrollView, Image, TouchableOpacity,
    ActivityIndicator, FlatList, Alert, TextInput, Modal,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../../utils/supabase';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { Profile, Review, UserStats, Product, Apartment } from '../../types';
import { AchievementBadges } from '../../components/AchievementBadges';
import { checkAndGrantAchievements } from '../../utils/achievements';

export default function PublicProfileScreen() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { colors } = useAppTheme();
    const [profile, setProfile] = useState<Profile | null>(null);
    const [stats, setStats] = useState<UserStats>({ avg_rating: 0, review_count: 0, listing_count: 0 });
    const [reviews, setReviews] = useState<Review[]>([]);
    const [listings, setListings] = useState<(Product | Apartment)[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'listings' | 'reviews'>('listings');
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [showReviewModal, setShowReviewModal] = useState(false);
    const [reviewRating, setReviewRating] = useState(5);
    const [reviewComment, setReviewComment] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [hasReviewed, setHasReviewed] = useState(false);

    useEffect(() => {
        loadData();
    }, [id]);

    async function loadData() {
        setLoading(true);
        try {
            const { data: { session } } = await supabase.auth.getSession();
            setCurrentUserId(session?.user?.id || null);

            // Load profile
            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id, email, display_name, avatar_url, bio, study_field, last_seen, created_at, show_last_seen, show_study_field')
                .eq('id', id)
                .single();

            if (profileError) throw profileError;
            setProfile(profileData);

            // Load stats
            const { data: statsData } = await supabase.rpc('get_user_stats', { user_uuid: id });
            if (statsData && statsData.length > 0) {
                setStats(statsData[0]);
            }

            // Load reviews
            const { data: reviewsData } = await supabase
                .from('reviews')
                .select('*, reviewer:profiles!reviews_reviewer_id_fkey(id, display_name, avatar_url)')
                .eq('reviewed_id', id)
                .order('created_at', { ascending: false });

            setReviews(reviewsData || []);

            // Check if current user already reviewed
            if (session?.user?.id) {
                const existing = (reviewsData || []).find((r: any) => r.reviewer_id === session.user.id);
                setHasReviewed(!!existing);
            }

            // Load listings (products + apartments)
            const { data: products } = await supabase
                .from('products')
                .select('*')
                .eq('user_id', id)
                .order('created_at', { ascending: false });

            const { data: apartments } = await supabase
                .from('apartments')
                .select('*')
                .eq('user_id', id)
                .order('created_at', { ascending: false });

            const combined = [
                ...(products || []).map((p: any) => ({ ...p, _type: 'product' })),
                ...(apartments || []).map((a: any) => ({ ...a, _type: 'apartment' })),
            ].sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

            setListings(combined);
        } catch (e: any) {
            Alert.alert('Error', 'No se pudo cargar el perfil.');
        } finally {
            setLoading(false);
        }
    }

    async function submitReview() {
        if (!currentUserId) return;
        setSubmitting(true);
        try {
            const { error } = await supabase.from('reviews').insert({
                reviewer_id: currentUserId,
                reviewed_id: id,
                rating: reviewRating,
                comment: reviewComment.trim() || null,
            });
            if (error) throw error;
            setShowReviewModal(false);
            setReviewComment('');
            setReviewRating(5);
            loadData();
            // Check and grant achievements for the reviewer
            checkAndGrantAchievements(currentUserId);
        } catch (e: any) {
            Alert.alert('Error', e.message || 'No se pudo enviar la reseña.');
        } finally {
            setSubmitting(false);
        }
    }

    function getTimeAgo(date: string | null | undefined): string {
        if (!date) return 'Desconocido';
        const diff = Date.now() - new Date(date).getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'Ahora mismo';
        if (mins < 60) return `Hace ${mins}m`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `Hace ${hours}h`;
        const days = Math.floor(hours / 24);
        if (days < 30) return `Hace ${days}d`;
        return `Hace ${Math.floor(days / 30)} meses`;
    }

    function renderStars(rating: number, size: number = 14) {
        return (
            <View style={{ flexDirection: 'row', gap: 2 }}>
                {[1, 2, 3, 4, 5].map((star) => (
                    <FontAwesome
                        key={star}
                        name={star <= rating ? 'star' : star - 0.5 <= rating ? 'star-half-o' : 'star-o'}
                        size={size}
                        color="#FFB800"
                    />
                ))}
            </View>
        );
    }

    function renderListing({ item }: { item: any }) {
        const itemType = item._type === 'apartment' ? 'apartment' : 'product';
        return (
            <TouchableOpacity
                style={styles.listingCard}
                onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id, type: itemType } })}
            >
                {item.image_url ? (
                    <Image source={{ uri: item.image_url }} style={styles.listingImage} />
                ) : (
                    <View style={styles.listingImagePlaceholder}>
                        <FontAwesome name={itemType === 'product' ? 'shopping-bag' : 'home'} size={20} color="#ccc" />
                    </View>
                )}
                <View style={styles.listingInfo}>
                    <Text style={styles.listingTitle} numberOfLines={1}>{item.title}</Text>
                    {item.price != null && (
                        <Text style={styles.listingPrice}>{item.price.toFixed(2).replace('.', ',')}€</Text>
                    )}
                </View>
            </TouchableOpacity>
        );
    }

    function renderReview({ item }: { item: Review }) {
        return (
            <View style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                    {item.reviewer?.avatar_url ? (
                        <Image source={{ uri: item.reviewer.avatar_url }} style={styles.reviewAvatar} />
                    ) : (
                        <View style={styles.reviewAvatarPlaceholder}>
                            <Text style={styles.reviewAvatarLetter}>
                                {(item.reviewer?.display_name || '?')[0].toUpperCase()}
                            </Text>
                        </View>
                    )}
                    <View style={{ flex: 1 }}>
                        <Text style={styles.reviewerName}>{item.reviewer?.display_name || 'Anónimo'}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            {renderStars(item.rating, 12)}
                            <Text style={styles.reviewDate}>{getTimeAgo(item.created_at)}</Text>
                        </View>
                    </View>
                </View>
                {item.comment && (
                    <Text style={styles.reviewComment}>{item.comment}</Text>
                )}
            </View>
        );
    }

    if (loading) {
        return (
            <View style={[styles.container, styles.centered]}>
                <ActivityIndicator size="large" color={PRIMARY} />
            </View>
        );
    }

    if (!profile) {
        return (
            <View style={[styles.container, styles.centered]}>
                <Text>Perfil no encontrado</Text>
            </View>
        );
    }

    const isSelf = currentUserId === id;

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            {/* Header */}
            <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: colors.headerBg }]}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <FontAwesome name="arrow-left" size={18} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Perfil</Text>
                <View style={{ width: 36 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                {/* Profile Hero */}
                <View style={[styles.profileHero, { backgroundColor: colors.card }]}>
                    {profile.avatar_url ? (
                        <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
                    ) : (
                        <View style={styles.avatarPlaceholder}>
                            <Text style={styles.avatarLetter}>
                                {(profile.display_name || profile.email || '?')[0].toUpperCase()}
                            </Text>
                        </View>
                    )}
                    <Text style={styles.displayName}>{profile.display_name || 'Sin nombre'}</Text>
                    {(profile as any).show_study_field !== false && profile.study_field && (
                        <Text style={styles.studyField}>{profile.study_field}</Text>
                    )}
                    <View style={styles.emailContainer}>
                        <FontAwesome name="envelope-o" size={12} color="#888" />
                        <Text style={styles.emailText}>{profile.email}</Text>
                    </View>
                    {profile.bio && (
                        <Text style={styles.bio}>{profile.bio}</Text>
                    )}
                </View>

                {/* Stats Row */}
                <View style={styles.statsRow}>
                    <View style={styles.statItem}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                            {renderStars(stats.avg_rating, 14)}
                        </View>
                        <Text style={styles.statLabel}>{stats.avg_rating > 0 ? stats.avg_rating.toFixed(1) : '-'} ({stats.review_count})</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats.listing_count}</Text>
                        <Text style={styles.statLabel}>Anuncios</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>
                            {(profile as any).show_last_seen !== false ? getTimeAgo(profile.last_seen) : 'Oculto'}
                        </Text>
                        <Text style={styles.statLabel}>Activo</Text>
                    </View>
                </View>

                {/* Member since */}
                <Text style={styles.memberSince}>
                    Miembro desde {profile.created_at ? new Date(profile.created_at).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) : ''}
                </Text>

                {/* Achievements */}
                <AchievementBadges userId={id} />

                {/* Review button */}
                {!isSelf && currentUserId && !hasReviewed && (
                    <TouchableOpacity style={styles.reviewButton} onPress={() => setShowReviewModal(true)}>
                        <FontAwesome name="pencil" size={14} color="#fff" />
                        <Text style={styles.reviewButtonText}>Escribir reseña</Text>
                    </TouchableOpacity>
                )}

                {/* Tabs */}
                <View style={styles.tabs}>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'listings' && styles.tabActive]}
                        onPress={() => setActiveTab('listings')}
                    >
                        <Text style={[styles.tabText, activeTab === 'listings' && styles.tabTextActive]}>
                            Anuncios ({listings.length})
                        </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.tab, activeTab === 'reviews' && styles.tabActive]}
                        onPress={() => setActiveTab('reviews')}
                    >
                        <Text style={[styles.tabText, activeTab === 'reviews' && styles.tabTextActive]}>
                            Reseñas ({reviews.length})
                        </Text>
                    </TouchableOpacity>
                </View>

                {/* Tab Content */}
                {activeTab === 'listings' ? (
                    listings.length > 0 ? (
                        listings.map((item: any) => (
                            <View key={item.id}>{renderListing({ item })}</View>
                        ))
                    ) : (
                        <View style={styles.emptyTab}>
                            <Text style={styles.emptyTabText}>Sin anuncios publicados</Text>
                        </View>
                    )
                ) : (
                    reviews.length > 0 ? (
                        reviews.map((item) => (
                            <View key={item.id}>{renderReview({ item })}</View>
                        ))
                    ) : (
                        <View style={styles.emptyTab}>
                            <Text style={styles.emptyTabText}>Sin reseñas todavía</Text>
                        </View>
                    )
                )}

                <View style={{ height: 40 }} />
            </ScrollView>

            {/* Review Modal */}
            <Modal visible={showReviewModal} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Valorar a {profile.display_name || 'este usuario'}</Text>

                        <View style={styles.starsSelector}>
                            {[1, 2, 3, 4, 5].map((star) => (
                                <View key={star} style={{ flexDirection: 'row' }}>
                                    <TouchableOpacity onPress={() => setReviewRating(star - 0.5)}>
                                        <FontAwesome
                                            name={reviewRating >= star ? 'star' : reviewRating >= star - 0.5 ? 'star-half-o' : 'star-o'}
                                            size={36}
                                            color="#FFB800"
                                        />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={{ position: 'absolute', right: 0, width: '50%', height: '100%' }}
                                        onPress={() => setReviewRating(star)}
                                    />
                                </View>
                            ))}
                            <Text style={{ fontSize: 16, fontWeight: '600', color: '#666', marginLeft: 8 }}>{reviewRating}</Text>
                        </View>

                        <TextInput
                            style={styles.reviewInput}
                            placeholder="Escribe un comentario (opcional)"
                            placeholderTextColor="#999"
                            value={reviewComment}
                            onChangeText={setReviewComment}
                            multiline
                            numberOfLines={3}
                            textAlignVertical="top"
                        />

                        <View style={styles.modalButtons}>
                            <TouchableOpacity
                                style={styles.modalCancelBtn}
                                onPress={() => setShowReviewModal(false)}
                            >
                                <Text style={styles.modalCancelText}>Cancelar</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.modalSubmitBtn, submitting && { opacity: 0.6 }]}
                                onPress={submitReview}
                                disabled={submitting}
                            >
                                <Text style={styles.modalSubmitText}>
                                    {submitting ? 'Enviando...' : 'Enviar'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    centered: { justifyContent: 'center', alignItems: 'center' },

    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingBottom: 14, backgroundColor: PRIMARY,
    },
    backBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff' },

    content: { paddingBottom: 30 },

    profileHero: { alignItems: 'center', paddingVertical: 24, backgroundColor: '#fff' },
    avatar: { width: 90, height: 90, borderRadius: 45, marginBottom: 12 },
    avatarPlaceholder: { width: 90, height: 90, borderRadius: 45, backgroundColor: PRIMARY, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
    avatarLetter: { color: '#fff', fontSize: 32, fontWeight: 'bold' },
    displayName: { fontSize: 22, fontWeight: 'bold', color: '#222', marginBottom: 4 },
    studyField: { fontSize: 14, color: PRIMARY, fontWeight: '600', marginBottom: 4 },
    emailContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
    emailText: { fontSize: 13, color: '#666' },
    bio: { fontSize: 14, color: '#666', textAlign: 'center', paddingHorizontal: 30, marginTop: 6 },

    statsRow: {
        flexDirection: 'row', backgroundColor: '#fff', paddingVertical: 16,
        paddingHorizontal: 20, borderTopWidth: 1, borderTopColor: '#f0f0f0',
        alignItems: 'center', justifyContent: 'space-around',
    },
    statItem: { alignItems: 'center', gap: 4 },
    statValue: { fontSize: 16, fontWeight: 'bold', color: '#222' },
    statLabel: { fontSize: 12, color: '#999' },
    statDivider: { width: 1, height: 30, backgroundColor: '#eee' },

    memberSince: { textAlign: 'center', fontSize: 12, color: '#bbb', paddingVertical: 10, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#f0f0f0' },

    reviewButton: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        backgroundColor: PRIMARY, marginHorizontal: 16, marginTop: 12,
        paddingVertical: 12, borderRadius: 10,
    },
    reviewButtonText: { color: '#fff', fontSize: 15, fontWeight: '600' },

    tabs: { flexDirection: 'row', marginTop: 16, marginHorizontal: 16, gap: 8 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center', backgroundColor: '#e8e8e8' },
    tabActive: { backgroundColor: PRIMARY },
    tabText: { fontSize: 14, fontWeight: '600', color: '#888' },
    tabTextActive: { color: '#fff' },

    emptyTab: { alignItems: 'center', paddingVertical: 30 },
    emptyTabText: { fontSize: 14, color: '#aaa' },

    // Listings
    listingCard: {
        flexDirection: 'row', backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10,
        borderRadius: 10, overflow: 'hidden',
        shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 3, elevation: 1,
    },
    listingImage: { width: 80, height: 80 },
    listingImagePlaceholder: { width: 80, height: 80, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center' },
    listingInfo: { flex: 1, padding: 12, justifyContent: 'center' },
    listingTitle: { fontSize: 15, fontWeight: '600', color: '#222', marginBottom: 4 },
    listingPrice: { fontSize: 14, fontWeight: 'bold', color: PRIMARY },

    // Reviews
    reviewCard: { backgroundColor: '#fff', marginHorizontal: 16, marginTop: 10, padding: 14, borderRadius: 10 },
    reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
    reviewAvatar: { width: 36, height: 36, borderRadius: 18 },
    reviewAvatarPlaceholder: { width: 36, height: 36, borderRadius: 18, backgroundColor: PRIMARY, justifyContent: 'center', alignItems: 'center' },
    reviewAvatarLetter: { color: '#fff', fontSize: 14, fontWeight: 'bold' },
    reviewerName: { fontSize: 14, fontWeight: '600', color: '#222' },
    reviewDate: { fontSize: 11, color: '#bbb' },
    reviewComment: { fontSize: 14, color: '#555', lineHeight: 20 },

    // Modal
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
    modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#222', textAlign: 'center', marginBottom: 16 },
    starsSelector: { flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 16 },
    reviewInput: { borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 12, fontSize: 15, height: 80, marginBottom: 16 },
    modalButtons: { flexDirection: 'row', gap: 12 },
    modalCancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: '#f0f0f0', alignItems: 'center' },
    modalCancelText: { fontSize: 15, fontWeight: '600', color: '#888' },
    modalSubmitBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: PRIMARY, alignItems: 'center' },
    modalSubmitText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
