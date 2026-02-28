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
import {
    Modal, View, Text, StyleSheet, Image, TouchableOpacity,
    Dimensions, ScrollView, NativeSyntheticEvent, NativeScrollEvent,
    StatusBar,
} from 'react-native';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface ImageViewerProps {
    visible: boolean;
    images: string[];
    initialIndex?: number;
    onClose: () => void;
}

export function ImageViewer({ visible, images, initialIndex = 0, onClose }: ImageViewerProps) {
    const insets = useSafeAreaInsets();
    const [activeIndex, setActiveIndex] = useState(initialIndex);

    function onScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
        const index = Math.round(event.nativeEvent.contentOffset.x / SCREEN_WIDTH);
        setActiveIndex(index);
    }

    if (images.length === 0) return null;

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={onClose}
        >
            <StatusBar barStyle="light-content" />
            <View style={styles.overlay}>
                {/* Close button */}
                <TouchableOpacity
                    style={[styles.closeButton, { top: insets.top + 10 }]}
                    onPress={onClose}
                >
                    <FontAwesome name="close" size={20} color="#fff" />
                </TouchableOpacity>

                {/* Counter */}
                {images.length > 1 && (
                    <View style={[styles.counter, { top: insets.top + 16 }]}>
                        <Text style={styles.counterText}>
                            {activeIndex + 1} / {images.length}
                        </Text>
                    </View>
                )}

                {/* Images */}
                <ScrollView
                    horizontal
                    pagingEnabled
                    showsHorizontalScrollIndicator={false}
                    onScroll={onScroll}
                    scrollEventThrottle={16}
                    contentOffset={{ x: initialIndex * SCREEN_WIDTH, y: 0 }}
                    style={styles.scrollView}
                >
                    {images.map((uri, i) => (
                        <View key={i} style={styles.imageContainer}>
                            <Image
                                source={{ uri }}
                                style={styles.fullImage}
                                resizeMode="contain"
                            />
                        </View>
                    ))}
                </ScrollView>

                {/* Dots */}
                {images.length > 1 && (
                    <View style={[styles.dotRow, { bottom: insets.bottom + 30 }]}>
                        {images.map((_, i) => (
                            <View
                                key={i}
                                style={[
                                    styles.dot,
                                    i === activeIndex && styles.dotActive,
                                ]}
                            />
                        ))}
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.95)',
        justifyContent: 'center',
    },
    closeButton: {
        position: 'absolute',
        right: 20,
        zIndex: 10,
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderRadius: 20,
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    counter: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 10,
        alignItems: 'center',
    },
    counterText: {
        color: 'rgba(255,255,255,0.7)',
        fontSize: 16,
        fontWeight: '600',
    },
    scrollView: {
        flex: 1,
    },
    imageContainer: {
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT,
        justifyContent: 'center',
        alignItems: 'center',
    },
    fullImage: {
        width: SCREEN_WIDTH,
        height: SCREEN_HEIGHT * 0.75,
    },
    dotRow: {
        position: 'absolute',
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 6,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: 'rgba(255,255,255,0.3)',
    },
    dotActive: {
        backgroundColor: '#fff',
        width: 20,
        borderRadius: 4,
    },
});
