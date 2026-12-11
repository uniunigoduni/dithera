# DITHERA

An ephemeral dithering & surface texture studio whose algorithm, paper, ink, and frame reshuffle on every visit.

- **Live**: https://dithera.knctt.com/
- **Languages**: Japanese (`/`) & English (`/en/`)

## Features

- **Ephemeral Surface Mixer**: Pure random-only seed combinations (`?mix=<6-char seed>`) across 28 base papers (14 light / 14 dark), 28 mode-matched inks, 11 dithering engines (including 45° diamond halftone), 10 animated canvas patterns, 6 page textures, 6 frame styles, and 4 titlebars.
- **Off-Thread Web Worker Rendering**: Smooth pixelated background dithering (`dither-worker.ts`) using transferable `ArrayBuffer` buffers, adaptive frame pacing, and live Bayer-dithered favicon color syncing.
- **One-Click AI Prompt Export (`⬇ PROMPT` / `⬇ プロンプト`)**: Downloads a single self-contained `dithera-<SEED>.md` containing the minimal placement instruction, `<canvas>` HTML, full theme CSS, and zero-dependency standalone JS for the active pattern and dithering engine.
- **Image Dither (`/tools/image-dither/`)**: Drag-and-drop any image to dither it at its exact original resolution (`naturalWidth × naturalHeight`) and export as PNG.
- **Layer Mixer (`/tools/layer-mixer/`)**: Inspect, tweak, and lock individual layers while shuffling the rest.
- **Mobile Background Peek**: Swipe down on the header (or tap the vertical-line rule) on mobile to lower the window while keeping `SHUFFLE` reachable at the bottom edge.

## Development

Requires Node.js `>= 22.12.0`.

```bash
npm install
npm run dev
```

Build static output (`dist/`):

```bash
npm run build
npm run preview
```

## Static Hosting / GitHub Pages

The repository is configured for static output (`dist/`) with `site: 'https://dithera.knctt.com'`, `public/CNAME`, and `public/.nojekyll`.

## License

- Source code: [MIT License](./LICENSE)
- Bundled fonts (`KH Dot Font Series`, `Fira Code`) and third-party assets: see [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) (fonts are licensed under SIL Open Font License 1.1).
