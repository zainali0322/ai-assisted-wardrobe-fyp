// The user's wardrobe, loaded once and shared by every screen (Wardrobe, Add, Ask, Outfits).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { addGarment, addGarmentsSmart, deleteGarment, getGarments, updateGarment } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import type { Garment } from '@/types';

type GarmentsState = {
  garments: Garment[];
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  add: (photoUri: string) => Promise<Garment>;
  addSmart: (photoUri: string) => Promise<Garment[]>;
  update: (id: string, patch: Partial<Garment>) => Promise<Garment>;
  remove: (id: string) => Promise<void>;
};

const GarmentsContext = createContext<GarmentsState | null>(null);
const NONE: Garment[] = [];

export function GarmentsProvider({ children }: { children: ReactNode }) {
  const { signedIn, userId } = useAuth();
  // The list is stored together with the user it belongs to, so another account never sees it.
  const [data, setData] = useState<{ userId: string; items: Garment[] } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const mine = data !== null && data.userId === userId;
  const garments = mine ? data.items : NONE;
  const loading = refreshing || (signedIn && !mine && error === '');

  // Load the wardrobe when someone signs in (or a different user signs in).
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    getGarments()
      .then((items) => {
        if (cancelled) return;
        setData({ userId, items });
        setError('');
      })
      .catch(() => {
        if (!cancelled) setError('Could not load your wardrobe. Pull down to try again (the server may be waking up).');
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, userId]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setData({ userId, items: await getGarments() });
      setError('');
    } catch {
      setError('Could not load your wardrobe. Pull down to try again (the server may be waking up).');
    } finally {
      setRefreshing(false);
    }
  }, [userId]);

  const change = useCallback(
    (fn: (items: Garment[]) => Garment[]) =>
      setData((prev) => ({ userId, items: fn(prev !== null && prev.userId === userId ? prev.items : []) })),
    [userId],
  );

  const add = useCallback(
    async (photoUri: string) => {
      const g = await addGarment(photoUri);
      change((items) => [g, ...items]);
      return g;
    },
    [change],
  );

  const addSmart = useCallback(
    async (photoUri: string) => {
      const list = await addGarmentsSmart(photoUri);
      if (list.length > 0) {
        change((items) => [...list, ...items]);
      }
      return list;
    },
    [change],
  );

  const update = useCallback(
    async (id: string, patch: Partial<Garment>) => {
      const g = await updateGarment(id, patch);
      change((items) => items.map((x) => (x.id === id ? g : x)));
      return g;
    },
    [change],
  );

  const remove = useCallback(
    async (id: string) => {
      await deleteGarment(id);
      change((items) => items.filter((x) => x.id !== id));
    },
    [change],
  );

  const value = useMemo(
    () => ({ garments, loading, error, refresh, add, addSmart, update, remove }),
    [garments, loading, error, refresh, add, addSmart, update, remove],
  );
  return <GarmentsContext.Provider value={value}>{children}</GarmentsContext.Provider>;
}

export function useGarments(): GarmentsState {
  const ctx = useContext(GarmentsContext);
  if (!ctx) throw new Error('useGarments must be used inside GarmentsProvider');
  return ctx;
}
