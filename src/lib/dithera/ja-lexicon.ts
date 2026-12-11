import type { CanvasPattern, DitherEngine, DitheraMode } from './types';

export const JA_BASE_LABELS: Record<string, string> = {
  // Light (14)
  'washi-warm': '和紙',
  'bauhaus-white': '白磁',
  'riso-cream': '鳥の子',
  'eink-sage': '青磁',
  'spec-silver': '銀鼠',
  'sunlit-sand': '砂色',
  'blueprint-vellum': '透かし紙',
  'mint-botanical': '若葉紙',
  'sky-aero': '薄空',
  'newsprint': '更紙',
  'polaroid-ivory': '象牙',
  'lavender-folio': '藤色',
  'rose-quartz': '桜紙',
  'acid-vellum': '若草紙',
  // Dark (14)
  'obsidian-crt': '黒曜',
  'indigo-aizome': '藍染',
  'phosphor-forest': '深松',
  'slate-graphite': '黒鉛',
  'violet-nocturne': '宵紫',
  'espresso-dark': '焦げ茶',
  'cobalt-abyss': '濃藍',
  'sumi-charcoal': '松煙墨',
  'plum-velvet': '黒梅',
  'brutal-concrete': '灰石',
  'teal-deep': '鉄紺',
  'amber-crt': '暗琥珀',
  'crimson-night': '黒紅',
  'moss-shadow': '深苔',
};

export const JA_ACCENT_LABELS: Record<string, string> = {
  // Light (14)
  'vermilion-ink': '銀朱',
  'cobalt-signal': '群青',
  'forest-press': '常盤',
  'riso-magenta-blue': '牡丹',
  'terracotta': '代赭',
  'indigo-press': '藍墨',
  'charcoal-mono': '消炭',
  'teal-drafting': '納戸',
  'plum-editorial': '江戸紫',
  'rust-ochre': '黄土',
  'crimson-stamp': '臙脂',
  'olive-press': '鶯茶',
  'blueprint-navy': '紺青',
  'cerulean-glass': '瑠璃',
  // Dark (14)
  'phosphor-lime': '萌黄',
  'electric-cyan': '水浅葱',
  'amber-phosphor': '山吹',
  'orchid-neon': '藤紫',
  'coral-signal': '珊瑚',
  'mint-terminal': '若竹',
  'cobalt-spark': '露草',
  'rose-laser': '撫子',
  'gold-foil': '金箔',
  'ice-silver': '白銀',
  'aqua-aurora': '翡翠',
  'periwinkle': '勿忘草',
  'chartreuse': '鶸色',
  'vermilion-glow': '緋色',
};

export const JA_ENGINE_LABELS: Record<DitherEngine, string> = {
  atkinson: '余白散らし',
  bayer4: '粗格子',
  bayer8: '細格子',
  floyd: '細散らし',
  halftone: '丸網点',
  pixelsort: '縦流し',
  stipple: '砂目',
  'ordered-cross': '斜め格子',
  'riso-duotone': '二色孔版',
  'zine-grain': '荒粒',
  'diamond-halftone': '菱網点',
  'living-ascii': '活字流し',
};

export const JA_PATTERN_LABELS: Record<CanvasPattern, string> = {
  waves: '波紋',
  radial: '水輪',
  diagonal: '斜め縞',
  'grid-bloom': '霞格子',
  plasma: '陽炎',
  topography: '等高線',
  burst: '旭光',
  aurora: '極光',
  circuit: '回路',
  'scan-bands': '横縞',
};

export const JA_SURFACE_LABELS: Record<string, string> = {
  clean: '無地',
  'micro-diamond': '小菱',
  'dot-grid': '点方眼',
  'paper-grain': '和紙肌',
  crosshatch: '斜め網',
  'scan-veil': '薄縞',
};

export const JA_FRAME_LABELS: Record<string, string> = {
  'crisp-border': '単線枠',
  'offset-shadow': '版ずれ枠',
  'double-rule': '二重枠',
  'soft-elevated': '霞障子',
  'editorial-hairline': '極細枠',
  'brutalist-frame': '太枠',
};

export const JA_TITLEBAR_LABELS: Record<string, string> = {
  'solid-accent': '濃染',
  'tinted-surface': '薄染',
  'minimal-rule': '素罫',
  'inverted-band': '反転帯',
};

export const JA_MODE_LABELS: Record<DitheraMode, string> = {
  light: '明',
  dark: '暗',
};

export const JA_UI = {
  layers: '構成',
  base: '紙地',
  ink: '墨色',
  engine: '網点',
  pattern: '模様',
  surface: '紙肌',
  frame: '枠',
  bar: '見出し',
  tools: '道具',
  all: '一覧',
  favorites: 'お気に入り',
  empty: 'なし',
  apply: '適用',
  remove: '削除',
  exportJson: '書き出し',
  image: '画像',
  sample: '見本',
  mix: '今の配色',
  oneBit: '白黒',
  duotone: '二色',
  px: '粗さ',
  png: '保存',
  roll: '入れ替え',
  contrastTextSurface: '文字と紙',
  contrastMutedSurface: '薄字と紙',
  contrastAccentSurface: '差し色と紙',
  contrastAccentText: '差し色と文字',
  gradeAAA: '最良',
  gradeAA: '良好',
  gradeLarge: '大文字',
  copied: 'コピー',
  copiedCss: 'CSSコピー',
  copiedUrl: 'コピー',
  poweredBy: '制作',
} as const;
