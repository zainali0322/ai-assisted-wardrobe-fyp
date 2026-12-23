import { getSupabase } from '../lib/supabase';

export interface WardrobeItem {
  id: string;
  user_id: string;
  name?: string | null;
  category?: string | null;
  color?: string | null;
  image_url?: string | null;
  wear_count?: number | null;
  last_worn_at?: string | null;
  created_at?: string | null;
}

export async function getUserTodaysPicks(
  userId: string,
  limit = 6
): Promise<WardrobeItem[]> {
  if (!userId) return [];

  const { data, error } = await getSupabase()
    .from('garments')
    .select('id, user_id, category, colors, image_url, last_worn_at, created_at')
    .eq('user_id', userId)
    .order('last_worn_at', { ascending: true, nullsFirst: true })
    .limit(limit);

  if (error) {
    console.error('Failed to load user Today Picks:', error.message);
    return [];
  }

  return (data ?? []) as WardrobeItem[];
}
