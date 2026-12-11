import type { DitherEngine } from './types';
import { JA_ENGINE_LABELS } from './ja-lexicon';

export interface DitheraToolSpec {
  slug: 'image-dither' | 'layer-mixer';
  badge: string;
  text: {
    ja: {
      title: string;
      shortTitle: string;
      description: string;
      tagline: string;
    };
    en: {
      title: string;
      shortTitle: string;
      description: string;
      tagline: string;
    };
  };
}

export const DITHERA_TOOLS: DitheraToolSpec[] = [
  {
    slug: 'image-dither',
    badge: 'CANVAS 2D',
    text: {
      ja: {
        title: '画像処理',
        shortTitle: '画像処理',
        description: '画像処理',
        tagline: '変換',
      },
      en: {
        title: 'Image Dither',
        shortTitle: 'IMAGE DITHER',
        description: 'IMAGE DITHER',
        tagline: 'CANVAS 2D',
      },
    },
  },
  {
    slug: 'layer-mixer',
    badge: 'LOCK & ROLL',
    text: {
      ja: {
        title: '組み合わせ',
        shortTitle: '組み合わせ',
        description: '組み合わせ',
        tagline: '固定',
      },
      en: {
        title: 'Layer Mixer',
        shortTitle: 'LAYER MIXER',
        description: 'LAYER MIXER',
        tagline: 'LOCK & ROLL',
      },
    },
  },
];

export const ENGINE_NOTES: Record<DitherEngine, { ja: string; en: string }> = {
  atkinson: { ja: JA_ENGINE_LABELS.atkinson, en: 'Atkinson' },
  bayer4: { ja: JA_ENGINE_LABELS.bayer4, en: 'Bayer 4×4' },
  bayer8: { ja: JA_ENGINE_LABELS.bayer8, en: 'Bayer 8×8' },
  floyd: { ja: JA_ENGINE_LABELS.floyd, en: 'Floyd-Steinberg' },
  halftone: { ja: JA_ENGINE_LABELS.halftone, en: 'Halftone' },
  pixelsort: { ja: JA_ENGINE_LABELS.pixelsort, en: 'Pixel Sort' },
  stipple: { ja: JA_ENGINE_LABELS.stipple, en: 'Stipple' },
  'ordered-cross': { ja: JA_ENGINE_LABELS['ordered-cross'], en: 'Ordered Cross' },
  'riso-duotone': { ja: JA_ENGINE_LABELS['riso-duotone'], en: 'Risograph' },
  'zine-grain': { ja: JA_ENGINE_LABELS['zine-grain'], en: 'Zine Grain' },
  'diamond-halftone': { ja: JA_ENGINE_LABELS['diamond-halftone'], en: 'Diamond' },
  'living-ascii': { ja: JA_ENGINE_LABELS['living-ascii'], en: 'Living ASCII' },
};

export function getDitheraTool(slug: string): DitheraToolSpec | undefined {
  return DITHERA_TOOLS.find((t) => t.slug === slug);
}
