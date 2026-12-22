import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { HomeScreen } from '../../screens/HomeScreen';
import { ClosetItem } from '../../utils/outfitCombiner';

const INITIAL_ITEMS: ClosetItem[] = [
  { id: '1', title: 'Charcoal Overshirt', category: 'layer', color: 'black', imageUrl: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=600', daysSinceWorn: 52 },
  { id: '2', title: 'Crisp Tee', category: 'top', color: 'white', imageUrl: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600', daysSinceWorn: 8 },
  { id: '3', title: 'Straight Denim', category: 'bottom', color: 'denim', imageUrl: 'https://images.unsplash.com/photo-1542272604-787c3835535d?w=600', daysSinceWorn: 14 },
  { id: '4', title: 'Suede Jacket', category: 'layer', color: 'brown', imageUrl: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=600', daysSinceWorn: 60 },
  { id: '5', title: 'Stone Chinos', category: 'bottom', color: 'beige', imageUrl: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?w=600', daysSinceWorn: 21 },
];

export default function HomeRoute() {
  const router = useRouter();
  const [items, setItems] = useState<ClosetItem[]>(INITIAL_ITEMS);
  const [thinking, setThinking] = useState(false);

  const handleScanAndAdd = () => {
    setThinking(true);
    setTimeout(() => {
      const nextId = String(items.length + 1);
      setItems((prev) => [
        ...prev,
        {
          id: nextId,
          title: `Scanned Layer #${nextId}`,
          category: 'top',
          color: 'black',
          imageUrl: 'https://images.unsplash.com/photo-1503341504253-dff4815485f1?w=600',
          daysSinceWorn: 1,
        },
      ]);
      setThinking(false);
    }, 1200);
  };

  return (
    <HomeScreen
      userName="Zain"
      gender="male"
      items={items}
      isStylistThinking={thinking}
      onScanAndAdd={handleScanAndAdd}
      onOpenSeeAll={() => router.push('/(tabs)/wardrobe')}
      onSelectCombo={() => router.push('/(tabs)/ask')}
    />
  );
}
