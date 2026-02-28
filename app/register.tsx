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
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../utils/supabase';
import { useRouter } from 'expo-router';
import { PRIMARY } from '../constants/colors';
import { useAppTheme } from '../contexts/ThemeContext';

export default function Register() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const { colors } = useAppTheme();

    async function signUpWithEmail() {
        if (!email.endsWith('@udc.es')) {
            Alert.alert('Email no válido', 'Solo se permiten correos institucionales @udc.es');
            return;
        }

        setLoading(true);
        try {
            const { error } = await supabase.auth.signUp({ email, password });

            if (error) {
                Alert.alert('Registro fallido', error.message);
            } else {
                Alert.alert('¡Éxito!', 'Revisa tu bandeja de entrada para verificar tu correo.');
                router.replace('/login');
            }
        } catch (e) {
            Alert.alert('Error', 'Error de conexión. Inténtalo de nuevo.');
        } finally {
            setLoading(false);
        }
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={[styles.content, { backgroundColor: colors.background }]}>
                <Text style={styles.title}>SwapUDC</Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>Registro exclusivo para correos @udc.es</Text>
                <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="tucorreo@udc.es"
                    placeholderTextColor={colors.placeholder}
                    value={email}
                    onChangeText={setEmail}
                    autoCapitalize="none"
                    keyboardType="email-address"
                />
                <TextInput
                    style={[styles.input, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder, color: colors.text }]}
                    placeholder="Contraseña"
                    placeholderTextColor={colors.placeholder}
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry
                />
                <TouchableOpacity style={[styles.button, loading && styles.buttonDisabled]} onPress={signUpWithEmail} disabled={loading}>
                    <Text style={styles.buttonText}>{loading ? 'Registrando...' : 'Registrarse'}</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => router.push('/login')} style={styles.link}>
                    <Text style={[styles.linkText, { color: colors.textSecondary }]}>¿Ya tienes cuenta? <Text style={{ fontWeight: 'bold', color: PRIMARY }}>Inicia sesión</Text></Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    content: {
        flex: 1,
        padding: 20,
        justifyContent: 'center',
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        marginBottom: 8,
        textAlign: 'center',
        color: PRIMARY,
    },
    subtitle: {
        fontSize: 14,
        color: '#666',
        textAlign: 'center',
        marginBottom: 30,
    },
    input: {
        height: 50,
        borderWidth: 1,
        borderColor: '#ddd',
        borderRadius: 10,
        paddingHorizontal: 15,
        marginBottom: 15,
        fontSize: 16,
    },
    button: {
        backgroundColor: PRIMARY,
        height: 50,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 5,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
    },
    link: {
        marginTop: 20,
        alignItems: 'center',
    },
    linkText: {
        color: '#666',
    },
});
