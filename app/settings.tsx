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

import React, { useEffect, useState } from 'react';
import {
    View, Text, StyleSheet, ScrollView, TouchableOpacity,
    Switch, ActivityIndicator, Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { FontAwesome } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '../utils/supabase';
import { PRIMARY } from '../constants/colors';
import { useAppTheme } from '../contexts/ThemeContext';

interface Settings {
    dark_mode: boolean;
    show_last_seen: boolean;
    show_study_field: boolean;
}

export default function SettingsScreen() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const { isDark, setIsDark, colors } = useAppTheme();
    const [loading, setLoading] = useState(true);
    const [userId, setUserId] = useState<string | null>(null);
    const [settings, setSettings] = useState<Settings>({
        dark_mode: false,
        show_last_seen: true,
        show_study_field: true,
    });

    useEffect(() => {
        loadSettings();
    }, []);

    async function loadSettings() {
        try {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session?.user) return;
            setUserId(session.user.id);

            const { data } = await supabase
                .from('profiles')
                .select('dark_mode, show_last_seen, show_study_field')
                .eq('id', session.user.id)
                .single();

            if (data) {
                setSettings({
                    dark_mode: data.dark_mode ?? false,
                    show_last_seen: data.show_last_seen ?? true,
                    show_study_field: data.show_study_field ?? true,
                });
            }
        } catch (e) {
            Alert.alert('Error', 'No se pudieron cargar los ajustes.');
        } finally {
            setLoading(false);
        }
    }

    async function updateSetting(key: keyof Settings, value: boolean) {
        const prev = { ...settings };
        const newSettings = { ...settings, [key]: value };
        setSettings(newSettings);

        // Apply dark mode immediately via context
        if (key === 'dark_mode') {
            setIsDark(value);
        }

        if (!userId) return;
        try {
            const { error } = await supabase
                .from('profiles')
                .update({ [key]: value, updated_at: new Date().toISOString() })
                .eq('id', userId);
            if (error) throw error;
        } catch (e) {
            setSettings(prev);
            if (key === 'dark_mode') setIsDark(prev.dark_mode);
            Alert.alert('Error', 'No se pudo guardar el ajuste.');
        }
    }

    if (loading) {
        return (
            <View style={[s.container, { backgroundColor: colors.background }]}>
                <View style={s.centered}>
                    <ActivityIndicator size="large" color={PRIMARY} />
                </View>
            </View>
        );
    }

    return (
        <View style={[s.container, { backgroundColor: colors.background }]}>
            {/* Header */}
            <View style={[s.header, { paddingTop: insets.top + 10, backgroundColor: colors.headerBg }]}>
                <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
                    <FontAwesome name="arrow-left" size={18} color={colors.headerText} />
                </TouchableOpacity>
                <Text style={[s.headerTitle, { color: colors.headerText }]}>Ajustes</Text>
                <View style={{ width: 36 }} />
            </View>

            <ScrollView contentContainerStyle={s.content}>
                {/* Appearance */}
                <Text style={[s.sectionTitle, { color: colors.textMuted }]}>Apariencia</Text>
                <View style={[s.card, { backgroundColor: colors.card }]}>
                    <View style={s.settingRow}>
                        <View style={s.settingInfo}>
                            <FontAwesome name="moon-o" size={18} color={colors.textSecondary} style={s.settingIcon} />
                            <View>
                                <Text style={[s.settingLabel, { color: colors.text }]}>Modo oscuro</Text>
                                <Text style={[s.settingDesc, { color: colors.textMuted }]}>Cambia el tema de la aplicacion</Text>
                            </View>
                        </View>
                        <Switch
                            value={settings.dark_mode}
                            onValueChange={(v) => updateSetting('dark_mode', v)}
                            trackColor={{ false: colors.border, true: PRIMARY }}
                            thumbColor="#fff"
                        />
                    </View>
                </View>

                {/* Privacy */}
                <Text style={[s.sectionTitle, { color: colors.textMuted }]}>Privacidad</Text>
                <View style={[s.card, { backgroundColor: colors.card }]}>
                    <View style={s.settingRow}>
                        <View style={s.settingInfo}>
                            <FontAwesome name="clock-o" size={18} color={colors.textSecondary} style={s.settingIcon} />
                            <View>
                                <Text style={[s.settingLabel, { color: colors.text }]}>Mostrar ultima conexion</Text>
                                <Text style={[s.settingDesc, { color: colors.textMuted }]}>Los demas pueden ver cuando estuviste activo</Text>
                            </View>
                        </View>
                        <Switch
                            value={settings.show_last_seen}
                            onValueChange={(v) => updateSetting('show_last_seen', v)}
                            trackColor={{ false: colors.border, true: PRIMARY }}
                            thumbColor="#fff"
                        />
                    </View>

                    <View style={[s.divider, { backgroundColor: colors.border }]} />

                    <View style={s.settingRow}>
                        <View style={s.settingInfo}>
                            <FontAwesome name="graduation-cap" size={16} color={colors.textSecondary} style={s.settingIcon} />
                            <View>
                                <Text style={[s.settingLabel, { color: colors.text }]}>Mostrar carrera</Text>
                                <Text style={[s.settingDesc, { color: colors.textMuted }]}>Tu carrera sera visible en tu perfil publico</Text>
                            </View>
                        </View>
                        <Switch
                            value={settings.show_study_field}
                            onValueChange={(v) => updateSetting('show_study_field', v)}
                            trackColor={{ false: colors.border, true: PRIMARY }}
                            thumbColor="#fff"
                        />
                    </View>
                </View>

                {/* About */}
                <Text style={[s.sectionTitle, { color: colors.textMuted }]}>Acerca de</Text>
                <View style={[s.card, { backgroundColor: colors.card }]}>
                    <View style={s.infoRow}>
                        <Text style={[s.infoLabel, { color: colors.textSecondary }]}>Version</Text>
                        <Text style={[s.infoValue, { color: colors.text }]}>1.0.0</Text>
                    </View>
                    <View style={[s.divider, { backgroundColor: colors.border }]} />
                    <View style={s.infoRow}>
                        <Text style={[s.infoLabel, { color: colors.textSecondary }]}>Desarrollado para</Text>
                        <Text style={[s.infoValue, { color: colors.text }]}>HackUDC 2026</Text>
                    </View>
                </View>

                <View style={{ height: 40 }} />
            </ScrollView>
        </View>
    );
}

const s = StyleSheet.create({
    container: { flex: 1 },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    header: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingHorizontal: 16, paddingBottom: 14,
    },
    backBtn: {
        width: 36, height: 36, borderRadius: 18,
        backgroundColor: 'rgba(255,255,255,0.2)',
        justifyContent: 'center', alignItems: 'center',
    },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    content: { padding: 16 },
    sectionTitle: {
        fontSize: 13, fontWeight: '700',
        textTransform: 'uppercase', letterSpacing: 0.5,
        marginTop: 20, marginBottom: 8, marginLeft: 4,
    },
    card: {
        borderRadius: 12,
        shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 4, elevation: 1,
        overflow: 'hidden',
    },
    settingRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingVertical: 14, paddingHorizontal: 16,
    },
    settingInfo: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 12 },
    settingIcon: { width: 28 },
    settingLabel: { fontSize: 15, fontWeight: '600' },
    settingDesc: { fontSize: 12, marginTop: 2 },
    divider: { height: 1, marginHorizontal: 16 },
    infoRow: {
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        paddingVertical: 14, paddingHorizontal: 16,
    },
    infoLabel: { fontSize: 15 },
    infoValue: { fontSize: 15, fontWeight: '600' },
});
