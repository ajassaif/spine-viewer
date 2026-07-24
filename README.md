# Game Asset Tools

Two browser-based tools rebuilt to match the framework, output structure, and
runtime algorithms of `toolbuddy.io` — plus a unified workspace that routes
files to whichever one fits.

- **Spine Viewer** — load a Spine export (`.json` + `.atlas` + texture pages) for
  version-aware playback, skin switching, debug overlays, timeline sequencing,
  and GIF/video export.
- **Sprite Sheet Unpacker** — unpack an atlas into individual PNGs via config
  parsing, auto-detect, manual recovery, or grid slicing, exported as a ZIP with
  a `frames.json` manifest.
- **Workspace** (`/workspace`) — one drop zone for both. Files are inspected
  locally and opened in the matching tool.

**Nothing is uploaded** — every file stays in the browser.

## Quick start

```bash
npm install
```

```bash
npm run vendor:spine
```

```bash
npm run dev
```

`npm run vendor:spine` downloads the official Esoteric Software runtimes into
`public/vendor/spine/`. It is idempotent; pass `--force` to re-download.

## Stack

Matches the reference implementation:

- **Next.js 15 App Router** with a `(marketing)` route group
- **React 19**, TypeScript strict mode
- **Tailwind CSS v4** (CSS-first `@theme`), light/dark tokens on `:root`
- **gifenc** for GIF encoding, `MediaRecorder` for video
- Spine runtimes **self-hosted per version**, injected at runtime — not bundled

## Output structure

```
public/vendor/spine/<series>/            one official runtime per Spine minor version
src/app/(marketing)/spine-viewer/        Spine Viewer page
src/app/(marketing)/sprite-sheet-unpacker/  Unpacker page
src/app/(marketing)/workspace/           unified drop zone
src/app/api/…                            telemetry endpoints (no-op sinks)

src/lib/spine/                           Spine engine
src/lib/sprite-unpacker/                 Unpacker engine
src/lib/workspace/                       file classifier (the only shared surface)

src/components/spine/                    Spine UI
src/components/sprite-unpacker/          Unpacker UI
src/components/workspace/                workspace shell
```

### Isolation contract

The two engines are siblings that never import each other. Coupling points one
direction only:

```
UnifiedWorkspace ──▶ lib/workspace/classify
       │
       ├──▶ SpineViewerTool          (lib/spine/*)
       └──▶ SpriteSheetUnpackerTool  (lib/sprite-unpacker/*)
```

Each tool takes an optional `initialFiles` prop — additive, so the standalone
pages behave exactly as they did before the unpacker existed. Switching tools in
the workspace remounts via a React `key`, because each engine owns WebGL or
canvas resources that must be torn down rather than reused. Deleting either
engine directory would leave the other working, with `classify.ts` the only file
needing an edit.

## Engine

`src/lib/spine/` is the whole "backend" — it runs client-side, but it is where
all the real work happens.

| Module | Responsibility |
|---|---|
| `runtime-registry.ts` | Version→runtime map, serialised script/style injection |
| `skeleton-parser.ts` | Version detection, cross-version JSON normalization, attachment hints |
| `atlas-parser.ts` | Texture page refs, region names, premultiplied-alpha detection |
| `file-resolver.ts` | Path alias generation, bundle-key scoring, data-URI encoding |
| `session-builder.ts` | Bundle pairing, virtual filesystem assembly, default-animation ranking |
| `renderer.ts` | Camera fit, two-canvas compositing, render loop, debug overlays |
| `compat.ts` | Cross-version API shims (3.6 → 4.3) |
| `exporter.ts` | GIF and video capture |

### Supported runtimes

| Series | Runtime | Source |
|---|---|---|
| 3.6 | `spine-widget.js` | spine-runtimes branch `3.6` |
| 3.7, 3.8 | `spine-player.js` + css | spine-runtimes branches `3.7`/`3.8` |
| 4.0 – 4.3 | `spine-player.min.js` + css | npm `@esotericsoftware/spine-player` |

### Notable algorithms

**Version detection** — `skeleton.spine` is parsed to a `major.minor` series and
matched against the registry, which decides which runtime to inject.

**Bundle pairing** — when a folder holds several exports, each skeleton/atlas
pair is scored: identical normalized key `+100`, prefix match `+40`, plus one
point per attachment name found in the atlas' regions. Keys are normalized by
stripping directories, extensions, and `-pro`/`-ess`/`-pma`/`-run` suffixes.

**Virtual filesystem** — the mechanism behind "no upload". Each file is
registered with the Spine `AssetManager` under every plausible alias (bare name,
basename, `./`-prefixed, relative path, percent-decoded) so however the atlas
references its texture pages, the lookup resolves. Payloads are base64 data URIs
for 4.x runtimes and blob URLs for 3.x.

**Cross-version JSON normalization** — object-form `skins` are converted to the
array form for 3.8+, and 4-element `curve` arrays are expanded into
`curve/c2/c3/c4` scalars for 3.x. Both are no-ops when unnecessary, so a
well-formed file is passed through byte-identical.

**Default animation ranking** — names are scored (`idle` +120, word-boundary
`idle` +80, `run|walk|move` +70, `engine|character|player|hero` +60, effect-like
names −50) so the viewer opens on something representative. For the standard
spineboy export this selects `idle` at score 200.

**Camera fit** — bounds come from `skeleton.getBounds()`, falling back to the
JSON setup bounds, then a bone-position AABB, then a fixed box; 22% padding is
added and the result is aspect-fit to the canvas with a `[0.25, 2]` zoom clamp.

**Compositing** — a 2D canvas draws the grid beneath a transparent WebGL canvas
created with `preserveDrawingBuffer: true`, which is what makes export possible.
The frame delta is clamped to 64 ms so a stalled tab cannot jump the animation.

**Export** — GIF captures at 12 fps, downscaled to a 640 px max edge, quantized
per frame. Video mirrors the canvas onto a background-filled 2D canvas and
records via `MediaRecorder`, preferring MP4/H.264 and falling back to WebM.

## Sprite Sheet Unpacker engine

`src/lib/sprite-unpacker/` — see
[SPRITE_UNPACKER_ARCHITECTURE.md](docs/research/SPRITE_UNPACKER_ARCHITECTURE.md).

| Module | Responsibility |
|---|---|
| `frame.ts` | The one normalized frame shape every parser produces |
| `parsers/` | JSON, PLIST, XML, ATLAS, CSS, PAC, YAML + format detection |
| `auto-detect.ts` | 8-connected alpha flood fill with a confidence score |
| `grid.ts` | Uniform cell slicing with offset/gap |
| `extractor.ts` | Trim/rotation restoration onto per-sprite canvases |
| `exporter.ts` | JSZip packaging + `frames.json` manifest |

**Format detection** — extension first, then content sniffing in a fixed order
(JSON → PLIST/XML → CSS → ATLAS → PAC → YAML), since `<` is ambiguous between
PLIST and XML and the PAC numeric-tuple test is the loosest.

**Trim restoration** — the output canvas is the *untrimmed* `sourceWidth ×
sourceHeight`; packed pixels are drawn at `sourceX, sourceY`. Rotated frames are
packed 90° clockwise and drawn back with a −90° rotation about the trimmed
rect's bottom-left corner. Cocos PLIST stores trim as a centre offset, so the
top-left origin is derived:
`sourceX = sourceW/2 + offsetX − trimmedW/2`.

**Auto-detect** uses 8-connectivity rather than 4 — anti-aliased sprite edges
frequently connect only diagonally, and 4-connectivity fragments them.

## Verification

**Spine Viewer** — both runtime generations tested end-to-end with official
sample bundles in `public/samples/` (spineboy 4.2.22 and 3.8.55): version
auto-detection and runtime injection, texture page resolution,
premultiplied-alpha detection, `idle` selected by the ranking heuristic, debug
overlays rendering, and both the 3.x blob-URL and 4.x data-URI paths.

**Sprite Sheet Unpacker** — tested against a generated 128×64 sheet of eight
24×24 sprites padded inside 32×32 cells:

- TexturePacker JSON and Cocos PLIST configs both parsed to 8 frames
- auto-detect found all 8 islands at `high` confidence
- grid slicing produced 8 cells
- overlay geometry exact (first box `4,4`, last `100,36`, both 24×24)
- extracted PNGs are **32×32** — the untrimmed size — with transparent padding
  at the corners and the sprite colour at the trim offset, confirming the
  trim/offset math
- ZIP output is a valid archive with 8 PNGs plus `frames.json`

**Workspace** — a Spine bundle routes to the viewer
(*"Spine skeleton detected in spineboy-pro.json"*) and an atlas + PLIST routes to
the unpacker, each mounting with the dropped files already loaded.

`npm run build` passes clean; `npx tsc --noEmit` reports no errors.

## Licence note

The Spine Runtimes are proprietary to Esoteric Software and covered by the
[Spine Runtimes License](https://esotericsoftware.com/spine-runtimes-license).
Using them — here or anywhere — requires a valid Spine licence. This project
vendors the official builds unmodified, the same way the reference site does.
