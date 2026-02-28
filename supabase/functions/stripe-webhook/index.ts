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
    const signature = req.headers.get('stripe-signature');

    try {
        if (!signature) throw new Error('Missing stripe-signature');

        const body = await req.text();
        const event = stripe.webhooks.constructEvent(
            body,
            signature,
            Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''
        );

        const supabaseAdmin = createClient(
            Deno.env.get('SUPABASE_URL') ?? '',
            Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        if (event.type === 'checkout.session.completed') {
            const session = event.data.object as Stripe.Checkout.Session;
            const { listing_id, listing_type, buyer_id, seller_id } = session.metadata!;

            // 1. Update transaction
            await supabaseAdmin
                .from('transactions')
                .update({ status: 'succeeded' })
                .eq('stripe_payment_intent_id', session.id);

            // 2. Mark listing as sold
            const table = listing_type === 'apartment' ? 'apartments' : 'products';
            await supabaseAdmin
                .from(table)
                .update({ status: 'sold' })
                .eq('id', listing_id);

            // 3. Create notifications
            await supabaseAdmin.from('notifications').insert([
                {
                    user_id: buyer_id,
                    title: '¡Compra confirmada!',
                    body: 'El pago se ha realizado correctamente.',
                    data: { type: 'purchase_success', listing_id }
                },
                {
                    user_id: seller_id,
                    title: '¡Artículo vendido!',
                    body: 'Un usuario ha comprado tu artículo.',
                    data: { type: 'sale_success', listing_id }
                }
            ]);
        }

        return new Response(JSON.stringify({ received: true }), { status: 200 });
    } catch (err) {
        console.error(`Webhook Error: ${err.message}`);
        return new Response(`Webhook Error: ${err.message}`, { status: 400 });
    }
});
