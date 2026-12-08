import { useEffect, useState } from 'react';

export type SeasonalThemeMode = 'auto' | 'christmas' | 'off';

const SNOW_STORAGE_KEY = 'bear_cafe_xmas_snow_enabled';
const snowListeners = new Set<(enabled: boolean) => void>();

/**
 * Determine whether the temporary Christmas theme is active.
 * Controlled by VITE_SEASONAL_THEME ("auto" | "christmas" | "off").
 * Default "auto" enables automatically from Dec 1 through Jan 5 (Asia/Bangkok).
 */
export function isChristmasThemeActive(now: Date = new Date()): boolean {
  const rawMode = (import.meta.env.VITE_SEASONAL_THEME || 'auto')
    .toString()
    .trim()
    .toLowerCase() as SeasonalThemeMode;

  if (rawMode === 'off') return false;
  if (rawMode === 'christmas') return true;

  try {
    const bkkParts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Bangkok',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(now);

    const month = Number(bkkParts.find((p) => p.type === 'month')?.value || 0);
    const day = Number(bkkParts.find((p) => p.type === 'day')?.value || 0);

    return (month === 12 && day >= 1) || (month === 1 && day <= 5);
  } catch {
    const month = now.getMonth() + 1;
    const day = now.getDate();
    return (month === 12 && day >= 1) || (month === 1 && day <= 5);
  }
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
