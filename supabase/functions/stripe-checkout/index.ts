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

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from 'jsr:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@14';

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
    apiVersion: '2023-10-16',
    httpClient: Stripe.createFetchHttpClient(),
});

Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: { 'Access-Control-Allow-Origin': '*' } });
    }

    try {
        const authHeader = req.headers.get('Authorization')!;
        const supabaseClient = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_ANON_KEY') ?? '',
            { global: { headers: { Authorization: authHeader } } }
        );

        const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
        if (userError || !user) throw new Error('Unauthorized');

        const { listing_id, listing_type } = await req.json();
        const table = listing_type === 'apartment' ? 'apartments' : 'products';

        // 1. Get listing details
        const { data: listing, error: listingError } = await supabaseClient
            .from(table)
            .select('*, profiles(id)')
            .eq('id', listing_id)
            .single();

        if (listingError || !listing) throw new Error('Listing not found');
        if (listing.status !== 'available') throw new Error('Item already sold');
        if (listing.user_id === user.id) throw new Error('Cannot buy your own item');
        if (!listing.price) throw new Error('Listing has no price');

        // 2. Create Stripe Checkout Session (Web-based)
        // In a real app, success_url and cancel_url should be your app's deep links
        const session = await stripe.checkout.sessions.create({
            payment_method_types: ['card'],
            line_items: [
                {
                    price_data: {
                        currency: 'eur',
                        product_data: {
                            name: listing.title,
                            description: listing.description || undefined,
                        },
                        unit_amount: Math.round(listing.price * 100),
                    },
                    quantity: 1,
                },
            ],
            mode: 'payment',
            success_url: `https://example.com/success`, // Placeholder
            cancel_url: `https://example.com/cancel`,   // Placeholder
            metadata: {
                listing_id,
                listing_type,
                buyer_id: user.id,
                seller_id: listing.user_id,
            },
        });

        // 3. Create pending transaction record
        await supabaseClient
            .from('transactions')
            .insert({
                buyer_id: user.id,
                seller_id: listing.user_id,
                listing_id,
                listing_type,
                amount: listing.price,
                status: 'pending',
                stripe_payment_intent_id: session.id, // Using session ID for tracking in web flow
            });

        return new Response(
            JSON.stringify({ url: session.url }),
            {
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                status: 200
            }
        );

    } catch (error) {
        return new Response(
            JSON.stringify({ error: error.message }),
            {
                headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
                status: 400
            }
        );
    }
});
