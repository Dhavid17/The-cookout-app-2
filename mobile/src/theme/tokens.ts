/**
 * The Cookout App — design tokens.
 * Brand: the original Cookout logo's pink→coral gradient (grill in a map pin), Big Shoulders Black for
 * display and numbers, Archivo for everything else. Calm white (light) or warm night (dark) surfaces with one Cookout pink.
 */
export const palette = {
  paper: '#FFFFFF',
  paperDeep: '#F7F3F1',
  cream: '#FFFFFF',
  charcoal: '#170E11',
  smoke: '#1D1619',
  ash: '#6A5F63',
  ember: '#D6286F', // Cookout pink: white text passes contrast on it
  emberDeep: '#A51C55',
  coral: '#FF5C46',
  burgundy: '#720000', // deep brand red from the Figma design system

  mustard: '#E9B44C',
  collard: '#3F5E3F',
  sky: '#2F5D7C',
  plum: '#6B2E4A',
  white: '#FFFFFF',
  black: '#000000',
};

export type ThemeColors = {
  bg: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  muted: string;
  line: string;
  accent: string;
  accentInk: string;
  /** Second stop of the brand gradient (pink → coral). */
  accentEnd: string;
  accent2: string;
  success: string;
  danger: string;
  overlay: string;
  tabBar: string;
};

export const light: ThemeColors = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceAlt: '#F7F3F1',
  ink: palette.charcoal,
  muted: palette.ash,
  line: '#EEE7E4',
  accent: palette.ember,
  accentInk: '#FFFFFF',
  accentEnd: '#F2508F',
  accent2: palette.mustard,
  success: '#2E7D4F',
  danger: '#C2321B',
  overlay: 'rgba(23,14,17,0.5)',
  tabBar: '#FFFFFF',
};

export const dark: ThemeColors = {
  bg: '#110C0E',
  surface: '#1D1619',
  surfaceAlt: '#271E22',
  ink: '#F7EFF2',
  muted: '#B3A4AA',
  line: '#2E2529',
  accent: '#FF4F93',
  accentInk: '#1A0A10',
  accentEnd: '#FF7AAE',
  accent2: palette.mustard,
  success: '#6FCF97',
  danger: '#F06A50',
  overlay: 'rgba(0,0,0,0.65)',
  tabBar: '#110C0E',
};

export const fonts = {
  display: 'BigShoulders_900Black', // condensed poster type, from the original app
  displayBold: 'Archivo_800ExtraBold', // headings, from the original app
  displayMedium: 'Archivo_800ExtraBold',
  body: 'Archivo_400Regular',
  bodyMedium: 'Archivo_500Medium',
  bodySemi: 'Archivo_600SemiBold',
  bodyBold: 'Archivo_700Bold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };
export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

/** Flyer palettes: each event gets one so Discover reads like a telephone pole of gig posters. */
export const flyerPalettes = [
  { bg: '#F5267F', ink: '#FFF4F8', accent: '#FF5C46' },
  { bg: '#F0A928', ink: '#1B1410', accent: '#B83A1C' },
  { bg: '#3F5E3F', ink: '#F4ECDF', accent: '#F0A928' },
  { bg: '#1B1410', ink: '#F4ECDF', accent: '#F5267F' },
  { bg: '#2F5D7C', ink: '#FFF4E2', accent: '#F0A928' },
  { bg: '#6B2E4A', ink: '#FCE7D6', accent: '#F0A928' },
  { bg: '#F4ECDF', ink: '#1B1410', accent: '#F5267F' },
  { bg: '#FF5C46', ink: '#FFF6EE', accent: '#1B1410' },
] as const;

export type FlyerMotif = 'sun' | 'flame' | 'stripes' | 'dots' | 'wave' | 'checker';
