# ToolBuddy Sprite Sheet Unpacker — Reverse-Engineered Architecture

Source: `https://www.toolbuddy.io/sprite-sheet-unpacker`
Extracted from: `_next/static/chunks/4264.4fdd28dd03d263a9.js` (module 49037,
`SpriteSheetUnpackerTool`, 67 KB), reached via a `next/dynamic` stub in
`app/(marketing)/sprite-sheet-unpacker/page-db5606268d807015.js`.

## 1. Structure

Same shell as the Spine Viewer: Next.js App Router, `(marketing)` group,
client-only processing, no server involvement. Differences:

| Aspect | Finding |
|---|---|
| Loading | `next/dynamic` — tool chunk is lazy, page stub is 4.4 KB |
| ZIP | **JSZip** (chunk `4453`, browserify build) |
| Deps | No external runtimes; pure canvas + DOM |
| Output | ZIP containing one PNG per frame + `frames.json` |

## 2. Frame model

Every parser normalizes into one shape via `S(name, partial)`:

```
name, atlasPage, x, y, width, height, rotated, trimmed,
sourceX, sourceY, sourceWidth, sourceHeight,
trimmedWidth, trimmedHeight, originalWidth, originalHeight,
trimX, trimY, trimWidth, trimHeight,
pivotX, pivotY, offsetX, offsetY
```

Normalization rules:
- All geometry is `max(0, round(v))`
- Name: trim → backslashes to `/` → strip leading `/` → whitespace to `-`, else `"sprite"`
- `trimmed` is forced true when `sourceX≠0 || sourceY≠0 || sourceW≠trimmedW || sourceH≠trimmedH`
- Pivot defaults to `0.5, 0.5`
- Duplicate names get `-2`, `-3` … suffixes (`N()`)

## 3. Format detection

Extension first: `json | plist | pac | css | xml | atlas`; `yaml|yml|meta` → `yaml`.
Falling back to content sniffing, in order:

1. starts with `{` or `[` → **json**
2. starts with `<?xml` or `<` → **plist** if it contains `<plist`, else **xml**
3. matches `/\.sprite--/` → **css**
4. has `xy:|bounds:|orig:|offset:|offsets:|rotate:` **and** a bare image-filename line → **atlas**
5. matches `[,:\s]-?\d+[,:\s]-?\d+[,:\s]-?\d+[,:\s]-?\d+` → **pac**
6. `^%YAML`, or a `sprites:` / `SpriteMetaData:` line → **yaml**

Unmatched throws "Could not detect the atlas config format."

## 4. Parsers

**JSON** — five schemas tried in order:
1. `format: "toolbuddy-texturepacker"` with `frames` map
2. `textures[]` array-of-pages (TexturePacker multipack), each with `frames[]`
3. `format: "unity-spritesheet"` with `sheets[]`
4. Unity `sprites[]` / `SpriteMetaData[]` / `TextureImporter.spriteSheet.sprites[]`
5. Generic `frames` map, or a bare array (`sprite-1`, `sprite-2`, …)

Rect keys accept `frame | rect`, `w|width`, `h|height`;
trim from `spriteSourceSize | trimmedRect`; original from `sourceSize | originalSize`.

**PLIST (Cocos)** — regex over `<key>name</key><dict>…</dict>`. Reads
`textureRect`, `spriteSize`, `spriteSourceSize`, `spriteOffset`,
`textureRotated`. Offset math is the non-obvious part:

```
sourceX = sourceW/2 + offsetX - trimmedW/2
sourceY = sourceH/2 - offsetY - trimmedH/2
```

Multipack variant is keyed by `toolbuddy-cocos-multipack`, matching repeated
`image` + `frames` dict pairs.

**XML (Starling/Sparrow)** — matches `<SubTexture|sprite|Sprite|frame>` elements,
attribute soup parsed generically. Name from `name|n|id|filename`, page from
`image|texture|page` or the document-level `imagePath|image|texture|atlasImage`.
Negative `frameX`/`frameY` become positive `sourceX`/`sourceY`.

**CSS / PAC / ATLAS / YAML** — numeric-tuple extraction via
`/-?\d+(?:\.\d+)?/gu` into rect/size/point helpers (`M`, `C`, `$`).

Unity alignment enum → pivot: `0`=center, `1`=TL, `2`=T, `3`=TR, `4`=L, `5`=R,
`6`=BL, `7`=B, `8`=BR.

## 5. Auto-detect (no config)

8-connected **flood fill** over the alpha channel:

- `alphaThreshold = 1`, `minPixels = 4`
- BFS queue, `visited` mask, tracks bbox + pixel count per component
- Components under `minPixels` are dropped
- Names `auto-001`, `auto-002`, … ; sorted by `y` then `x`
- Confidence: `fillRatio = opaquePixels / (w*h)`
  - `frames ≥ 2 && fillRatio ≤ 0.8` → `high` if avg density ≥ 0.95 else `medium`
  - `frames === 1 && fillRatio < 0.55` → `medium`
  - otherwise `low`, with a warning suggesting grid slicing

## 6. Grid slicing

```
for (y = max(0,offsetY); y + cellH <= atlasH; y += cellH + max(0,gapY))
  for (x = max(0,offsetX); x + cellW <= atlasW; x += cellW + max(0,gapX))
    index = 1000*row + col + 1
    name  = `grid-${String(index).padStart(3,'0')}`
```

Presets: `8, 16, 24, 32, 48, 64, 96, 128, 256, 512`. Default cell 32.
Multi-page runs suffix the name with the page stem.

## 7. Extraction

Output canvas is `sourceWidth × sourceHeight` (the **untrimmed** original),
transparent. Bounds-checked: a frame whose `x+width` or `y+height` exceeds the
page is skipped with a warning.

```js
// rotated (packed 90° CW, drawn back CCW)
ctx.translate(sourceX, sourceY + trimmedHeight);
ctx.rotate(-Math.PI / 2);
ctx.drawImage(page, x, y, width, height, 0, 0, trimmedHeight, trimmedWidth);

// normal
ctx.drawImage(page, x, y, width, height, sourceX, sourceY, trimmedWidth, trimmedHeight);
```

Page resolution: normalized basename match, then filename-stem match
(case-insensitive, backslashes normalized).

## 8. Export

JSZip, `generateAsync({ type: "blob", compression: "DEFLATE" })` with progress
mapped onto `58 + 0.42 * percent`. Contains one PNG per frame plus
`frames.json`:

```json
{ "mode": …, "atlasPages": [{name,width,height}], "warnings": [], "frames": [ …full metadata… ] }
```

Non-ZIP mode downloads each PNG individually.

## 9. UI constants

- Zoom clamp **25–200 %**
- Animation preview FPS clamp **1–30**, default **12**
- Preview scale `min(0.92 * fit, 8)`, floor `0.5`
- Config extensions: `json, plist, pac, css, xml, atlas, yaml, yml, meta`
- Modes: `config | auto | manual | grid`

## 10. Integration decision for this repo

The unpacker shares **nothing** with the Spine engine — different inputs,
different output, no Spine runtime. It therefore lands as a sibling module:

```
src/lib/spine/            (untouched)
src/lib/sprite-unpacker/  (new, zero imports from spine)
src/lib/workspace/        (new, thin — classifies files and routes)
```

`src/lib/workspace/classify.ts` is the only shared surface. It inspects a
dropped file set and returns `"spine" | "sprite-atlas" | "ambiguous"`, letting
one drop zone serve both tools without either engine knowing the other exists.
