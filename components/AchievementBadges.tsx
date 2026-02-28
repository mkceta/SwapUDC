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
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView, Modal, FlatList } from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { ACHIEVEMENTS, Achievement, TIER_COLORS } from '../constants/achievements';
import { getUserAchievements, UserAchievement } from '../utils/achievements';
import { PRIMARY } from '../constants/colors';

interface Props {
    userId: string;
}

export function AchievementBadges({ userId }: Props) {
    const [earned, setEarned] = useState<UserAchievement[]>([]);
    const [loading, setLoading] = useState(true);
    const [showAllModal, setShowAllModal] = useState(false);

    useEffect(() => {
        loadAchievements();
    }, [userId]);

    async function loadAchievements() {
        setLoading(true);
        const data = await getUserAchievements(userId);
        setEarned(data);
        setLoading(false);
    }

    if (loading) return null;

    const earnedIds = new Set(earned.map(e => e.achievement_id));
    const earnedCount = ACHIEVEMENTS.filter(a => earnedIds.has(a.id)).length;
    const totalCount = ACHIEVEMENTS.length;

    // Show earned first
    const sortedBadges = [...ACHIEVEMENTS].sort((a, b) => {
        const aEarned = earnedIds.has(a.id) ? 0 : 1;
        const bEarned = earnedIds.has(b.id) ? 0 : 1;
        return aEarned - bEarned;
    });

    function showBadgeInfo(badge: Achievement, isUnlocked: boolean) {
        const ua = earned.find(e => e.achievement_id === badge.id);
        const date = ua ? new Date(ua.unlocked_at).toLocaleDateString('es-ES') : '';

        Alert.alert(
            badge.name,
            isUnlocked
                ? `${badge.description}\n\nDesbloqueado el ${date}`
                : `${badge.description}\n\nSigue así para desbloquear este logro.`,
        );
    }

    const renderBadgeItem = ({ item: badge }: { item: Achievement }) => {
        const isUnlocked = earnedIds.has(badge.id);
        const accentColor = isUnlocked
            ? (badge.tier ? (TIER_COLORS[badge.tier] || badge.color) : badge.color)
            : '#E0E0E0';
        const iconBg = isUnlocked ? badge.bgColor : '#F5F5F5';

        return (
            <TouchableOpacity
                key={badge.id}
                style={[
                    styles.badge,
                    { borderColor: accentColor },
                    !isUnlocked && styles.badgeLocked,
                ]}
                onPress={() => showBadgeInfo(badge, isUnlocked)}
                activeOpacity={0.7}
            >
                <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
                    <FontAwesome
                        name={isUnlocked ? (badge.icon as any) : 'lock'}
                        size={isUnlocked ? 16 : 12}
                        color={isUnlocked ? badge.color : '#C0C0C0'}
                    />
                </View>
                <Text
                    style={[
                        styles.badgeName,
                        { color: isUnlocked ? '#444' : '#AAA' },
                    ]}
                    numberOfLines={1}
                >
                    {badge.name.split(' ')[0]}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.headerRow}>
                <View style={styles.headerLeft}>
                    <FontAwesome name="trophy" size={14} color={PRIMARY} />
                    <Text style={styles.sectionTitle}>Logros</Text>
                    <View style={styles.progressPill}>
                        <Text style={styles.progressText}>{earnedCount}/{totalCount}</Text>
                    </View>
                </View>
                <TouchableOpacity onPress={() => setShowAllModal(true)} style={styles.verMasBtn}>
                    <Text style={styles.verMasText}>Ver todos</Text>
                </TouchableOpacity>
            </View>

            {/* Horizontal Scroll Area */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {sortedBadges.map((badge) => renderBadgeItem({ item: badge }))}
            </ScrollView>

            {/* Modal for all achievements */}
            <Modal visible={showAllModal} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Todos los logros</Text>
                            <TouchableOpacity onPress={() => setShowAllModal(false)} style={styles.closeBtn}>
                                <FontAwesome name="times" size={20} color="#666" />
                            </TouchableOpacity>
                        </View>

                        <FlatList
                            data={sortedBadges}
                            renderItem={renderBadgeItem}
                            numColumns={4}
                            keyExtractor={item => item.id}
                            contentContainerStyle={styles.modalGrid}
                            columnWrapperStyle={styles.modalRow}
                        />
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginTop: 12,
        marginBottom: 4,
        paddingHorizontal: 16,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: '#222',
    },
    progressPill: {
        backgroundColor: PRIMARY + '15',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    progressText: {
        color: PRIMARY,
        fontSize: 10,
        fontWeight: '800',
    },
    verMasBtn: {
        paddingVertical: 4,
    },
    verMasText: {
        color: PRIMARY,
        fontSize: 12,
        fontWeight: '600',
    },
    scrollContent: {
        paddingBottom: 8,
        gap: 10,
    },
    badge: {
        alignItems: 'center',
        justifyContent: 'center',
        width: 68,
        height: 72,
        borderRadius: 16,
        backgroundColor: '#fff',
        borderWidth: 1.5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
    },
    badgeLocked: {
        backgroundColor: '#FAFAFA',
        opacity: 0.8,
    },
    iconCircle: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    badgeName: {
        fontSize: 9,
        fontWeight: '700',
        textAlign: 'center',
        width: '100%',
        paddingHorizontal: 2,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        height: '80%',
        paddingTop: 20,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#222',
    },
    closeBtn: {
        padding: 5,
    },
    modalGrid: {
        paddingHorizontal: 12,
        paddingBottom: 40,
    },
    modalRow: {
        justifyContent: 'flex-start',
        gap: 8,
        marginBottom: 12,
    },
});
