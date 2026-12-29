import { useEffect, useState } from 'react';

export type SeasonalThemeMode = 'cafe' | 'christmas' | 'off';

const SNOW_STORAGE_KEY = 'bear_cafe_xmas_snow_enabled';
const snowListeners = new Set<(enabled: boolean) => void>();

/**
 * Christmas theme is now OFF by default (switched to permanent Bear Café Doodle theme).
 * Set VITE_SEASONAL_THEME="christmas" if you ever want to re-enable Christmas mode.
 */
export function isChristmasThemeActive(): boolean {
  const rawMode = (import.meta.env.VITE_SEASONAL_THEME || 'cafe')
    .toString()
    .trim()
    .toLowerCase() as SeasonalThemeMode;

  return rawMode === 'christmas';
}

/**
 * Permanent Bear Café Doodle theme (active whenever Christmas override is not enabled).
 */
export function isCafeDoodleThemeActive(): boolean {
  const rawMode = (import.meta.env.VITE_SEASONAL_THEME || 'cafe')
    .toString()
    .trim()
    .toLowerCase() as SeasonalThemeMode;

  return rawMode !== 'christmas' && rawMode !== 'off';
}

export function getSnowEnabled(): boolean {
  try {
    const stored = window.localStorage.getItem(SNOW_STORAGE_KEY);
    if (stored === 'false') return false;
    return true;
  } catch {
    return true;
  }
}

export function setSnowEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SNOW_STORAGE_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
  snowListeners.forEach((fn) => fn(enabled));
}

export function useChristmasTheme(): boolean {
  return isChristmasThemeActive();
}

export function useCafeDoodleTheme(): boolean {
  return isCafeDoodleThemeActive();
}

export function useChristmasSnow(): [boolean, (enabled: boolean) => void] {
  const [enabled, setEnabledState] = useState<boolean>(() => getSnowEnabled());

  useEffect(() => {
    const handler = (next: boolean) => setEnabledState(next);
    snowListeners.add(handler);
    return () => {
      snowListeners.delete(handler);
    };
  }, []);

  return [enabled, setSnowEnabled];
}
