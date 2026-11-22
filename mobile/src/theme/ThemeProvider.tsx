import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { dark, light, type ThemeColors } from './tokens';
import { useApp } from '@/store/app';

type Ctx = { c: ThemeColors; isDark: boolean };
const ThemeCtx = createContext<Ctx>({ c: light, isDark: false });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const pref = useApp((s) => s.themePref);
  const isDark = pref === 'system' ? system === 'dark' : pref === 'dark';
  const value = useMemo(() => ({ c: isDark ? dark : light, isDark }), [isDark]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}

export const useTheme = () => useContext(ThemeCtx);
