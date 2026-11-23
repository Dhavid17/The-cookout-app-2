/**
 * The Cookout App — design tokens.
 * Brand: the original Cookout logo's pink→coral gradient (grill in a map pin), Big Shoulders Black + Archivo
 * ExtraBold display type. Supporting colours from the backyard: butcher paper, charcoal, mustard, collard green.
 */
export const palette = {
  paper: '#F4ECDF',
  paperDeep: '#EADFCC',
  cream: '#FFF9F0',
  charcoal: '#1B1410',
  smoke: '#2A211B',
  ash: '#6E6157',
  ember: '#F5267F', // brand pink
  emberDeep: '#C9105F',
  coral: '#FF5C46', // brand orange

  mustard: '#F0A928',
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
  bg: palette.paper,
  surface: palette.cream,
  surfaceAlt: palette.paperDeep,
  ink: palette.charcoal,
  muted: palette.ash,
  line: '#E0D3BF',
  accent: palette.ember,
  accentInk: palette.cream,
  accentEnd: palette.coral,
  accent2: palette.mustard,
  success: palette.collard,
  danger: '#C2321B',
  overlay: 'rgba(27,20,16,0.55)',
  tabBar: palette.charcoal,
};

export const dark: ThemeColors = {
  bg: '#110D0A',
  surface: '#1C1612',
  surfaceAlt: '#271F19',
  ink: '#F6EEE2',
  muted: '#A6978A',
  line: '#30261F',
  accent: '#FF3D8F',
  accentInk: '#1B1410',
  accentEnd: '#FF6B55',
  accent2: palette.mustard,
  success: '#7FA36F',
  danger: '#F06A50',
  overlay: 'rgba(0,0,0,0.65)',
  tabBar: '#000000',
};

export const fonts = {
  display: 'BigShoulders_900Black', // condensed poster type, from the original app
  displayBold: 'Archivo_800ExtraBold', // headings, from the original app
  displayMedium: 'Archivo_800ExtraBold',
  body: 'Poppins_400Regular',
  bodyMedium: 'Poppins_500Medium',
  bodySemi: 'Poppins_600SemiBold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 };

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
