import React from 'react';
import {
  Home,
  Shirt,
  Plus,
  Sparkles,
  User,
  Camera,
  Calendar,
  Search,
  Bell,
  Settings,
  Sun,
  AlertFlame,
  TrendingUp,
  ChevronRight,
  Check,
  Wand2,
  Languages,
  ShieldCheck,
  Layers,
} from 'lucide-react-native';
import { tokens } from '../../theme/tokens';

export type AppIconName =
  | 'home'
  | 'closet'
  | 'plus'
  | 'outfit'
  | 'profile'
  | 'camera'
  | 'calendar'
  | 'search'
  | 'bell'
  | 'settings'
  | 'sun'
  | 'flame'
  | 'trend'
  | 'chevronRight'
  | 'check'
  | 'wand'
  | 'language'
  | 'shield'
  | 'layers';

const ICON_MAP: Record<AppIconName, React.ComponentType<any>> = {
  home: Home,
  closet: Shirt,
  plus: Plus,
  outfit: Layers,
  profile: User,
  camera: Camera,
  calendar: Calendar,
  search: Search,
  bell: Bell,
  settings: Settings,
  sun: Sun,
  flame: AlertFlame,
  trend: TrendingUp,
  chevronRight: ChevronRight,
  check: Check,
  wand: Wand2,
  language: Languages,
  shield: ShieldCheck,
  layers: Sparkles,
};

type Props = {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
};

export function AppIcon({
  name,
  size = tokens.icon.lg,
  color = tokens.colors.ink,
  strokeWidth = tokens.icon.stroke,
}: Props) {
  const IconComponent = ICON_MAP[name] || Sparkles;
  return <IconComponent size={size} color={color} strokeWidth={strokeWidth} />;
}
