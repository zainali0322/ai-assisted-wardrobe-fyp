cat << 'EOF' > /mnt/d/fyp-recommendation-app/mobile/src/utils/todaysPicks.ts
import { supabase } from '../lib/supabase'; // adjust if your client is at ../services/supabase or ../config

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

  const { data, error } = await supabase
    .from('clothes') // change if your table is named wardrobe_items
    .select('id, user_id, name, category, color, image_url, wear_count, last_worn_at, created_at')
    .eq('user_id', userId)
    .order('last_worn_at', { ascending: true, nullsFirst: true })
    .limit(limit);

  if (error) {
    console.error('Failed to load user Today Picks:', error.message);
    return [];
  }

  return data ?? [];
}
EOF
