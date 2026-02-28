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
import { View, StyleSheet, Dimensions, Text, TouchableOpacity } from 'react-native';
import MapView, { Marker, MapPressEvent } from 'react-native-maps';
import { FontAwesome } from '@expo/vector-icons';
import { PRIMARY } from '../constants/colors';

interface MapPickerProps {
    onLocationSelect: (lat: number, lng: number) => void;
    initialLocation?: { latitude: number; longitude: number };
}

export function MapPicker({ onLocationSelect, initialLocation }: MapPickerProps) {
    const [selectedLocation, setSelectedLocation] = useState<{ latitude: number; longitude: number } | null>(
        initialLocation || null
    );

    const handlePress = (event: MapPressEvent) => {
        const { latitude, longitude } = event.nativeEvent.coordinate;
        setSelectedLocation({ latitude, longitude });
        onLocationSelect(latitude, longitude);
    };

    return (
        <View style={styles.container}>
            <MapView
                style={styles.map}
                initialRegion={{
                    latitude: initialLocation?.latitude || 43.3623, // A Coruña
                    longitude: initialLocation?.longitude || -8.4115,
                    latitudeDelta: 0.05,
                    longitudeDelta: 0.05,
                }}
                onPress={handlePress}
            >
                {selectedLocation && (
                    <Marker
                        coordinate={selectedLocation}
                        title="Ubicación seleccionada"
                        pinColor={PRIMARY}
                    />
                )}
            </MapView>
            <View style={styles.overlay}>
                <Text style={styles.hint}>Toca el mapa para marcar el sitio</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        height: 250,
        width: '100%',
        borderRadius: 14,
        overflow: 'hidden',
        marginVertical: 10,
        borderWidth: 1,
        borderColor: '#eee',
    },
    map: {
        width: '100%',
        height: '100%',
    },
    overlay: {
        position: 'absolute',
        top: 10,
        left: 10,
        backgroundColor: 'rgba(255,255,255,0.85)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 6,
    },
    hint: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#666',
    },
});
