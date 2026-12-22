// Home tab: live weather (supports city, lat,lon, Google Maps URLs) and quick actions.
import { useRouter, type Href } from 'expo-router';

import { Screen } from '@/components/Screen';
import { API_BASE_URL } from '@/config';
import HomeScreen from '@/screens/HomeScreen';
import { useGarments } from '@/state/GarmentsContext';
import { useSettings } from '@/state/SettingsContext';

export default function HomeTab() {
  const router = useRouter();
  const { garments, refresh } = useGarments();
  const { city, setCity } = useSettings();

  return (
    <Screen padded={false}>
      <HomeScreen
        apiBaseUrl={API_BASE_URL}
        initialLocation={city}
        garmentCount={garments.length}
        garments={garments}
        onLocationChange={setCity}
        onRefresh={refresh}
        onNavigate={(route) => {
          if (route === 'Ask') router.push('/ask');
          else if (route === 'Add') router.push('/add');
          else if (route === 'Wardrobe') router.push('/wardrobe');
          else if (route === 'Outfits') router.push('/outfits');
          else if (route === 'Profile') router.push('/profile');
          else if (route === 'Measurements') router.push('/measurements' as Href);
          else if (route === 'TryOn') router.push('/try-on' as Href);
          else if (route === 'Planner') router.push('/planner' as Href);
        }}
      />
    </Screen>
  );
}