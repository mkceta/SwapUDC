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

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
  RefreshControl, Image, Dimensions, TextInput, Alert, Modal,
  ScrollView,
} from 'react-native';
import MapView, { Marker, Callout } from 'react-native-maps';
import { FontAwesome } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { supabase } from '../../utils/supabase';
import { ScreenHeader } from '../../components/ScreenHeader';
import { PRIMARY } from '../../constants/colors';
import { useAppTheme } from '../../contexts/ThemeContext';
import { useBadges } from '../../utils/BadgeContext';
import { checkApartmentHunterAchievement } from '../../utils/achievements';
import {
  Product,
  Apartment,
  FeedItem,
  FeedType,
  SortOption,
  UDC_DEGREES,
} from '../../types';

const PRODUCT_CATEGORIES = ['Ropa', 'Entradas', 'Material escolar', 'Electrónica', 'Libros', 'Hogar', 'Otros'];
const APARTMENT_CATEGORIES = ['Riazor', 'Los Mallos', 'Campus', 'Monte Alto', 'Centro', 'Os Castros', 'Otras'];

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_GAP = 10;
const CARD_PADDING = 12;
const CARD_WIDTH = (SCREEN_WIDTH - CARD_PADDING * 2 - CARD_GAP) / 2;

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [feedType, setFeedType] = useState<FeedType>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [apartments, setApartments] = useState<Apartment[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const longPressedRef = useRef(false);

  // Search & filters
  const [searchText, setSearchText] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [studyFilters, setStudyFilters] = useState<string[]>([]);
  const [isMapView, setIsMapView] = useState(false);
  const [searchActive, setSearchActive] = useState(false);

  // Apartment specific filters
  const [filterHasHeating, setFilterHasHeating] = useState(false);
  const [filterHasElevator, setFilterHasElevator] = useState(false);
  const [filterAmenities, setFilterAmenities] = useState<string[]>([]);
  const [filterCategory, setFilterCategory] = useState<string | null>(null);

  const AMENITY_OPTIONS = ['Lavadora', 'Horno', 'Microondas', 'Nevera', 'WiFi', 'Garaje'];

  const fetchData = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const currentUserId = session?.user?.id;

      const table = feedType === 'products' ? 'products' : 'apartments';

      let query = supabase
        .from(table)
        .select('*, profiles(email, display_name, study_field)')
        .order('created_at', { ascending: false });

      if (currentUserId) {
        query = query.neq('user_id', currentUserId);
      }

      const { data, error } = await query;

      if (error) {
        throw error;
      }

      if (feedType === 'products') {
        setProducts((data as Product[]) ?? []);
      } else {
        setApartments((data as Apartment[]) ?? []);
      }
    } catch (e: any) {
      console.error('Fetch error:', e.message);
      Alert.alert('Error', 'No se pudieron cargar los datos. Revisa tu conexión.');
    }
  }, [feedType]);

  const fetchLikes = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setLikedIds(new Set());
        return;
      }

      const type = feedType === 'products' ? 'product' : 'apartment';
      const { data, error } = await supabase
        .from('likes')
        .select('item_id')
        .eq('user_id', session.user.id)
        .eq('item_type', type);

      if (error) throw error;

      if (data) {
        setLikedIds(new Set(data.map((l) => l.item_id)));
      }
    } catch (e: any) {
      console.error('Error fetching likes:', e.message);
    }
  }, [feedType]);

  useEffect(() => {
    fetchData();
    fetchLikes();
  }, [fetchData, fetchLikes]);

  // Auto-disable map view when switching to products
  useEffect(() => {
    if (feedType === 'products' && isMapView) {
      setIsMapView(false);
    }
    if (feedType === 'apartments') {
      (async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          checkApartmentHunterAchievement(session.user.id);
        }
      })();
    }
  }, [feedType, isMapView]);

  async function onRefresh() {
    setRefreshing(true);
    await Promise.all([fetchData(), fetchLikes()]);
    setRefreshing(false);
  }

  async function toggleLike(itemId: string) {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        Alert.alert('Inicia sesión', 'Debes estar conectado para dar me gusta.');
        return;
      }

      const itemType = feedType === 'products' ? 'product' : 'apartment';
      const isLiked = likedIds.has(itemId);

      if (isLiked) {
        const { error } = await supabase
          .from('likes')
          .delete()
          .eq('user_id', session.user.id)
          .eq('item_id', itemId)
          .eq('item_type', itemType);

        if (error) throw error;

        setLikedIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      } else {
        const { error } = await supabase.from('likes').insert({
          user_id: session.user.id,
          item_id: itemId,
          item_type: itemType,
        });

        if (error) throw error;

        setLikedIds((prev) => new Set(prev).add(itemId));
      }
    } catch (e: any) {
      console.error('Error toggling like:', e.message);
      Alert.alert('Error', 'No se pudo procesar tu "me gusta".');
    }
  }

  // Filter + search + sort logic
  const filteredItems = useMemo(() => {
    const raw = feedType === 'products' ? products : apartments;
    let result = [...raw];

    // Text search
    if (searchText.trim()) {
      const q = searchText.toLowerCase().trim();
      result = result.filter((item) => {
        const titleMatch = item.title.toLowerCase().includes(q);
        const descMatch = item.description?.toLowerCase().includes(q) ?? false;
        const authorMatch =
          item.profiles?.display_name?.toLowerCase().includes(q) ||
          item.profiles?.email?.toLowerCase().includes(q);
        const locationMatch =
          feedType === 'apartments' && (item as Apartment).location?.toLowerCase().includes(q);
        return titleMatch || descMatch || authorMatch || locationMatch;
      });
    }

    // Price filters
    const min = minPrice ? parseFloat(minPrice) : null;
    const max = maxPrice ? parseFloat(maxPrice) : null;
    if (min !== null) {
      result = result.filter((item) => item.price != null && item.price >= min);
    }
    if (max !== null) {
      result = result.filter((item) => item.price != null && item.price <= max);
    }

    // Sort
    if (sortBy === 'price_asc') {
      result.sort((a, b) => (a.price ?? 0) - (b.price ?? 0));
    } else if (sortBy === 'price_desc') {
      result.sort((a, b) => (b.price ?? 0) - (a.price ?? 0));
    }

    // Study field filter
    if (studyFilters.length > 0) {
      result = result.filter((item) => {
        const field = (item.profiles as any)?.study_field;
        return field && studyFilters.includes(field);
      });
    }

    // Apartment specific filters
    if (feedType === 'apartments') {
      if (filterHasHeating) {
        result = result.filter((item) => (item as Apartment).has_heating);
      }
      if (filterHasElevator) {
        result = result.filter((item) => (item as Apartment).has_elevator);
      }
      if (filterAmenities.length > 0) {
        result = result.filter((item) => {
          const itemAmenities = (item as Apartment).amenities || [];
          return filterAmenities.every(a => itemAmenities.includes(a));
        });
      }
    }

    // Category filter
    if ((feedType === 'products' || feedType === 'apartments') && filterCategory) {
      result = result.filter((item) => (item as any).category === filterCategory);
    }

    return result;
  }, [feedType, products, apartments, searchText, minPrice, maxPrice, sortBy, studyFilters, filterHasHeating, filterHasElevator, filterAmenities, filterCategory]);

  const activeFilterCount = (minPrice ? 1 : 0) + (maxPrice ? 1 : 0) + (sortBy !== 'recent' ? 1 : 0) + (studyFilters.length > 0 ? 1 : 0) + (filterHasHeating ? 1 : 0) + (filterHasElevator ? 1 : 0) + (filterAmenities.length > 0 ? 1 : 0) + (filterCategory ? 1 : 0);

  function clearFilters() {
    setMinPrice('');
    setMaxPrice('');
    setSortBy('recent');
    setStudyFilters([]);
    setFilterHasHeating(false);
    setFilterHasElevator(false);
    setFilterAmenities([]);
    setFilterCategory(null);
    setShowFilters(false);
  }

  function renderItem({ item }: { item: FeedItem }) {
    const isLiked = likedIds.has(item.id);
    const itemType = feedType === 'products' ? 'product' : 'apartment';

    return (
      <TouchableOpacity
        style={[styles.card, { backgroundColor: colors.card }]}
        activeOpacity={0.85}
        onPress={() => {
          if (longPressedRef.current) {
            longPressedRef.current = false;
            return;
          }
          router.push({ pathname: '/listing/[id]', params: { id: item.id, type: itemType } });
        }}
        onLongPress={() => {
          longPressedRef.current = true;
          if (item.image_url) setPreviewUrl(item.image_url);
        }}
        onPressOut={() => {
          if (previewUrl) setPreviewUrl(null);
        }}
        delayLongPress={300}
      >
        {item.image_url ? (
          <Image source={{ uri: item.image_url }} style={styles.cardImage} />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <FontAwesome name={feedType === 'products' ? 'shopping-bag' : 'home'} size={32} color="#ccc" />
          </View>
        )}

        {/* Like button */}
        <TouchableOpacity
          style={styles.likeButton}
          onPress={(e) => { e.stopPropagation(); toggleLike(item.id); }}
        >
          <FontAwesome
            name={isLiked ? 'heart' : 'heart-o'}
            size={18}
            color={isLiked ? PRIMARY : '#999'}
          />
        </TouchableOpacity>

        <View style={[styles.cardBody, { backgroundColor: colors.card }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={2}>{item.title}</Text>
          {item.price != null && (
            <Text style={styles.cardPrice}>
              {item.price.toFixed(2).replace('.', ',')}€{feedType === 'apartments' ? '/mes' : ''}
            </Text>
          )}
          {feedType === 'apartments' && (item as Apartment).location && (
            <Text style={[styles.cardMeta, { color: colors.textSecondary }]} numberOfLines={1}>
              {(item as Apartment).location}
            </Text>
          )}
          <Text style={[styles.cardAuthor, { color: colors.textMuted }]} numberOfLines={1}>
            {item.profiles?.display_name || item.profiles?.email || 'Anónimo'}
          </Text>
        </View>
      </TouchableOpacity>
    );
  }

  function renderEmpty() {
    const hasFilters = searchText || minPrice || maxPrice || sortBy !== 'recent';
    return (
      <View style={styles.emptyState}>
        <FontAwesome name={hasFilters ? 'search' : 'inbox'} size={40} color={colors.textMuted} />
        <Text style={[styles.emptyText, { color: colors.text }]}>
          {hasFilters
            ? 'Sin resultados'
            : `No hay ${feedType === 'products' ? 'productos' : 'pisos'} publicados`}
        </Text>
        <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>
          {hasFilters ? 'Prueba con otros filtros o búsqueda' : '¡Sé el primero en publicar!'}
        </Text>
        {hasFilters && (
          <TouchableOpacity style={styles.clearFiltersBtn} onPress={() => { setSearchText(''); clearFilters(); }}>
            <Text style={styles.clearFiltersBtnText}>Limpiar filtros</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const { unreadNotifications } = useBadges();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScreenHeader
        title="SwapUDC"
        rightIcon={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <TouchableOpacity onPress={() => router.push('/notifications')} style={styles.headerHeart}>
              <FontAwesome name="bell" size={21} color="#fff" />
              {unreadNotifications > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={() => router.push('/liked')} style={styles.headerHeart}>
              <FontAwesome name="heart" size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        }
      />

      {/* Search & Categories Bar */}
      <View style={[styles.searchContainer, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {!searchActive ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              <TouchableOpacity
                style={[styles.miniChip, !filterCategory && styles.miniChipActive]}
                onPress={() => setFilterCategory(null)}
              >
                <Text style={[styles.miniChipText, !filterCategory && styles.miniChipTextActive]}>Todos</Text>
              </TouchableOpacity>
              {(feedType === 'products' ? PRODUCT_CATEGORIES : APARTMENT_CATEGORIES).map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.miniChip, filterCategory === cat && styles.miniChipActive]}
                  onPress={() => setFilterCategory(filterCategory === cat ? null : cat)}
                >
                  <Text style={[styles.miniChipText, filterCategory === cat && styles.miniChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={() => setSearchActive(true)} style={styles.searchIconBtn}>
              <FontAwesome name="search" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.searchInputWrap, { backgroundColor: colors.inputBg, borderColor: PRIMARY }]}>
            <FontAwesome name="search" size={14} color={PRIMARY} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder={feedType === 'products' ? '¿Qué buscas?' : 'Zona, edificio...'}
              placeholderTextColor={colors.placeholder}
              value={searchText}
              onChangeText={setSearchText}
              autoFocus
              returnKeyType="search"
            />
            <TouchableOpacity onPress={() => { setSearchActive(false); setSearchText(''); }} style={styles.searchClear}>
              <FontAwesome name="times-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        <View style={{ flexDirection: 'row', gap: 6 }}>
          {feedType === 'apartments' && (
            <TouchableOpacity
              style={[styles.filterToggle, isMapView && styles.filterToggleActive]}
              onPress={() => setIsMapView(!isMapView)}
            >
              <FontAwesome name="map" size={16} color={isMapView ? '#fff' : '#666'} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[styles.filterToggle, showFilters && styles.filterToggleActive]}
            onPress={() => setShowFilters(!showFilters)}
          >
            <FontAwesome name="sliders" size={16} color={showFilters ? '#fff' : '#666'} />
            {activeFilterCount > 0 && (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Filter panel */}
      {showFilters && (
        <View style={{ maxHeight: 400, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <ScrollView
            style={[styles.filterPanel, { backgroundColor: colors.card }]}
            contentContainerStyle={{ paddingBottom: 20 }}
            showsVerticalScrollIndicator={true}
          >
            {/* Sort */}
            <Text style={[styles.filterLabel, { color: colors.text }]}>Ordenar por</Text>
            <View style={styles.filterChipsRow}>
              {([
                { key: 'recent' as SortOption, label: 'Recientes' },
                { key: 'price_asc' as SortOption, label: 'Menor precio' },
                { key: 'price_desc' as SortOption, label: 'Mayor precio' },
              ]).map((opt) => (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.filterChip, sortBy === opt.key && styles.filterChipActive]}
                  onPress={() => setSortBy(opt.key)}
                >
                  <Text style={[styles.filterChipText, sortBy === opt.key && styles.filterChipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Price range */}
            <Text style={[styles.filterLabel, { color: colors.text }]}>Rango de precio (€)</Text>
            <View style={styles.priceRangeRow}>
              <TextInput
                style={[styles.priceInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.inputBorder }]}
                placeholder="Mín"
                placeholderTextColor={colors.placeholder}
                keyboardType="numeric"
                value={minPrice}
                onChangeText={setMinPrice}
              />
              <Text style={[styles.priceSeparator, { color: colors.textSecondary }]}>—</Text>
              <TextInput
                style={[styles.priceInput, { backgroundColor: colors.inputBg, color: colors.text, borderColor: colors.inputBorder }]}
                placeholder="Máx"
                placeholderTextColor={colors.placeholder}
                keyboardType="numeric"
                value={maxPrice}
                onChangeText={setMaxPrice}
              />
            </View>

            {/* Study field */}
            <Text style={[styles.filterLabel, { color: colors.text }]}>Carreras del vendedor</Text>
            <View style={styles.filterChipsRow}>
              <TouchableOpacity
                style={[styles.filterChip, { backgroundColor: colors.inputBg, borderColor: colors.border }, studyFilters.length === 0 && styles.filterChipActive]}
                onPress={() => setStudyFilters([])}
              >
                <Text style={[styles.filterChipText, studyFilters.length === 0 && styles.filterChipTextActive]}>Todas</Text>
              </TouchableOpacity>
              {UDC_DEGREES.slice(0, 10).map((degree) => {
                const isSelected = studyFilters.includes(degree);
                return (
                  <TouchableOpacity
                    key={degree}
                    style={[styles.filterChip, { backgroundColor: colors.inputBg, borderColor: colors.border }, isSelected && styles.filterChipActive]}
                    onPress={() => {
                      setStudyFilters(prev =>
                        prev.includes(degree)
                          ? prev.filter(d => d !== degree)
                          : [...prev, degree]
                      );
                    }}
                  >
                    <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                      {degree}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Product Category Filter */}
            {feedType === 'products' && (
              <>
                <Text style={[styles.filterLabel, { color: colors.text }]}>Categoría</Text>
                <View style={styles.filterChipsRow}>
                  <TouchableOpacity
                    style={[styles.filterChip, !filterCategory && styles.filterChipActive]}
                    onPress={() => setFilterCategory(null)}
                  >
                    <Text style={[styles.filterChipText, !filterCategory && styles.filterChipTextActive]}>Todas</Text>
                  </TouchableOpacity>
                  {PRODUCT_CATEGORIES.map((cat) => (
                    <TouchableOpacity
                      key={cat}
                      style={[styles.filterChip, filterCategory === cat && styles.filterChipActive]}
                      onPress={() => setFilterCategory(filterCategory === cat ? null : cat)}
                    >
                      <Text style={[styles.filterChipText, filterCategory === cat && styles.filterChipTextActive]}>
                        {cat}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            {/* Apartment specific filters */}
            {feedType === 'apartments' && (
              <>
                <Text style={[styles.filterLabel, { color: colors.text }]}>Servicios y Equipamiento</Text>
                <View style={styles.filterChipsRow}>
                  <TouchableOpacity
                    style={[styles.filterChip, filterHasHeating && styles.filterChipActive]}
                    onPress={() => setFilterHasHeating(!filterHasHeating)}
                  >
                    <Text style={[styles.filterChipText, filterHasHeating && styles.filterChipTextActive]}>Calefacción</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.filterChip, filterHasElevator && styles.filterChipActive]}
                    onPress={() => setFilterHasElevator(!filterHasElevator)}
                  >
                    <Text style={[styles.filterChipText, filterHasElevator && styles.filterChipTextActive]}>Ascensor</Text>
                  </TouchableOpacity>
                </View>

                <Text style={[styles.filterLabel, { color: colors.text }]}>Electrodomésticos y otros</Text>
                <View style={styles.filterChipsRow}>
                  {AMENITY_OPTIONS.map((amenity) => {
                    const isSelected = filterAmenities.includes(amenity);
                    return (
                      <TouchableOpacity
                        key={amenity}
                        style={[styles.filterChip, isSelected && styles.filterChipActive]}
                        onPress={() => {
                          setFilterAmenities(prev =>
                            prev.includes(amenity)
                              ? prev.filter(a => a !== amenity)
                              : [...prev, amenity]
                          );
                        }}
                      >
                        <Text style={[styles.filterChipText, isSelected && styles.filterChipTextActive]}>
                          {amenity}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </>
            )}

            {/* Clear */}
            {activeFilterCount > 0 && (
              <TouchableOpacity style={styles.clearBtn} onPress={clearFilters}>
                <FontAwesome name="times" size={12} color={PRIMARY} />
                <Text style={styles.clearBtnText}>Limpiar filtros</Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      )}

      {/* Feed toggle */}
      <View style={[styles.toggleContainer, { backgroundColor: colors.inputBg }]}>
        <TouchableOpacity
          style={[styles.toggleButton, { backgroundColor: colors.border }, feedType === 'products' && styles.toggleActive]}
          onPress={() => setFeedType('products')}
        >
          <Text style={[styles.toggleText, { color: colors.textSecondary }, feedType === 'products' && styles.toggleTextActive]}>Productos</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.toggleButton, { backgroundColor: colors.border }, feedType === 'apartments' && styles.toggleActive]}
          onPress={() => setFeedType('apartments')}
        >
          <Text style={[styles.toggleText, { color: colors.textSecondary }, feedType === 'apartments' && styles.toggleTextActive]}>Pisos</Text>
        </TouchableOpacity>
      </View>

      {/* Results count */}
      {
        (searchText || activeFilterCount > 0) && (
          <View style={[styles.resultsBar, { borderBottomColor: colors.border }]}>
            <Text style={[styles.resultsText, { color: colors.textSecondary }]}>
              {filteredItems.length} resultado{filteredItems.length !== 1 ? 's' : ''}
            </Text>
          </View>
        )
      }

      {
        isMapView ? (
          <View style={styles.mapContainer}>
            <MapView
              key={`map-${feedType}-${filteredItems.length}-${searchText}`}
              style={styles.map}
              initialRegion={{
                latitude: 43.3623, // A Coruña
                longitude: -8.4115,
                latitudeDelta: 0.1,
                longitudeDelta: 0.1,
              }}
            >
              {filteredItems.map((item) => {
                const apt = item as Apartment;
                if (!apt.latitude || !apt.longitude) return null;
                return (
                  <Marker
                    key={item.id}
                    coordinate={{ latitude: apt.latitude, longitude: apt.longitude }}
                    pinColor={PRIMARY}
                    title={item.title}
                    description={`${item.price}€`}
                  >
                    <Callout
                      tooltip
                      onPress={() => router.push({ pathname: '/listing/[id]', params: { id: item.id, type: feedType === 'products' ? 'product' : 'apartment' } })}
                    >
                      <View style={styles.callout}>
                        <Text style={styles.calloutTitle} numberOfLines={2}>{item.title}</Text>
                        <Text style={styles.calloutPrice}>{item.price}€</Text>
                        <View style={styles.calloutButton}>
                          <Text style={styles.calloutLink}>Ver detalles</Text>
                        </View>
                      </View>
                    </Callout>
                  </Marker>
                );
              })}
            </MapView>
          </View>
        ) : (
          <FlatList
            data={filteredItems}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            numColumns={2}
            columnWrapperStyle={styles.row}
            contentContainerStyle={filteredItems.length === 0 ? styles.emptyContent : styles.listContent}
            ListEmptyComponent={renderEmpty}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={PRIMARY} />}
          />
        )
      }

      {/* Peek preview overlay */}
      {
        previewUrl && (
          <View style={styles.peekOverlay} pointerEvents="none">
            <Image source={{ uri: previewUrl }} style={styles.peekImage} resizeMode="contain" />
          </View>
        )
      }
    </View >
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  headerHeart: {
    padding: 4,
  },

  // ── Search ──
  searchContainer: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  searchInputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: '#222',
    height: 40,
  },
  searchClear: {
    padding: 4,
  },
  searchIconBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  filterToggle: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterToggleActive: {
    backgroundColor: PRIMARY,
  },
  filterBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: PRIMARY,
    borderRadius: 8,
    width: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },

  // ── Filter Panel ──
  filterPanel: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  filterLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#555',
    marginBottom: 8,
    marginTop: 4,
  },
  filterChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
  },
  filterChipActive: {
    backgroundColor: PRIMARY,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  filterChipTextActive: {
    color: '#fff',
  },
  priceRangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  priceInput: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 40,
    fontSize: 15,
    color: '#222',
  },
  priceSeparator: {
    fontSize: 16,
    color: '#ccc',
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#FDF0F7',
    marginTop: 4,
  },
  clearBtnText: {
    fontSize: 13,
    color: PRIMARY,
    fontWeight: '600',
  },

  // ── Toggle ──
  toggleContainer: {
    flexDirection: 'row',
    padding: 12,
    gap: 10,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
  },
  toggleActive: {
    backgroundColor: PRIMARY,
  },
  toggleText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#888',
  },
  toggleTextActive: {
    color: '#fff',
  },

  // ── Results ──
  resultsBar: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#fafafa',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  resultsText: {
    fontSize: 13,
    color: '#999',
  },

  // ── List ──
  emptyContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  listContent: {
    padding: CARD_PADDING,
    paddingBottom: 30,
  },
  row: {
    justifyContent: 'space-between',
  },
  emptyState: {
    alignItems: 'center',
    gap: 6,
  },
  emptyText: {
    fontSize: 18,
    color: '#888',
    marginTop: 10,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#aaa',
    textAlign: 'center',
    marginBottom: 20,
  },
  categoryBarWrapper: {
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
    paddingVertical: 10,
  },
  categoryBarContent: {
    paddingHorizontal: 16,
    gap: 8,
  },
  miniChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#eee',
  },
  miniChipActive: {
    backgroundColor: PRIMARY,
    borderColor: PRIMARY,
  },
  miniChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#666',
  },
  miniChipTextActive: {
    color: '#fff',
  },
  clearFiltersBtn: {
    marginTop: 14,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: PRIMARY,
  },
  clearFiltersBtnText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },

  // ── Cards ──
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: CARD_GAP,
    width: CARD_WIDTH,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    overflow: 'hidden',
  },
  cardImage: {
    width: '100%',
    height: CARD_WIDTH,
    resizeMode: 'cover',
  },
  cardImagePlaceholder: {
    width: '100%',
    height: CARD_WIDTH,
    backgroundColor: '#f0f0f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderEmoji: {
    fontSize: 32,
  },
  likeButton: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 16,
    width: 32,
    height: 32,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  cardBody: {
    padding: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#222',
    marginBottom: 4,
  },
  cardPrice: {
    fontSize: 15,
    fontWeight: 'bold',
    color: PRIMARY,
    marginBottom: 2,
  },
  cardMeta: {
    fontSize: 11,
    color: '#777',
    marginBottom: 2,
  },
  cardAuthor: {
    fontSize: 11,
    color: '#aaa',
    marginTop: 4,
  },

  // ── Peek ──
  peekOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.9)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 999,
  },
  peekImage: {
    width: '90%',
    height: '70%',
    borderRadius: 12,
  },
  bellBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
    backgroundColor: '#FF3B30',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  bellBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  mapContainer: {
    flex: 1,
    overflow: 'hidden',
  },
  map: {
    width: '100%',
    height: '100%',
  },
  callout: {
    width: 160,
    backgroundColor: 'white',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#eee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  calloutTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#222',
    marginBottom: 4,
  },
  calloutPrice: {
    fontSize: 14,
    color: PRIMARY,
    fontWeight: '700',
    marginBottom: 8,
  },
  calloutButton: {
    backgroundColor: PRIMARY + '15',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 6,
    alignItems: 'center',
  },
  calloutLink: {
    fontSize: 12,
    color: PRIMARY,
    fontWeight: '600',
  },
});
