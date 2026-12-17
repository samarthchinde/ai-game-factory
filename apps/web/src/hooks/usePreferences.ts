import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'dark' | 'light' | 'system';
export type DensityPreference = 'comfortable' | 'compact';
export type ReducedMotionPreference = 'auto' | 'on' | 'off';

function readStorage(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

export function resolveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'light' || pref === 'dark') return pref;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return 'dark';
}

export function usePreferences() {
  const [themePref, setThemePrefState] = useState<ThemePreference>(() => {
    const saved = readStorage('gf_theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    return 'dark';
  });

  const [density, setDensityState] = useState<DensityPreference>(() => {
    const saved = readStorage('gf_density');
    return saved === 'compact' ? 'compact' : 'comfortable';
  });

  const [reducedMotion, setReducedMotionState] = useState<ReducedMotionPreference>(() => {
    const saved = readStorage('gf_reduced_motion');
    if (saved === 'on' || saved === 'off' || saved === 'auto') return saved;
    return 'auto';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'dark' | 'light'>(() =>
    resolveTheme(themePref),
  );

  useEffect(() => {
    const apply = () => {
      const next = resolveTheme(themePref);
      setResolvedTheme(next);
      document.documentElement.setAttribute('data-theme', next);
    };
    apply();

    if (themePref === 'system' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mq = window.matchMedia('(prefers-color-scheme: light)');
      mq.addEventListener?.('change', apply);
      return () => mq.removeEventListener?.('change', apply);
    }
    return undefined;
  }, [themePref]);

  useEffect(() => {
    document.documentElement.setAttribute('data-density', density);
  }, [density]);

  useEffect(() => {
    if (reducedMotion === 'on') {
      document.documentElement.setAttribute('data-reduced-motion', 'true');
    } else {
      document.documentElement.removeAttribute('data-reduced-motion');
    }
  }, [reducedMotion]);

  const setThemePref = useCallback((next: ThemePreference) => {
    setThemePrefState(next);
    writeStorage('gf_theme', next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemePreference = resolvedTheme === 'dark' ? 'light' : 'dark';
    setThemePref(next);
  }, [resolvedTheme, setThemePref]);

  const setDensity = useCallback((next: DensityPreference) => {
    setDensityState(next);
    writeStorage('gf_density', next);
  }, []);

  const setReducedMotion = useCallback((next: ReducedMotionPreference) => {
    setReducedMotionState(next);
    writeStorage('gf_reduced_motion', next);
  }, []);

  return {
    themePref,
    resolvedTheme,
    setThemePref,
    toggleTheme,
    density,
    setDensity,
    reducedMotion,
    setReducedMotion,
  };
}
