// Small app settings that must survive restarts. Right now: the city used for the weather.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const CITY_KEY = 'city';
const DEFAULT_CITY = 'Lahore';

type SettingsState = { city: string; setCity: (city: string) => void };

const SettingsContext = createContext<SettingsState | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState(DEFAULT_CITY);

  useEffect(() => {
    AsyncStorage.getItem(CITY_KEY)
      .then((saved) => {
        if (saved) setCityState(saved);
      })
      .catch(() => {
        // keep the default city
      });
  }, []);

  const setCity = useCallback((next: string) => {
    setCityState(next);
    AsyncStorage.setItem(CITY_KEY, next).catch(() => {
      // not saved, still works for this session
    });
  }, []);

  const value = useMemo(() => ({ city, setCity }), [city, setCity]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
