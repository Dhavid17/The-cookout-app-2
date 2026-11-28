import React, { useEffect, useRef } from 'react';
import { Platform, View, Text } from 'react-native';
import Constants from 'expo-constants';
import MapView, { Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@/theme/tokens';
import type { MapBlockProps } from './MapBlock.types';
import { MapStylised } from './MapStylised';

/**
 * Google Maps on Android needs an API key in the build (GOOGLE_MAPS_API_KEY secret). Without one, creating a native
 * map crashes the app, so those builds show the stylised map instead. iOS uses Apple Maps and needs no key.
 */
const ANDROID_HAS_KEY = !!(Constants.expoConfig?.android?.config?.googleMaps?.apiKey);
const NATIVE_MAP_OK = Platform.OS !== 'android' || ANDROID_HAS_KEY;

export function MapBlock(props: MapBlockProps) {
  return NATIVE_MAP_OK ? <NativeMap {...props} /> : <MapStylised {...props} />;
}

function NativeMap({ center, markers = [], height = 220, radius = 20, interactive = true, pin, onPinChange, onMarkerPress, zoom = 0.03 }: MapBlockProps) {
  const ref = useRef<MapView>(null);
  useEffect(() => {
    ref.current?.animateToRegion({ latitude: center.lat, longitude: center.lng, latitudeDelta: zoom, longitudeDelta: zoom }, 500);
  }, [center.lat, center.lng, zoom]);
  return (
    <View style={{ height, borderRadius: radius, overflow: 'hidden' }}>
      <MapView
        ref={ref}
        provider={PROVIDER_DEFAULT}
        style={{ flex: 1 }}
        initialRegion={{ latitude: center.lat, longitude: center.lng, latitudeDelta: zoom, longitudeDelta: zoom }}
        scrollEnabled={interactive}
        zoomEnabled={interactive}
        pitchEnabled={interactive}
        rotateEnabled={false}
        showsUserLocation
        onPress={pin ? (e) => onPinChange?.({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude }) : undefined}
      >
        {markers.map((m) => (
          <Marker key={m.id} coordinate={{ latitude: m.lat, longitude: m.lng }} onPress={() => onMarkerPress?.(m.id)} tracksViewChanges={false}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ backgroundColor: m.color ?? '#F5267F', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 2, borderColor: '#FFF9F0' }}>
                <Ionicons name={m.icon ?? 'flame'} size={13} color="#FFF9F0" />
                {!!m.title && <Text style={{ color: '#FFF9F0', fontFamily: fonts.bodySemi, fontSize: 12 }} numberOfLines={1}>{m.title}</Text>}
              </View>
              <View style={{ width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: m.color ?? '#F5267F' }} />
            </View>
          </Marker>
        ))}
        {pin && (
          <Marker draggable coordinate={{ latitude: pin.lat, longitude: pin.lng }} onDragEnd={(e) => onPinChange?.({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude })} pinColor="#F5267F" />
        )}
      </MapView>
    </View>
  );
}
