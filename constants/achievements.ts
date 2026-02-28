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

// Achievement definitions for the app
// Achievements are stored in Supabase user_achievements table
// and checked/granted via utils/achievements.ts

export interface Achievement {
    id: string;
    name: string;
    description: string;
    icon: string; // FontAwesome icon name
    tier?: number;
    color: string;
    bgColor: string; // lighter background for the icon circle
}

// ── Milestone achievements ──
export const ACHIEVEMENTS: Achievement[] = [
    // First actions
    {
        id: 'first_listing',
        name: 'Primer Anuncio',
        description: 'Publicaste tu primer anuncio',
        icon: 'tag',
        color: '#4CAF50',
        bgColor: '#E8F5E9',
    },
    {
        id: 'first_sale',
        name: 'Primera Venta',
        description: 'Vendiste tu primer producto',
        icon: 'money',
        color: '#FF9800',
        bgColor: '#FFF3E0',
    },
    {
        id: 'first_purchase',
        name: 'Primera Compra',
        description: 'Realizaste tu primera compra',
        icon: 'shopping-cart',
        color: '#2196F3',
        bgColor: '#E3F2FD',
    },
    {
        id: 'first_review',
        name: 'Critico',
        description: 'Dejaste tu primera resena',
        icon: 'star',
        color: '#FFB300',
        bgColor: '#FFF8E1',
    },

    // Tiered: Listings (Trader I-V)
    {
        id: 'trader_1',
        name: 'Trader I',
        description: 'Publica 3 anuncios',
        icon: 'tags',
        tier: 1,
        color: '#78909C',
        bgColor: '#ECEFF1',
    },
    {
        id: 'trader_2',
        name: 'Trader II',
        description: 'Publica 10 anuncios',
        icon: 'tags',
        tier: 2,
        color: '#42A5F5',
        bgColor: '#E3F2FD',
    },
    {
        id: 'trader_3',
        name: 'Trader III',
        description: 'Publica 25 anuncios',
        icon: 'tags',
        tier: 3,
        color: '#AB47BC',
        bgColor: '#F3E5F5',
    },
    {
        id: 'trader_4',
        name: 'Trader IV',
        description: 'Publica 50 anuncios',
        icon: 'tags',
        tier: 4,
        color: '#FF7043',
        bgColor: '#FBE9E7',
    },
    {
        id: 'trader_5',
        name: 'Trader V',
        description: 'Publica 100 anuncios',
        icon: 'tags',
        tier: 5,
        color: '#FFD600',
        bgColor: '#FFFDE7',
    },

    // Tiered: Sales (Swagger I-V)
    {
        id: 'swagger_1',
        name: 'Swagger I',
        description: 'Vende 1 producto',
        icon: 'bolt',
        tier: 1,
        color: '#78909C',
        bgColor: '#ECEFF1',
    },
    {
        id: 'swagger_2',
        name: 'Swagger II',
        description: 'Vende 3 productos',
        icon: 'bolt',
        tier: 2,
        color: '#42A5F5',
        bgColor: '#E3F2FD',
    },
    {
        id: 'swagger_3',
        name: 'Swagger III',
        description: 'Vende 5 productos',
        icon: 'bolt',
        tier: 3,
        color: '#AB47BC',
        bgColor: '#F3E5F5',
    },
    {
        id: 'swagger_4',
        name: 'Swagger IV',
        description: 'Vende 10 productos',
        icon: 'bolt',
        tier: 4,
        color: '#FF7043',
        bgColor: '#FBE9E7',
    },
    {
        id: 'swagger_5',
        name: 'Swagger V',
        description: 'Vende 25 productos',
        icon: 'bolt',
        tier: 5,
        color: '#FFD600',
        bgColor: '#FFFDE7',
    },

    // Tiered: Apartment listings (Inmobiliario I-III)
    {
        id: 'inmobiliario_1',
        name: 'Tu Casa',
        description: 'Publicaste tu primer piso',
        icon: 'home',
        tier: 1,
        color: '#78909C',
        bgColor: '#ECEFF1',
    },
    {
        id: 'apartment_hunter',
        name: 'Buscador de Hogar',
        description: 'Buscaste un piso en SwapUDC',
        icon: 'search',
        color: '#673AB7',
        bgColor: '#EDE7F6',
    },

    // Social
    {
        id: 'popular',
        name: 'Popular',
        description: 'Recibe 5 resenas positivas',
        icon: 'heart',
        color: '#E91E63',
        bgColor: '#FCE4EC',
    },
    {
        id: 'superstar',
        name: 'Superstar',
        description: 'Media de 4.5+ con 10+ resenas',
        icon: 'trophy',
        color: '#FFB300',
        bgColor: '#FFF8E1',
    },

    // Veteran
    {
        id: 'veteran',
        name: 'Veterano',
        description: 'Lleva mas de 30 dias en la plataforma',
        icon: 'shield',
        color: '#795548',
        bgColor: '#EFEBE9',
    },
];

export function getAchievementById(id: string): Achievement | undefined {
    return ACHIEVEMENTS.find(a => a.id === id);
}

// Tier labels for display
export const TIER_LABELS: Record<number, string> = {
    1: 'I',
    2: 'II',
    3: 'III',
    4: 'IV',
    5: 'V',
};

// Tier border colors for visual differentiation
export const TIER_COLORS: Record<number, string> = {
    1: '#B0BEC5',
    2: '#42A5F5',
    3: '#AB47BC',
    4: '#FF7043',
    5: '#FFD600',
};
