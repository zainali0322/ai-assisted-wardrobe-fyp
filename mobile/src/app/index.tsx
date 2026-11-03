// The app opens on the Wardrobe tab.
// Onboarding will redirect here after the user finishes or skips it.

import { Redirect } from 'expo-router';

export default function IndexScreen() {
  return <Redirect href="/wardrobe" />;
}
