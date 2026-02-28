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

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../contexts/ThemeContext';

interface ScreenHeaderProps {
    title: string;
    rightIcon?: React.ReactNode;
}

export function ScreenHeader({ title, rightIcon }: ScreenHeaderProps) {
    const insets = useSafeAreaInsets();
    const { colors } = useAppTheme();
    return (
        <View style={[styles.header, { paddingTop: insets.top + 10, backgroundColor: colors.headerBg }]}>
            <Text style={[styles.headerTitle, { color: colors.headerText }]}>{title}</Text>
            {rightIcon && <View style={styles.rightIcon}>{rightIcon}</View>}
        </View>
    );
}

const styles = StyleSheet.create({
    header: {
        paddingBottom: 15,
        paddingHorizontal: 20,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
    },
    rightIcon: {
        marginLeft: 'auto',
    },
});
