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
import { createClient } from "npm:@supabase/supabase-js@2";

interface WebhookPayload {
    type: "INSERT" | "UPDATE" | "DELETE";
    table: string;
    record: Record<string, any>;
    schema: "public";
    old_record: null | Record<string, any>;
}

const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

const HF_API_URL =
    "https://api-inference.huggingface.co/pipeline/feature-extraction/sentence-transformers/all-MiniLM-L6-v2";

async function getEmbedding(text: string): Promise<number[] | null> {
    const token = Deno.env.get("HF_ACCESS_TOKEN");
    if (!token) {
        console.error("HF_ACCESS_TOKEN not set — skipping embedding, using text fallback");
        return null;
    }

    try {
        const response = await fetch(HF_API_URL, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                inputs: text,
                options: { wait_for_model: true },
            }),
        });

        if (!response.ok) {
            console.error("HF API error:", response.status, await response.text());
            return null;
        }

        const embedding = await response.json();
        return embedding as number[];
    } catch (err: any) {
        console.error("Error calling HF API:", err?.message || err);
        return null;
    }
}

function buildText(record: Record<string, any>): string {
    const parts: string[] = [];
    if (record.title) parts.push(record.title);
    if (record.description) parts.push(record.description);

    // Apartment specific fields (for apartments table)
    if (record.location) parts.push(`ubicacion: ${record.location}`);
    if (record.rooms) parts.push(`${record.rooms} habitaciones`);
    if (record.price) parts.push(`precio: ${record.price} euros`);
    if (record.furnished) parts.push("esta amueblado");
    if (record.has_heating) parts.push("tiene calefaccion");
    if (record.has_elevator) parts.push("tiene ascensor");
    if (record.has_parking) parts.push("tiene parking");
    if (record.allows_pets) parts.push("admite mascotas");

    // Request specific fields (for requests table)
    if (record.preferred_location) parts.push(`ubicacion preferida: ${record.preferred_location}`);
    if (record.min_rooms) parts.push(`minimo ${record.min_rooms} habitaciones`);
    if (record.budget) parts.push(`presupuesto: ${record.budget} euros`);
    if (record.needs_furnished) parts.push("necesita amueblado");
    if (record.needs_heating) parts.push("necesita calefaccion");
    if (record.needs_elevator) parts.push("necesita ascensor");
    if (record.needs_parking) parts.push("necesita parking");
    if (record.allows_pets_needed) parts.push("admite mascotas necesario");

    return parts.join(". ");
}

async function storeEmbedding(
    table: string,
    id: string,
    embedding: number[]
): Promise<void> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const { error } = await supabase
        .from(table)
        .update({ embedding: embeddingStr })
        .eq("id", id);

    if (error) {
        console.error(`Error storing embedding in ${table}:`, error.message);
    }
}

async function findMatchesWithEmbedding(
    table: string,
    record: Record<string, any>,
    embedding: number[],
    sourceTable: string
): Promise<boolean> {
    const embeddingStr = `[${embedding.join(",")}]`;
    const threshold = 0.5;
    const limit = 5;

    const { data: matches, error } = await supabase.rpc("match_items", {
        query_embedding: embeddingStr,
        match_table: table,
        match_threshold: threshold,
        match_count: limit,
        exclude_user_id: record.user_id,
    });

    if (error) {
        console.error("Error finding embedding matches:", error.message);
        return false;
    }

    if (!matches || matches.length === 0) {
        console.log(`No embedding matches found in ${table}`);
        return false;
    }

    console.log(`Found ${matches.length} embedding matches in ${table}`);
    await createNotifications(matches, record, sourceTable, table);
    return true;
}

async function findMatchesWithText(
    table: string,
    record: Record<string, any>,
    searchText: string,
    sourceTable: string
): Promise<void> {
    const threshold = 0.15;
    const limit = 5;

    const { data: matches, error } = await supabase.rpc("match_items_text", {
        search_text: searchText,
        match_table: table,
        match_threshold: threshold,
        match_count: limit,
        exclude_user_id: record.user_id,
    });

    if (error) {
        console.error("Error finding text matches:", error.message);
        return;
    }

    if (!matches || matches.length === 0) {
        console.log(`No text matches found in ${table}`);
        return;
    }

    console.log(`Found ${matches.length} text matches in ${table}`);
    await createNotifications(matches, record, sourceTable, table);
}

async function createNotifications(
    matches: any[],
    record: Record<string, any>,
    sourceTable: string,
    matchTable: string
): Promise<void> {
    const isSourceListing = sourceTable === "products" || sourceTable === "apartments";
    const isMatchListing = matchTable === "products" || matchTable === "apartments";

    for (const match of matches) {
        // 1. Notification for the owner of the existing item (match)
        // If they own a listing, target the creator's profile. If they own a request, target the creator's listing.
        const matchOwnerTargetProfile = isMatchListing;

        const notificationForMatchOwner = {
            user_id: match.user_id,
            title: "Match encontrado",
            body:
                sourceTable === "requests"
                    ? `Alguien busca algo como tu anuncio "${match.title}": "${record.title}"`
                    : `Hay un anuncio que coincide con tu busqueda "${match.title}": "${record.title}"`,
            data: {
                type: "match",
                match_item_id: match.id,
                match_table: matchTable,
                source_item_id: record.id,
                source_table: sourceTable,
                other_user_id: record.user_id,
                target_path: matchOwnerTargetProfile ? "/user/[id]" : "/listing/[id]",
                target_params: matchOwnerTargetProfile
                    ? { id: record.user_id }
                    : { id: record.id, type: sourceTable === "apartments" ? "apartment" : "product" }
            },
        };

        // 2. Notification for the creator of the new item (record)
        // If they created a listing, target the match owner's profile. If they created a request, target the match owner's listing.
        const creatorTargetProfile = isSourceListing;

        const notificationForCreator = {
            user_id: record.user_id,
            title: "Match encontrado",
            body:
                sourceTable === "requests"
                    ? `Encontramos un anuncio similar a tu busqueda: "${match.title}"`
                    : `Alguien busca algo como tu anuncio: "${match.title}"`,
            data: {
                type: "match",
                match_item_id: match.id,
                match_table: matchTable,
                source_item_id: record.id,
                source_table: sourceTable,
                other_user_id: match.user_id,
                target_path: creatorTargetProfile ? "/user/[id]" : "/listing/[id]",
                target_params: creatorTargetProfile
                    ? { id: match.user_id }
                    : { id: match.id, type: matchTable === "apartments" ? "apartment" : "product" }
            },
        };

        const { error } = await supabase.from("notifications").insert([
            notificationForMatchOwner,
            notificationForCreator,
        ]);

        if (error) {
            console.error("Error inserting notifications:", error.message);
        } else {
            console.log(`Notifications created for match ${match.id}`);
        }
    }
}

Deno.serve(async (req: Request) => {
    try {
        const payload: WebhookPayload = await req.json();
        const { table, record } = payload;

        console.log(`Processing new ${table} record:`, record.id);

        const text = buildText(record);
        if (!text) {
            return new Response(JSON.stringify({ message: "No text to process" }), {
                status: 200,
                headers: { "Content-Type": "application/json" },
            });
        }

        // Try to get embedding from HF
        const embedding = await getEmbedding(text);
        let usedEmbedding = false;

        if (embedding) {
            await storeEmbedding(table, record.id, embedding);

            // Try embedding-based matching first
            if (table === "products") {
                usedEmbedding = await findMatchesWithEmbedding("requests", record, embedding, "products");
            } else if (table === "apartments") {
                usedEmbedding = await findMatchesWithEmbedding("requests", record, embedding, "apartments");
            } else if (table === "requests") {
                const requestType = record.type;
                if (requestType === "product") {
                    usedEmbedding = await findMatchesWithEmbedding("products", record, embedding, "requests");
                } else if (requestType === "apartment") {
                    usedEmbedding = await findMatchesWithEmbedding("apartments", record, embedding, "requests");
                }
            }
        }

        // Fallback: use text similarity if embedding failed or found no matches
        if (!usedEmbedding) {
            console.log("Using text-based fallback matching");
            const searchText = record.title + (record.description ? " " + record.description : "");

            if (table === "products") {
                await findMatchesWithText("requests", record, searchText, "products");
            } else if (table === "apartments") {
                await findMatchesWithText("requests", record, searchText, "apartments");
            } else if (table === "requests") {
                const requestType = record.type;
                if (requestType === "product") {
                    await findMatchesWithText("products", record, searchText, "requests");
                } else if (requestType === "apartment") {
                    await findMatchesWithText("apartments", record, searchText, "requests");
                }
            }
        }

        return new Response(
            JSON.stringify({ message: "Matching complete", table, id: record.id, usedEmbedding }),
            { status: 200, headers: { "Content-Type": "application/json" } }
        );
    } catch (err: any) {
        console.error("Error in match-items:", err?.message || err);
        return new Response(
            JSON.stringify({ error: "Internal error" }),
            { status: 500, headers: { "Content-Type": "application/json" } }
        );
    }
});
