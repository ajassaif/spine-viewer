# ToolBuddy Spine Viewer — Reverse-Engineered Architecture

Source: `https://www.toolbuddy.io/spine-viewer`
Extracted from: `_next/static/chunks/app/(marketing)/spine-viewer/page-95decac77117325f.js`

## 1. Framework & Output Structure

| Aspect | Finding |
|---|---|
| Framework | **Next.js App Router** (RSC streaming via `self.__next_f`, no `__NEXT_DATA__`) |
| Styling | Tailwind (utility classes: `pointer-events-none absolute inset-0 h-full w-full`) |
| Route group | `app/(marketing)/spine-viewer/page.tsx` |
| i18n | 28 locales via path prefix (`/fr/…`, `/es/…`); `x-default` → unprefixed |
| Chunk split | Viewer is one page chunk (~69 KB); analytics/PWA/consent are separate lazy chunks |
| PWA | `manifest.webmanifest` + ServiceWorkerRegistrar, release version `0.109.0` |
| Runtimes | **Self-hosted** under `/vendor/spine/<series>/` — NOT bundled, injected at runtime |
| Backend | Telemetry/ops only: `/api/anonymous-user`, `/api/session-journey`, `/api/operational/page-view`, `/api/telemetry/bootstrap`, `/api/operational/consent-actions` |

**Critical:** no file ever reaches a server. All parsing/rendering/encoding is client-side.
The "backend" is telemetry + the vendored runtime static assets.

## 2. Runtime Registry (verified live, all 200 OK)

```
3.6 → kind:"widget", /vendor/spine/3.6/spine-widget.js        (355 KB)
3.7 → kind:"player", /vendor/spine/3.7/spine-player.js  + .css (420 KB)
3.8 → kind:"player", /vendor/spine/3.8/spine-player.js  + .css (475 KB)
4.0 → kind:"player", /vendor/spine/4.0/spine-player.min.js + .css (255 KB)
4.1 → kind:"player", /vendor/spine/4.1/spine-player.min.js + .min.css
4.2 → kind:"player", /vendor/spine/4.2/spine-player.min.js + .min.css
4.3 → kind:"player", /vendor/spine/4.3/spine-player.min.js + .min.css (279 KB)
```

Loaded by injecting `<script>`/`<link>`; runtime exposes `window.spine`.

## 3. Algorithms

### 3.1 Version detection
`JSON.parse(skeleton).skeleton.spine` → `/^(\d+)\.(\d+)/` → series key → registry lookup.
Unparseable ⇒ `versionLabel:"Unknown"`, series `null`.

### 3.2 Skeleton↔Atlas pairing (score-based)
Normalize key `P(name)`: basename → lowercase → strip `.json|.atlas` → strip trailing `-pro|-ess|-pma|-run`.
- exact key match: **+100**
- one is prefix of the other: **+40**
- plus overlap between skeleton `attachmentHints` and atlas region names

Best-scoring (skeleton, atlas) pair wins.

### 3.3 Atlas page-name parsing
Walk atlas lines; a non-indented line with no `:` that follows a blank line is a **page filename**.
Missing pages ⇒ `errorMissingAtlasPages`.

### 3.4 Cross-version JSON normalization (`normalizedText`)
- Series **not** 3.6/3.7 and `skins` is an object ⇒ convert to array `[{name, attachments}]`
- Series **3.x** ⇒ walk `animations`, any 4-number `curve` array becomes `curve, c2, c3, c4` scalars
- If nothing changed, return original text untouched

### 3.5 Virtual filesystem (the "no upload" mechanism)
`A(file)` builds an **alias set** per file: raw name, basename, `./`-prefixed, leading-slash-stripped,
`webkitRelativePath`, and `decodeURIComponent` variants. Every alias maps to the same payload.
- Series 4.x ⇒ payloads are **base64 data URIs** (`R()` for binary, `U()` for text)
- Series 3.x ⇒ payloads are **blob object URLs** (tracked and revoked on reset)
Registered via `assetManager.setRawDataURI(alias, payload)`, then `loadText(skeleton)` + `loadTextureAtlas(atlas)`.

### 3.6 Premultiplied-alpha auto-detect
`true` if any atlas page name matches `/(^|[_-])pma([_.-]|$)/i`.

### 3.7 Default animation scoring (`j`)
```
name === "idle"                                  +120
/(^|[_-])idle($|[_-])/                            +80
/(^|[_-])(run|walk|move)($|[_-])/                 +70
/(^|[_-])(engine|character|player|hero)($|[_-])/  +60
/(effect|fx|smoke|dust|shadow|overlay)/           -50
/(card_fan|selected|incorrect|correct_effect)/    -40
```
Tie-break: alphabetical.

### 3.8 Viewport bounds
1. `skeleton.getBounds(offset, size, [], clipper)` — try with clipper, fall back without
2. else `skeleton.skeletonBounds` from JSON `skeleton.{x,y,width,height}`
3. else AABB over `bones[].worldX/worldY`
4. else `{x:-160, y:-160, w:320, h:320}`

Then pad **22%** on each axis.

### 3.9 Camera fit
```
canvasAspect = h/w ; boundsAspect = bh/bw
scale = canvasAspect > boundsAspect ? w/bw : h/bh
camera.zoom = bw / (bw*scale) / clamp(viewportScale, 0.25, 2)
camera.position = boundsCenter + pan
```

### 3.10 Two-canvas compositing
- z-index 0: **2D canvas**, grid only, `pointer-events-none`
- z-index 1: **WebGL canvas**, `alpha:true`, **`preserveDrawingBuffer:true`** (required for export)
- Grid: cell `max(14, 48*scale)`, stroke `rgba(148,163,184,0.18)`, 1px, offset `pan*cell/48 % cell`

### 3.11 Render loop
- delta clamped to **[0, 0.064]s**, multiplied by `speed`
- `AnimationStateData.defaultMix = 0.25`
- **4.3**: `drawSkeleton(skeleton)` — **≤4.2**: `drawSkeleton(skeleton, pma)`
- Debug renderer maps 8 flags: bones, regions, meshes, bounds, paths, clipping, points, hulls
- `drawSkeletonDebug` only when at least one flag is on

### 3.12 Cross-version compat shims
- `updateWorldTransform`: try `()`, `(spine.Physics.update)`, `(0)`, `(1)`, `(2)` — first that doesn't throw
- `setAnimation(0,name,loop)` else `setAnimationWith(0,animObj,loop)`
- `getCurrent(0)` else `tracks[0]`
- `getAnimationTime()` else `trackTime`
- `setMixDuration(n)` else `setMixDuration(n, 0)`
- Fallback slot attachments applied if **every** slot resolves empty

### 3.13 Export

**GIF** — `gifenc`'s `GIFEncoder`
- downscale to fit **640 px** max edge
- **12 fps** (delay 83.333 ms), frames = duration/speed*1000 / 83.333
- flat background fill, then `drawImage` of the WebGL canvas per rAF

**Video** — `canvas.captureStream(30)` + `MediaRecorder`
- mirror canvas each rAF onto an offscreen 2D canvas with background fill
- codec preference: `avc1.42E01E,mp4a.40.2` → `avc1` → `mp4` → `vp9` → `vp8` → `webm`
- `start(120)`, record `duration + 80 ms`
- filename `spine-<mode>-<timestamp>.<mp4|webm>`

Export mode auto-switches to `timeline_sequence` when timeline clips exist.

### 3.14 Misc constants
- asset load timeout **12 s**
- default background `#333333`, validated by `/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/`
- default mix input `0.02`
- accepted extensions: `json, atlas, png, jpg, jpeg, webp, avif`
- scale/zoom clamp `[0.25, 2]`

## 4. Licensing note
The Spine Runtimes are Esoteric Software proprietary (Spine Runtimes License) — integrating them
requires a valid Spine license. This clone vendors the official builds the same way the original does.
