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

export interface Profile {
    id?: string;
    email: string;
    display_name: string | null;
    avatar_url?: string | null;
    bio?: string | null;
    study_field?: string | null;
    last_seen?: string | null;
    created_at?: string;
}

export interface Product {
    id: string;
    title: string;
    description: string | null;
    price: number | null;
    image_url: string | null;
    image_urls?: string[] | null;
    category: string | null;
    created_at: string;
    user_id: string;
    status: 'available' | 'sold' | 'reserved';
    profiles: Profile | null;
}

export interface Apartment {
    id: string;
    title: string;
    description: string | null;
    price: number | null;
    location: string | null;
    rooms: number | null;
    bathrooms: number | null;
    floor: string | null;
    sqm: number | null;
    furnished: boolean;
    image_url: string | null;
    image_urls?: string[] | null;
    created_at: string;
    user_id: string;
    status: 'available' | 'sold' | 'reserved';
    has_heating: boolean;
    has_elevator: boolean;
    has_air_conditioning: boolean;
    has_balcony: boolean;
    has_parking: boolean;
    allows_pets: boolean;
    allows_smokers: boolean;
    gender_preference: 'any' | 'male' | 'female';
    amenities: string[];
    rules: string[];
    profiles: Profile | null;
    latitude: number | null;
    longitude: number | null;
}

export type FeedItem = Product | Apartment;

export type FeedType = 'products' | 'apartments';

export type SortOption = 'recent' | 'price_asc' | 'price_desc';

export interface ListingDetail extends Product {
    location?: string | null;
    rooms?: number | null;
    latitude?: number | null;
    longitude?: number | null;
}

export interface Conversation {
    id: string;
    created_at: string;
    product_id: string | null;
    apartment_id: string | null;
    buyer_id: string;
    seller_id: string;
    last_message?: Message;
    other_participant?: Profile;
    item_title?: string;
    item_image?: string;
    archived_by?: string[];
}

export interface Message {
    id: string;
    conversation_id: string;
    sender_id: string;
    content: string | null;
    image_url: string | null;
    video_url: string | null;
    replied_to_id: string | null;
    replied_to?: Message | null;
    reactions: Record<string, string[]>; // emoji -> [user_id, user_id]
    created_at: string;
}

export interface Review {
    id: string;
    reviewer_id: string;
    reviewed_id: string;
    rating: number;
    comment: string | null;
    created_at: string;
    reviewer?: Profile;
}

export interface Transaction {
    id: string;
    buyer_id: string;
    seller_id: string;
    listing_id: string;
    listing_type: 'product' | 'apartment';
    amount: number;
    currency: string;
    status: 'pending' | 'succeeded' | 'failed';
    stripe_payment_intent_id?: string;
    created_at: string;
}

export interface UserStats {
    avg_rating: number;
    review_count: number;
    listing_count: number;
}

export const UDC_DEGREES = [
    'Ingeniería Informática',
    'Ingeniería Civil',
    'Ingeniería Industrial',
    'Ingeniería Eléctrica',
    'Ingeniería Mecánica',
    'Ingeniería Naval',
    'Ingeniería Química',
    'Arquitectura',
    'Derecho',
    'ADE',
    'Economía',
    'Ciencias de la Comunicación',
    'Educación Primaria',
    'Educación Infantil',
    'Enfermería',
    'Fisioterapia',
    'Logopedia',
    'Terapia Ocupacional',
    'Biología',
    'Química',
    'Física',
    'Matemáticas',
    'Ciencias del Deporte',
    'Sociología',
    'Turismo',
    'Filología',
    'Otra',
];
