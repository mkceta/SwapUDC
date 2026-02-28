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

/**
 * Centralized color palette for SwapUDC.
 * Import PRIMARY and useTheme from here.
 */
export const PRIMARY = '#C6007E';

export interface AppColors {
    primary: string;
    background: string;
    card: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    border: string;
    inputBg: string;
    inputBorder: string;
    tabBar: string;
    tabBarBorder: string;
    headerBg: string;
    headerText: string;
    chipBg: string;
    chipText: string;
    placeholder: string;
}

export const LightColors: AppColors = {
    primary: PRIMARY,
    background: '#f5f5f5',
    card: '#fff',
    text: '#222',
    textSecondary: '#555',
    textMuted: '#999',
    border: '#eee',
    inputBg: '#fff',
    inputBorder: '#ddd',
    tabBar: '#fff',
    tabBarBorder: '#eee',
    headerBg: PRIMARY,
    headerText: '#fff',
    chipBg: '#f0f0f0',
    chipText: '#555',
    placeholder: '#bbb',
};

export const DarkColors: AppColors = {
    primary: PRIMARY,
    background: '#121212',
    card: '#1e1e1e',
    text: '#e8e8e8',
    textSecondary: '#bbb',
    textMuted: '#888',
    border: '#333',
    inputBg: '#2a2a2a',
    inputBorder: '#444',
    tabBar: '#1a1a1a',
    tabBarBorder: '#333',
    headerBg: '#1a1a1a',
    headerText: '#fff',
    chipBg: '#2a2a2a',
    chipText: '#ccc',
    placeholder: '#666',
};
