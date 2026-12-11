/**
 * Precomputed 5x7 equal-density directional ASCII stroke & density-ramp glyphs.
 * Derived from yusen-dev/living-ascii (MIT License):
 * - 10 density ramp glyphs (indices 0..9) for isotropic / low-coherence cells
 * - 32 directional stroke glyphs (indices 10..41): 4 weights x 8 orientation bins,
 *   fitted so each weight lights roughly the same number of pixels at every angle.
 *
 * Each glyph is 7 row bitmasks (top-down); bit (4 - x) corresponds to column x in 0..4.
 */
export const LIVING_ASCII_CELL_W = 5;
export const LIVING_ASCII_CELL_H = 7;
export const LIVING_ASCII_RAMP_COUNT = 10;
export const LIVING_ASCII_ANGLE_BINS = 8;
export const LIVING_ASCII_WEIGHT_LEVELS = 4;

export const LIVING_ASCII_GLYPHS: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0], // ramp[0]
  [0, 0, 0, 0, 0, 4, 0], // ramp[1]
  [0, 0, 4, 0, 0, 4, 0], // ramp[2]
  [0, 0, 0, 14, 0, 0, 0], // ramp[3]
  [0, 0, 4, 14, 4, 0, 0], // ramp[4]
  [0, 0, 14, 0, 14, 0, 0], // ramp[5]
  [0, 0, 6, 9, 9, 6, 0], // ramp[6]
  [0, 4, 21, 14, 21, 4, 0], // ramp[7]
  [0, 10, 31, 10, 31, 10, 0], // ramp[8]
  [6, 9, 11, 11, 8, 7, 0], // ramp[9]
  [0, 0, 0, 28, 0, 0, 0], // w0_a0
  [0, 0, 0, 28, 0, 0, 0], // w0_a1
  [0, 0, 4, 8, 16, 0, 0], // w0_a2
  [0, 0, 8, 8, 8, 0, 0], // w0_a3
  [0, 0, 8, 8, 8, 0, 0], // w0_a4
  [0, 0, 8, 8, 8, 0, 0], // w0_a5
  [0, 0, 16, 8, 4, 0, 0], // w0_a6
  [0, 0, 0, 28, 0, 0, 0], // w0_a7
  [0, 0, 0, 30, 0, 0, 0], // w1_a0
  [0, 0, 6, 28, 16, 0, 0], // w1_a1
  [0, 0, 12, 28, 24, 0, 0], // w1_a2
  [4, 4, 8, 8, 8, 16, 0], // w1_a3
  [8, 8, 8, 8, 8, 8, 0], // w1_a4
  [16, 16, 8, 8, 8, 4, 0], // w1_a5
  [0, 0, 24, 28, 12, 0, 0], // w1_a6
  [0, 0, 16, 28, 6, 0, 0], // w1_a7
  [0, 0, 28, 30, 28, 0, 0], // w2_a0
  [0, 2, 14, 30, 24, 0, 0], // w2_a1
  [0, 4, 14, 28, 24, 16, 0], // w2_a2
  [4, 12, 12, 8, 24, 24, 0], // w2_a3
  [0, 8, 28, 28, 28, 8, 0], // w2_a4
  [16, 24, 24, 8, 12, 12, 0], // w2_a5
  [0, 16, 24, 28, 14, 4, 0], // w2_a6
  [0, 0, 24, 30, 14, 2, 0], // w2_a7
  [0, 0, 30, 30, 30, 0, 0], // w3_a0
  [0, 6, 30, 30, 28, 16, 0], // w3_a1
  [0, 12, 30, 30, 28, 24, 0], // w3_a2
  [6, 14, 12, 28, 24, 24, 0], // w3_a3
  [0, 28, 28, 28, 28, 28, 0], // w3_a4
  [24, 24, 24, 28, 12, 14, 0], // w3_a5
  [0, 24, 28, 30, 30, 12, 0], // w3_a6
  [0, 16, 28, 30, 30, 6, 0], // w3_a7
];
