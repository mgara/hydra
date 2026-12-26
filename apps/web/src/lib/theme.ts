import { createContext, useContext } from 'react';
import lawn from '@/assets/bg/lawn.webp';
import lawnThumb from '@/assets/bg/lawn-thumb.webp';
import japaneseGarden from '@/assets/bg/japanese-garden.webp';
import japaneseGardenThumb from '@/assets/bg/japanese-garden-thumb.webp';
import topiary from '@/assets/bg/topiary.webp';
import topiaryThumb from '@/assets/bg/topiary-thumb.webp';
import zenGarden from '@/assets/bg/zen-garden.webp';
import zenGardenThumb from '@/assets/bg/zen-garden-thumb.webp';

export type ThemeId = 'none' | 'lawn' | 'japanese-garden' | 'topiary' | 'zen-garden';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  /** Path to background image (empty for none) */
  image: string;
  /** Small version for the picker in Settings */
  thumb: string;
}

export const THEMES: ThemeDef[] = [
  { id: 'none',            name: 'None',            image: '', thumb: '' },
  { id: 'lawn',            name: 'Lawn',            image: lawn, thumb: lawnThumb },
  { id: 'japanese-garden', name: 'Japanese Garden',  image: japaneseGarden, thumb: japaneseGardenThumb },
  { id: 'topiary',         name: 'Topiary',         image: topiary, thumb: topiaryThumb },
  { id: 'zen-garden',      name: 'Zen Garden',      image: zenGarden, thumb: zenGardenThumb },
];

const STORAGE_KEY = 'hydra-theme';

export function loadTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && THEMES.some(t => t.id === saved)) return saved as ThemeId;
  } catch {}
  return 'none';
}

export function saveTheme(id: ThemeId): void {
  try { localStorage.setItem(STORAGE_KEY, id); } catch {}
}

export const ThemeContext = createContext<{
  theme: ThemeId;
  setTheme: (id: ThemeId) => void;
}>({ theme: 'none', setTheme: () => {} });

export function useTheme() {
  return useContext(ThemeContext);
}
