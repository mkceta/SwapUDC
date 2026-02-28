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

import { supabase } from './supabase';
import { sendNotification } from './notifications';
import { ACHIEVEMENTS } from '../constants/achievements';

export interface UserAchievement {
    id: string;
    achievement_id: string;
    unlocked_at: string;
}

/**
 * Fetch all achievements a user has unlocked
 */
export async function getUserAchievements(userId: string): Promise<UserAchievement[]> {
    try {
        const { data, error } = await supabase
            .from('user_achievements')
            .select('*')
            .eq('user_id', userId)
            .order('unlocked_at', { ascending: false });

        if (error) throw error;
        return data || [];
    } catch (e) {
        console.error('Error fetching achievements:', e);
        return [];
    }
}

/**
 * Grant an achievement to a user (if not already granted)
 */
async function grantAchievement(userId: string, achievementId: string): Promise<boolean> {
    try {
        const { data: existing } = await supabase
            .from('user_achievements')
            .select('id')
            .eq('user_id', userId)
            .eq('achievement_id', achievementId)
            .maybeSingle();

        if (existing) return false; // Already has it

        const { error } = await supabase.from('user_achievements').insert({
            user_id: userId,
            achievement_id: achievementId,
        });

        if (error) throw error;
        return true;
    } catch (e) {
        console.error(`Error granting achievement ${achievementId}:`, e);
        return false;
    }
}

/**
 * Check and grant all applicable achievements for a user.
 * Call this after relevant actions (creating listing, buying, selling, reviewing).
 */
export async function checkAndGrantAchievements(userId: string): Promise<string[]> {
    const granted: string[] = [];

    try {
        // Get user's current data
        const [
            { count: productCount },
            { count: apartmentCount },
            { count: reviewsMade },
            { data: reviewsReceived },
            { data: profileData },
        ] = await Promise.all([
            supabase.from('products').select('*', { count: 'exact', head: true }).eq('user_id', userId),
            supabase.from('apartments').select('*', { count: 'exact', head: true }).eq('user_id', userId),
            supabase.from('reviews').select('*', { count: 'exact', head: true }).eq('reviewer_id', userId),
            supabase.from('reviews').select('rating').eq('reviewed_id', userId),
            supabase.from('profiles').select('created_at').eq('id', userId).single(),
        ]);

        const totalProducts = productCount || 0;
        const totalApartments = apartmentCount || 0;
        const totalListings = totalProducts + (totalApartments > 0 ? 1 : 0);
        const totalReviewsMade = reviewsMade || 0;
        const receivedReviews = reviewsReceived || [];
        const avgRating = receivedReviews.length > 0
            ? receivedReviews.reduce((sum: number, r: any) => sum + r.rating, 0) / receivedReviews.length
            : 0;

        // ── First listing ──
        if (totalListings >= 1) {
            if (await grantAchievement(userId, 'first_listing')) granted.push('first_listing');
        }

        // ── First review ──
        if (totalReviewsMade >= 1) {
            if (await grantAchievement(userId, 'first_review')) granted.push('first_review');
        }

        // ── Trader tiers (total listings) ──
        const traderThresholds = [
            { id: 'trader_1', count: 3 },
            { id: 'trader_2', count: 10 },
            { id: 'trader_3', count: 25 },
            { id: 'trader_4', count: 50 },
            { id: 'trader_5', count: 100 },
        ];
        for (const t of traderThresholds) {
            if (totalListings >= t.count) {
                if (await grantAchievement(userId, t.id)) granted.push(t.id);
            }
        }

        // ── Swagger tiers (product listings as proxy for sales) ──
        const swaggerThresholds = [
            { id: 'swagger_1', count: 1 },
            { id: 'swagger_2', count: 3 },
            { id: 'swagger_3', count: 5 },
            { id: 'swagger_4', count: 10 },
            { id: 'swagger_5', count: 25 },
        ];
        for (const s of swaggerThresholds) {
            if (totalProducts >= s.count) {
                if (await grantAchievement(userId, s.id)) granted.push(s.id);
            }
        }

        // ── Inmobiliario tiers (apartment listings) ──
        const inmoThresholds = [
            { id: 'inmobiliario_1', count: 1 },
        ];
        for (const i of inmoThresholds) {
            if (totalApartments >= i.count) {
                if (await grantAchievement(userId, i.id)) granted.push(i.id);
            }
        }

        // ── Popular (5+ positive reviews) ──
        const positiveReviews = receivedReviews.filter((r: any) => r.rating >= 4).length;
        if (positiveReviews >= 5) {
            if (await grantAchievement(userId, 'popular')) granted.push('popular');
        }

        // ── Superstar (4.5+ average with 10+ reviews) ──
        if (receivedReviews.length >= 10 && avgRating >= 4.5) {
            if (await grantAchievement(userId, 'superstar')) granted.push('superstar');
        }

        // ── Veteran (30+ days) ──
        if (profileData?.created_at) {
            const daysSinceCreation = (Date.now() - new Date(profileData.created_at).getTime()) / (1000 * 60 * 60 * 24);
            if (daysSinceCreation >= 30) {
                if (await grantAchievement(userId, 'veteran')) granted.push('veteran');
            }
        }

        // Send notifications for all newly granted achievements
        for (const achievementId of granted) {
            const achievement = ACHIEVEMENTS.find(a => a.id === achievementId);
            if (achievement) {
                sendNotification(
                    userId,
                    '¡Nuevo logro desbloqueado! 🏆',
                    `Has ganado el logro "${achievement.name}"`,
                    { type: 'achievement', achievement_id: achievementId }
                );
            }
        }

    } catch (e) {
        console.error('Error checking achievements:', e);
    }


    return granted;
}

/**
 * Specifically check for 'Apartment Hunter' achievement
 */
export async function checkApartmentHunterAchievement(userId: string) {
    if (await grantAchievement(userId, 'apartment_hunter')) {
        const achievement = ACHIEVEMENTS.find(a => a.id === 'apartment_hunter');
        if (achievement) {
            sendNotification(
                userId,
                '¡Nuevo logro desbloqueado! 🏆',
                `Has ganado el logro "${achievement.name}"`,
                { type: 'achievement', achievement_id: 'apartment_hunter' }
            );
        }
    }
}
