// Thin line icons everywhere. Keeps the Ionicons names used across the app.
import { Feather, Ionicons as Base } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

const MAP: Record<string, ComponentProps<typeof Feather>['name']> = {
  home: 'home', 'lock-closed': 'lock', grid: 'grid', add: 'plus', sparkles: 'star', person: 'user',
  body: 'user-check', calendar: 'calendar', camera: 'camera', images: 'image',
  'chevron-forward': 'chevron-right', 'chevron-up': 'chevron-up', 'chevron-down': 'chevron-down',
  'chevron-back': 'chevron-left', 'arrow-up': 'arrow-up', 'arrow-back': 'arrow-left',
  refresh: 'refresh-cw', resize: 'maximize-2', water: 'droplet', close: 'x',
  checkmark: 'check', 'checkmark-circle': 'check-circle', location: 'map-pin',
  'log-out': 'log-out', trash: 'trash-2', heart: 'heart', search: 'search',
  share: 'share', download: 'download', sunny: 'sun', cloud: 'cloud', rainy: 'cloud-rain',
  thunderstorm: 'cloud-lightning',
};

export function Ionicons(props: ComponentProps<typeof Base>) {
  const icon = MAP[String(props.name).replace(/-(outline|sharp)$/, '')];
  return icon ? <Feather {...(props as any)} name={icon} /> : <Base {...props} />;
}
