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

import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView, KeyboardAvoidingView, Platform, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { FontAwesome } from '@expo/vector-icons';
import { supabase } from '../../utils/supabase';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { FeedType } from '../../types';
import { checkAndGrantAchievements } from '../../utils/achievements';
import { MapPicker } from '../../components/MapPicker';

const PRODUCT_CATEGORIES = ['Ropa', 'Entradas', 'Material escolar', 'Electrónica', 'Libros', 'Hogar', 'Otros'];
const APARTMENT_CATEGORIES = ['Riazor', 'Los Mallos', 'Campus', 'Monte Alto', 'Centro', 'Os Castros', 'Otras'];

const MAX_IMAGES_PRODUCT = 5;
const MAX_IMAGES_APARTMENT = 15;

export default function CreateScreen() {
    const { colors } = useAppTheme();
    const [type, setType] = useState<FeedType>('products');
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [price, setPrice] = useState('');
    const [location, setLocation] = useState('');
    const [rooms, setRooms] = useState('');
    const [images, setImages] = useState<string[]>([]);
    const [loading, setLoading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState('');
    const [latitude, setLatitude] = useState<number | null>(null);
    const [longitude, setLongitude] = useState<number | null>(null);
    const [category, setCategory] = useState<string | null>(null);

    // Apartment specific amenities
    const [hasHeating, setHasHeating] = useState(false);
    const [hasElevator, setHasElevator] = useState(false);
    const [hasAC, setHasAC] = useState(false);
    const [hasBalcony, setHasBalcony] = useState(false);
    const [hasParking, setHasParking] = useState(false);
    const [isFurnished, setIsFurnished] = useState(false);
    const [allowsPets, setAllowsPets] = useState(false);
    const [allowsSmokers, setAllowsSmokers] = useState(false);
    const [genderPreference, setGenderPreference] = useState<'any' | 'male' | 'female'>('any');
    const [bathrooms, setBathrooms] = useState('');
    const [floor, setFloor] = useState('');
    const [sqm, setSqm] = useState('');
    const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
    const [selectedRules, setSelectedRules] = useState<string[]>([]);

    const AMENITY_OPTIONS = [
        'Lavadora', 'Secadora', 'Lavavajillas', 'Horno', 'Microondas',
        'Nevera', 'TV', 'WiFi', 'Tendedero', 'Plancha'
    ];

    const RULE_OPTIONS = [
        'No fiestas', 'Horario de silencio', 'Limpieza compartida',
        'No visitas nocturnas', 'Reciclaje obligatorio'
    ];

    const maxImages = type === 'apartments' ? MAX_IMAGES_APARTMENT : MAX_IMAGES_PRODUCT;

    function formatPrice(value: number): string {
        return value.toFixed(2).replace('.', ',');
    }

    function handlePriceInput(text: string) {
        // Allow digits and comma only
        const cleaned = text.replace(/[^0-9,]/g, '');
        setPrice(cleaned);
    }

    function parsePriceToNumber(text: string): number | null {
        if (!text.trim()) return null;
        const normalized = text.replace(',', '.');
        const num = parseFloat(normalized);
        return isNaN(num) ? null : num;
    }

    async function pickImages() {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsMultipleSelection: true,
                selectionLimit: maxImages - images.length,
                quality: 0.7,
            });

            if (result.canceled || !result.assets) return;

            const newUris = result.assets.map((a) => a.uri);
            setImages((prev) => [...prev, ...newUris].slice(0, maxImages));
        } catch (e: any) {
            Alert.alert('Error', 'No se pudieron seleccionar las imágenes.');
        }
    }

    function removeImage(index: number) {
        setImages((prev) => prev.filter((_, i) => i !== index));
    }

    async function uploadImages(userId: string, listingId: string): Promise<string[]> {
        const urls: string[] = [];

        for (let i = 0; i < images.length; i++) {
            setUploadProgress(`Subiendo foto ${i + 1} de ${images.length}...`);
            const uri = images[i];
            const ext = uri.split('.').pop()?.toLowerCase() ?? 'jpg';
            const filePath = `${userId}/${listingId}/${i}.${ext}`;

            try {
                const response = await fetch(uri);
                const blob = await response.blob();
                const arrayBuffer = await new Response(blob).arrayBuffer();

                const { error: uploadError } = await supabase.storage
                    .from('listings')
                    .upload(filePath, arrayBuffer, {
                        contentType: `image/${ext === 'png' ? 'png' : 'jpeg'}`,
                        upsert: true,
                    });

                if (uploadError) throw uploadError;

                const { data: { publicUrl } } = supabase.storage
                    .from('listings')
                    .getPublicUrl(filePath);

                urls.push(publicUrl);
            } catch (err: any) {
                console.error(`Upload error for image ${i}:`, err.message);
                // If one fails, we might want to fail the whole process or continue.
                // For robustness, if the FIRST image fails (cover), we should probably fail.
                if (i === 0) throw new Error('Error al subir la imagen de portada.');
            }
        }

        setUploadProgress('');
        return urls;
    }

    async function cleanupImages(userId: string, listingId: string) {
        try {
            const { data: files } = await supabase.storage
                .from('listings')
                .list(`${userId}/${listingId}`);

            if (files && files.length > 0) {
                const paths = files.map((f) => `${userId}/${listingId}/${f.name}`);
                await supabase.storage.from('listings').remove(paths);
            }
        } catch (e: any) {
            console.error('Cleanup error:', e.message);
        }
    }

    async function handleCreate() {
        if (!title.trim()) {
            Alert.alert('Error', 'El título es obligatorio');
            return;
        }

        if (title.length > 200) {
            Alert.alert('Error', 'El título no puede superar 200 caracteres.');
            return;
        }

        if (description.length > 2000) {
            Alert.alert('Error', 'La descripción no puede superar 2000 caracteres.');
            return;
        }

        const parsedPrice = parsePriceToNumber(price);
        if (parsedPrice === null || parsedPrice <= 0) {
            Alert.alert('Error', 'El precio es obligatorio y debe ser mayor que 0');
            return;
        }

        if (type === 'apartments' && images.length < 5) {
            Alert.alert('Fotos insuficientes', 'Para publicar un piso debes subir al menos 5 fotos (baño, cocina, habitación, etc.).');
            return;
        }

        if (images.length === 0) {
            Alert.alert('Error', 'Debes añadir al menos una foto');
            return;
        }

        setLoading(true);

        const tempId = `${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
        let userId = '';

        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                Alert.alert('Error', 'Debes iniciar sesión para publicar.');
                setLoading(false);
                return;
            }

            userId = session.user.id;

            // Upload images first
            const imageUrls = await uploadImages(userId, tempId);
            if (imageUrls.length === 0) {
                throw new Error('No se pudieron subir las fotos.');
            }

            setUploadProgress('Guardando anuncio...');

            const table = type === 'products' ? 'products' : 'apartments';
            const insertData: any = {
                user_id: userId,
                title: title.trim(),
                description: description.trim() || null,
                price: parsedPrice,
                image_url: imageUrls[0],
                image_urls: imageUrls,
                category: category, // Works for both now
            };

            if (type === 'apartments') {
                insertData.location = location.trim() || null;
                insertData.rooms = rooms ? parseInt(rooms) : null;
                insertData.bathrooms = bathrooms ? parseInt(bathrooms) : null;
                insertData.floor = floor.trim() || null;
                insertData.sqm = sqm ? parseInt(sqm) : null;
                insertData.furnished = isFurnished;
                insertData.has_heating = hasHeating;
                insertData.has_elevator = hasElevator;
                insertData.has_air_conditioning = hasAC;
                insertData.has_balcony = hasBalcony;
                insertData.has_parking = hasParking;
                insertData.allows_pets = allowsPets;
                insertData.allows_smokers = allowsSmokers;
                insertData.gender_preference = genderPreference;
                insertData.amenities = selectedAmenities;
                insertData.rules = selectedRules;
                insertData.latitude = latitude;
                insertData.longitude = longitude;
            }

            const { error: insertError } = await supabase.from(table).insert(insertData);

            if (insertError) {
                throw insertError;
            }

            Alert.alert('¡Publicado!', type === 'products'
                ? 'Tu producto se ha publicado correctamente.'
                : 'Tu piso se ha publicado correctamente.');
            resetForm();

            // Check and grant achievements
            checkAndGrantAchievements(userId);
        } catch (e: any) {
            console.error('Create error:', e.message);
            Alert.alert('Error', e.message || 'Error al crear el anuncio.');
            // Clean up orphaned images if we have a userId
            if (userId) {
                await cleanupImages(userId, tempId);
            }
        } finally {
            setUploadProgress('');
            setLoading(false);
        }
    }

    function resetForm() {
        setTitle('');
        setDescription('');
        setPrice('');
        setLocation('');
        setRooms('');
        setBathrooms('');
        setFloor('');
        setSqm('');
        setImages([]);
        setHasHeating(false);
        setHasElevator(false);
        setHasAC(false);
        setHasBalcony(false);
        setHasParking(false);
        setIsFurnished(false);
        setAllowsPets(false);
        setAllowsSmokers(false);
        setGenderPreference('any');
        setSelectedAmenities([]);
        setSelectedRules([]);
        setLatitude(null);
        setLongitude(null);
        setCategory(null);
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <ScreenHeader title="Crear anuncio" />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={styles.content}>
                    {/* Type selector */}
                    <View style={styles.typeSelector}>
                        <TouchableOpacity
                            style={[styles.typeButton, { backgroundColor: colors.card, borderColor: colors.border }, type === 'products' && [styles.typeButtonActive, { backgroundColor: colors.inputBg }]]}
                            onPress={() => setType('products')}
                            activeOpacity={0.7}
                        >
                            <View style={[styles.typeIconContainer, type === 'products' && { backgroundColor: PRIMARY }]}>
                                <FontAwesome name="shopping-bag" size={20} color={type === 'products' ? '#fff' : '#888'} />
                            </View>
                            <Text style={[styles.typeButtonText, { color: colors.textSecondary }, type === 'products' && styles.typeButtonTextActive]}>Tengo un Producto</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.typeButton, { backgroundColor: colors.card, borderColor: colors.border }, type === 'apartments' && [styles.typeButtonActive, { backgroundColor: colors.inputBg }]]}
                            onPress={() => setType('apartments')}
                            activeOpacity={0.7}
                        >
                            <View style={[styles.typeIconContainer, type === 'apartments' && { backgroundColor: PRIMARY }]}>
                                <FontAwesome name="home" size={20} color={type === 'apartments' ? '#fff' : '#888'} />
                            </View>
                            <Text style={[styles.typeButtonText, { color: colors.textSecondary }, type === 'apartments' && styles.typeButtonTextActive]}>Tengo un Piso</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Photo picker section */}
                    <Text style={[styles.label, { color: colors.text }]}>Fotos <Text style={styles.required}>*</Text></Text>
                    <Text style={[styles.sublabel, { color: colors.textSecondary }]}>
                        {type === 'apartments'
                            ? `Añade entre 5 y ${maxImages} fotos. La primera será la portada.`
                            : `Añade hasta ${maxImages} fotos. La primera será la portada.`}
                    </Text>

                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll} contentContainerStyle={styles.imageScrollContent}>
                        {images.map((uri, index) => (
                            <View key={index} style={styles.imageWrapper}>
                                <Image source={{ uri }} style={styles.imagePreview} />
                                <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeImage(index)}>
                                    <Text style={styles.removeImageText}>X</Text>
                                </TouchableOpacity>
                                {index === 0 && (
                                    <View style={styles.coverBadge}>
                                        <Text style={styles.coverBadgeText}>Portada</Text>
                                    </View>
                                )}
                            </View>
                        ))}
                        {images.length < maxImages && (
                            <TouchableOpacity style={styles.addImageBtn} onPress={pickImages}>
                                <Text style={styles.addImageIcon}>+</Text>
                                <Text style={styles.addImageText}>Añadir</Text>
                                <Text style={styles.addImageCount}>{images.length}/{maxImages}</Text>
                            </TouchableOpacity>
                        )}
                    </ScrollView>

                    <Text style={[styles.label, { color: colors.text }]}>Título <Text style={styles.required}>*</Text></Text>
                    <TextInput
                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                        placeholder={type === 'products' ? '¿Qué vendes?' : '¿Qué piso ofreces?'}
                        placeholderTextColor={colors.placeholder}
                        value={title}
                        onChangeText={setTitle}
                        maxLength={200}
                    />

                    <Text style={[styles.label, { color: colors.text }]}>Descripción</Text>
                    <TextInput
                        style={[styles.input, styles.textArea, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                        placeholder="Describe tu anuncio..."
                        placeholderTextColor={colors.placeholder}
                        value={description}
                        onChangeText={setDescription}
                        multiline
                        numberOfLines={4}
                        textAlignVertical="top"
                        maxLength={2000}
                    />

                    {type === 'products' && (
                        <>
                            <Text style={[styles.label, { color: colors.text }]}>Categoría <Text style={styles.required}>*</Text></Text>
                            <View style={styles.chipsContainer}>
                                {PRODUCT_CATEGORIES.map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        style={[styles.chip, category === cat && styles.chipActive]}
                                        onPress={() => setCategory(category === cat ? null : cat)}
                                    >
                                        <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </>
                    )}

                    <Text style={[styles.label, { color: colors.text }]}>Precio (€) <Text style={styles.required}>*</Text></Text>
                    <TextInput
                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                        placeholder={type === 'products' ? 'Ej: 15,50' : 'Ej: 350,00'}
                        placeholderTextColor={colors.placeholder}
                        value={price}
                        onChangeText={handlePriceInput}
                        keyboardType="decimal-pad"
                    />

                    {type === 'apartments' && (
                        <>
                            {/* === DATOS BÁSICOS === */}
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Datos del piso</Text>

                            <Text style={[styles.label, { color: colors.text }]}>Ubicación</Text>
                            <TextInput
                                style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                placeholder="Dirección o zona"
                                placeholderTextColor={colors.placeholder}
                                value={location}
                                onChangeText={setLocation}
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Ubicación en el mapa</Text>
                            <MapPicker
                                onLocationSelect={(lat, lng) => {
                                    setLatitude(lat);
                                    setLongitude(lng);
                                }}
                                initialLocation={latitude && longitude ? { latitude, longitude } : undefined}
                            />

                            <View style={styles.rowInputs}>
                                <View style={styles.halfInput}>
                                    <Text style={[styles.label, { color: colors.text }]}>Habitaciones</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: 3"
                                        placeholderTextColor={colors.placeholder}
                                        value={rooms}
                                        onChangeText={setRooms}
                                        keyboardType="numeric"
                                    />
                                </View>
                                <View style={styles.halfInput}>
                                    <Text style={[styles.label, { color: colors.text }]}>Baños</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: 1"
                                        placeholderTextColor={colors.placeholder}
                                        value={bathrooms}
                                        onChangeText={setBathrooms}
                                        keyboardType="numeric"
                                    />
                                </View>
                            </View>

                            <View style={styles.rowInputs}>
                                <View style={styles.halfInput}>
                                    <Text style={[styles.label, { color: colors.text }]}>Planta</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: 3º"
                                        placeholderTextColor={colors.placeholder}
                                        value={floor}
                                        onChangeText={setFloor}
                                    />
                                </View>
                                <View style={styles.halfInput}>
                                    <Text style={[styles.label, { color: colors.text }]}>m²</Text>
                                    <TextInput
                                        style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                                        placeholder="Ej: 65"
                                        placeholderTextColor={colors.placeholder}
                                        value={sqm}
                                        onChangeText={setSqm}
                                        keyboardType="numeric"
                                    />
                                </View>
                            </View>

                            {/* === CARACTERÍSTICAS DEL EDIFICIO === */}
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Características</Text>

                            <View style={styles.toggleGrid}>
                                {[
                                    { label: 'Calefacción', value: hasHeating, setter: setHasHeating },
                                    { label: 'Aire acond.', value: hasAC, setter: setHasAC },
                                    { label: 'Ascensor', value: hasElevator, setter: setHasElevator },
                                    { label: 'Balcón', value: hasBalcony, setter: setHasBalcony },
                                    { label: 'Garaje', value: hasParking, setter: setHasParking },
                                    { label: 'Amueblado', value: isFurnished, setter: setIsFurnished },
                                ].map((item) => (
                                    <TouchableOpacity
                                        key={item.label}
                                        style={[styles.toggleItem, item.value && styles.toggleItemActive]}
                                        onPress={() => item.setter(!item.value)}
                                    >
                                        <Text style={[styles.toggleItemText, item.value && styles.toggleItemTextActive]}>
                                            {item.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            {/* === ELECTRODOMÉSTICOS === */}
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Electrodomésticos</Text>
                            <View style={styles.chipsContainer}>
                                {AMENITY_OPTIONS.map((item) => {
                                    const isSelected = selectedAmenities.includes(item);
                                    return (
                                        <TouchableOpacity
                                            key={item}
                                            style={[styles.chip, isSelected && styles.chipActive]}
                                            onPress={() => {
                                                setSelectedAmenities(prev =>
                                                    prev.includes(item)
                                                        ? prev.filter(x => x !== item)
                                                        : [...prev, item]
                                                );
                                            }}
                                        >
                                            <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{item}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* === NORMAS DE CONVIVENCIA === */}
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Convivencia</Text>

                            <View style={styles.toggleGrid}>
                                <TouchableOpacity
                                    style={[styles.toggleItem, allowsPets && styles.toggleItemActive]}
                                    onPress={() => setAllowsPets(!allowsPets)}
                                >
                                    <Text style={[styles.toggleItemText, allowsPets && styles.toggleItemTextActive]}>Mascotas OK</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.toggleItem, allowsSmokers && styles.toggleItemActive]}
                                    onPress={() => setAllowsSmokers(!allowsSmokers)}
                                >
                                    <Text style={[styles.toggleItemText, allowsSmokers && styles.toggleItemTextActive]}>Fumadores OK</Text>
                                </TouchableOpacity>
                            </View>

                            <Text style={[styles.label, { color: colors.text, marginTop: 5 }]}>Preferencia de género</Text>
                            <View style={styles.amenitiesRow}>
                                {[
                                    { key: 'any' as const, label: 'Sin preferencia' },
                                    { key: 'male' as const, label: 'Chicos' },
                                    { key: 'female' as const, label: 'Chicas' },
                                ].map((opt) => (
                                    <TouchableOpacity
                                        key={opt.key}
                                        style={[styles.amenityToggle, genderPreference === opt.key && styles.amenityToggleActive]}
                                        onPress={() => setGenderPreference(opt.key)}
                                    >
                                        <Text style={[styles.amenityToggleText, genderPreference === opt.key && styles.amenityToggleTextActive]}>
                                            {opt.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Reglas del piso</Text>
                            <View style={styles.chipsContainer}>
                                {RULE_OPTIONS.map((rule) => {
                                    const isSelected = selectedRules.includes(rule);
                                    return (
                                        <TouchableOpacity
                                            key={rule}
                                            style={[styles.chip, isSelected && styles.chipActive]}
                                            onPress={() => {
                                                setSelectedRules(prev =>
                                                    prev.includes(rule)
                                                        ? prev.filter(r => r !== rule)
                                                        : [...prev, rule]
                                                );
                                            }}
                                        >
                                            <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{rule}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <Text style={[styles.label, { color: colors.text, marginTop: 10 }]}>Zona / Barrio <Text style={styles.required}>*</Text></Text>
                            <View style={styles.chipsContainer}>
                                {APARTMENT_CATEGORIES.map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        style={[styles.chip, category === cat && styles.chipActive]}
                                        onPress={() => setCategory(category === cat ? null : cat)}
                                    >
                                        <Text style={[styles.chipText, category === cat && styles.chipTextActive]}>{cat}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </>
                    )}

                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleCreate}
                        disabled={loading}
                    >
                        <Text style={styles.buttonText}>
                            {loading
                                ? (uploadProgress || 'Publicando...')
                                : type === 'products' ? 'Publicar producto' : 'Publicar piso'}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    content: {
        padding: 20,
        paddingBottom: 40,
    },
    typeSelector: {
        flexDirection: 'row',
        width: '100%',
        gap: 12,
        marginBottom: 24,
    },
    typeButton: {
        flex: 1,
        height: 100,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#eee',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 12,
        shadowColor: '#000',
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    typeIconContainer: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#f0f0f0',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    typeButtonActive: {
        borderColor: PRIMARY,
        backgroundColor: '#f0e6ff',
    },
    typeButtonText: {
        fontSize: 14,
        fontWeight: 'bold',
        textAlign: 'center',
    },
    typeButtonTextActive: {
        color: PRIMARY,
    },
    label: {
        fontSize: 16,
        fontWeight: '600',
        color: '#333',
        marginBottom: 8,
        marginTop: 10,
    },
    required: {
        color: PRIMARY,
        fontWeight: 'bold',
    },
    sublabel: {
        fontSize: 13,
        color: '#999',
        marginBottom: 10,
    },
    imageScroll: {
        marginBottom: 10,
    },
    imageScrollContent: {
        gap: 10,
        paddingVertical: 5,
    },
    imageWrapper: {
        position: 'relative',
        width: 100,
        height: 100,
        borderRadius: 12,
        overflow: 'hidden',
    },
    imagePreview: {
        width: 100,
        height: 100,
        borderRadius: 12,
    },
    removeImageBtn: {
        position: 'absolute',
        top: 4,
        right: 4,
        backgroundColor: 'rgba(0,0,0,0.6)',
        borderRadius: 12,
        width: 24,
        height: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    removeImageText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: 'bold',
    },
    coverBadge: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: 'rgba(198, 0, 126, 0.8)',
        paddingVertical: 3,
        alignItems: 'center',
    },
    coverBadgeText: {
        color: '#fff',
        fontSize: 10,
        fontWeight: 'bold',
    },
    addImageBtn: {
        width: 100,
        height: 100,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: '#ddd',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fafafa',
    },
    addImageIcon: {
        fontSize: 24,
    },
    addImageText: {
        fontSize: 12,
        color: '#888',
        marginTop: 4,
    },
    addImageCount: {
        fontSize: 11,
        color: '#bbb',
        marginTop: 2,
    },
    input: {
        height: 50,
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 10,
        paddingHorizontal: 15,
        marginBottom: 15,
        fontSize: 16,
        backgroundColor: '#fff',
    },
    textArea: {
        height: 100,
        paddingTop: 12,
    },
    button: {
        backgroundColor: PRIMARY,
        height: 50,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 15,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginTop: 20,
        marginBottom: 12,
        paddingBottom: 6,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
    },
    rowInputs: {
        flexDirection: 'row',
        gap: 12,
    },
    halfInput: {
        flex: 1,
    },
    toggleGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    toggleItem: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ddd',
        backgroundColor: '#fff',
    },
    toggleItemActive: {
        borderColor: PRIMARY,
        backgroundColor: '#FDF0F7',
    },
    toggleItemText: {
        fontSize: 13,
        color: '#666',
        fontWeight: '600',
    },
    toggleItemTextActive: {
        color: PRIMARY,
    },
    amenitiesRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: 10,
    },
    amenityToggle: {
        flex: 1,
        height: 42,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#ddd',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
    amenityToggleActive: {
        borderColor: PRIMARY,
        backgroundColor: '#FDF0F7',
    },
    amenityToggleText: {
        fontSize: 13,
        color: '#666',
        fontWeight: '600',
    },
    amenityToggleTextActive: {
        color: PRIMARY,
    },
    chipsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    chip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#eee',
        backgroundColor: '#f9f9f9',
    },
    chipActive: {
        borderColor: PRIMARY,
        backgroundColor: '#FDF0F7',
    },
    chipText: {
        fontSize: 13,
        color: '#777',
    },
    chipTextActive: {
        color: PRIMARY,
        fontWeight: '600',
    },
});
