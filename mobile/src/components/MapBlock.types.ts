import type Ionicons from '@expo/vector-icons/Ionicons';

export type LatLng = { lat: number; lng: number };
export type MapMarker = LatLng & { id: string; title?: string; color?: string; icon?: keyof typeof Ionicons.glyphMap };
export type MapBlockProps = {
  center: LatLng;
  markers?: MapMarker[];
  height?: number;
  radius?: number;
  interactive?: boolean;
  zoom?: number;
  /** When set, shows a draggable pin (tap the map to move it). */
  pin?: LatLng;
  onPinChange?: (p: LatLng) => void;
  onMarkerPress?: (id: string) => void;
};
