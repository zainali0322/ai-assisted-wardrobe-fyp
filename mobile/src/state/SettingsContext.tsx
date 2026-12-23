// Small app settings that must survive restarts: weather city and style/gender preference.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

const CITY_KEY = 'city';
const GENDER_KEY = 'gender_pref';
const DEFAULT_CITY = 'Lahore';

export type GenderPref = 'male' | 'female' | 'modest' | 'all';

type SettingsState = {
  city: string;
  setCity: (city: string) => void;
  gender: GenderPref;
  setGender: (gender: GenderPref) => void;
};

const SettingsContext = createContext<SettingsState | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [city, setCityState] = useState(DEFAULT_CITY);
  const [gender, setGenderState] = useState<GenderPref>('all');

  useEffect(() => {
    AsyncStorage.multiGet([CITY_KEY, GENDER_KEY])
      .then((entries) => {
        const map = Object.fromEntries(entries);
        if (map[CITY_KEY]) setCityState(map[CITY_KEY]);
        if (map[GENDER_KEY]) setGenderState(map[GENDER_KEY] as GenderPref);
      })
      .catch(() => {
        // keep defaults
      });
  }, []);

  const setCity = useCallback((next: string) => {
    setCityState(next);
    AsyncStorage.setItem(CITY_KEY, next).catch(() => {});
  }, []);

  const setGender = useCallback((next: GenderPref) => {
    setGenderState(next);
    AsyncStorage.setItem(GENDER_KEY, next).catch(() => {});
  }, []);

  const value = useMemo(() => ({ city, setCity, gender, setGender }), [city, setCity, gender, setGender]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
