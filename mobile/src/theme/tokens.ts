/**
 * The Cookout App — design tokens.
 * Palette is drawn from the backyard: butcher paper, charcoal, ember, mustard, collard green.
 */
export const palette = {
  paper: '#F4ECDF',
  paperDeep: '#EADFCC',
  cream: '#FFF9F0',
  charcoal: '#1B1410',
  smoke: '#2A211B',
  ash: '#6E6157',
  ember: '#E04E2B',
  emberDeep: '#B83A1C',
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
  accent: '#F0603B',
  accentInk: '#1B1410',
  accent2: palette.mustard,
  success: '#7FA36F',
  danger: '#F06A50',
  overlay: 'rgba(0,0,0,0.65)',
  tabBar: '#000000',
};

export const fonts = {
  display: 'BricolageGrotesque_800ExtraBold',
  displayBold: 'BricolageGrotesque_700Bold',
  displayMedium: 'BricolageGrotesque_500Medium',
  body: 'Poppins_400Regular',
  bodyMedium: 'Poppins_500Medium',
  bodySemi: 'Poppins_600SemiBold',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28, xxxl: 40 };
export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 };

/** Flyer palettes: each event gets one so Discover reads like a telephone pole of gig posters. */
export const flyerPalettes = [
  { bg: '#E04E2B', ink: '#FFF4E2', accent: '#1B1410' },
  { bg: '#F0A928', ink: '#1B1410', accent: '#B83A1C' },
  { bg: '#3F5E3F', ink: '#F4ECDF', accent: '#F0A928' },
  { bg: '#1B1410', ink: '#F4ECDF', accent: '#E04E2B' },
  { bg: '#2F5D7C', ink: '#FFF4E2', accent: '#F0A928' },
  { bg: '#6B2E4A', ink: '#FCE7D6', accent: '#F0A928' },
  { bg: '#F4ECDF', ink: '#1B1410', accent: '#E04E2B' },
] as const;

export type FlyerMotif = 'sun' | 'flame' | 'stripes' | 'dots' | 'wave' | 'checker';
