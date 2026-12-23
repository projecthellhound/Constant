/** Background templates. Luminance percentiles feed the contrast engine, and each background pairs with a default theme. */
export type BackgroundId =
  | 'sage-leaves'
  | 'misty-forest'
  | 'ink-sunrise'
  | 'sage-meadow'
  | 'twilight-peaks'
  | 'blue-peaks'
  | 'emerald-waves'
  | 'azure-wave'
  | 'starry-citadel'
  | 'warm-reeds';

export type PairedThemeId = 'sage-minimal' | 'warm-monochrome' | 'dark-mode';

export interface BackgroundDef {
  n: number;
  id: BackgroundId;
  name: string;
  group: 'light' | 'dark';
  themeId: PairedThemeId;
  url: string;
  thumb: string;
  /** relative luminance percentiles of the artwork (0..1) */
  lum: { p5: number; p50: number; p95: number };
}

import full1 from '../assets/backgrounds/bg-01-sage-leaves.webp';
import thumb1 from '../assets/backgrounds/bg-01-sage-leaves-thumb.webp';
import full2 from '../assets/backgrounds/bg-02-misty-forest.webp';
import thumb2 from '../assets/backgrounds/bg-02-misty-forest-thumb.webp';
import full3 from '../assets/backgrounds/bg-03-ink-sunrise.webp';
import thumb3 from '../assets/backgrounds/bg-03-ink-sunrise-thumb.webp';
import full4 from '../assets/backgrounds/bg-04-sage-meadow.webp';
import thumb4 from '../assets/backgrounds/bg-04-sage-meadow-thumb.webp';
import full5 from '../assets/backgrounds/bg-05-twilight-peaks.webp';
import thumb5 from '../assets/backgrounds/bg-05-twilight-peaks-thumb.webp';
import full6 from '../assets/backgrounds/bg-06-blue-peaks.webp';
import thumb6 from '../assets/backgrounds/bg-06-blue-peaks-thumb.webp';
import full7 from '../assets/backgrounds/bg-07-emerald-waves.webp';
import thumb7 from '../assets/backgrounds/bg-07-emerald-waves-thumb.webp';
import full8 from '../assets/backgrounds/bg-08-azure-wave.webp';
import thumb8 from '../assets/backgrounds/bg-08-azure-wave-thumb.webp';
import full9 from '../assets/backgrounds/bg-09-starry-citadel.webp';
import thumb9 from '../assets/backgrounds/bg-09-starry-citadel-thumb.webp';
import full10 from '../assets/backgrounds/bg-10-warm-reeds.webp';
import thumb10 from '../assets/backgrounds/bg-10-warm-reeds-thumb.webp';

export const BACKGROUNDS: BackgroundDef[] = [
  { n: 1, id: 'sage-leaves', name: 'Sage Leaves', group: 'light', themeId: 'sage-minimal', url: full1, thumb: thumb1, lum: { p5: 0.1298, p50: 0.7844, p95: 0.8546 } },
  { n: 2, id: 'misty-forest', name: 'Misty Forest', group: 'light', themeId: 'sage-minimal', url: full2, thumb: thumb2, lum: { p5: 0.0248, p50: 0.3187, p95: 0.7937 } },
  { n: 3, id: 'ink-sunrise', name: 'Ink Sunrise', group: 'light', themeId: 'warm-monochrome', url: full3, thumb: thumb3, lum: { p5: 0.0342, p50: 0.5654, p95: 0.7587 } },
  { n: 4, id: 'sage-meadow', name: 'Sage Meadow', group: 'light', themeId: 'sage-minimal', url: full4, thumb: thumb4, lum: { p5: 0.03, p50: 0.4387, p95: 0.6989 } },
  { n: 5, id: 'twilight-peaks', name: 'Twilight Peaks', group: 'dark', themeId: 'dark-mode', url: full5, thumb: thumb5, lum: { p5: 0.0013, p50: 0.023, p95: 0.1558 } },
  { n: 6, id: 'blue-peaks', name: 'Blue Peaks', group: 'dark', themeId: 'dark-mode', url: full6, thumb: thumb6, lum: { p5: 0.0095, p50: 0.185, p95: 0.7589 } },
  { n: 7, id: 'emerald-waves', name: 'Emerald Waves', group: 'dark', themeId: 'dark-mode', url: full7, thumb: thumb7, lum: { p5: 0.0016, p50: 0.004, p95: 0.0461 } },
  { n: 8, id: 'azure-wave', name: 'Azure Wave', group: 'dark', themeId: 'dark-mode', url: full8, thumb: thumb8, lum: { p5: 0.0015, p50: 0.0273, p95: 0.7374 } },
  { n: 9, id: 'starry-citadel', name: 'Starry Citadel', group: 'dark', themeId: 'dark-mode', url: full9, thumb: thumb9, lum: { p5: 0.005, p50: 0.0762, p95: 0.3448 } },
  { n: 10, id: 'warm-reeds', name: 'Warm Reeds', group: 'light', themeId: 'warm-monochrome', url: full10, thumb: thumb10, lum: { p5: 0.2348, p50: 0.491, p95: 0.8033 } },
];
export const BACKGROUND_BY_ID: Record<string, BackgroundDef> = Object.fromEntries(BACKGROUNDS.map((b) => [b.id, b]));
