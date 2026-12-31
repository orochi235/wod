# Outline mode and the font registry — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development
> (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps
> use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the second half of `docs/superpowers/specs/2026-08-15-composed-slices-design.md` — a
catalogue of self-hosted faces a part can name, a smooth `shape: 'outline'` that warps real
glyph outlines into the wedge, and a picker that previews each face without loading it.

**Architecture:** one binary per face serves both the stylesheet and the parser. `glyphRun`
solves a run *once* into run-space coordinates; glyph mode turns that into per-character
transforms as it does today, and outline mode maps the same run's outline points through a
continuous warp into one `<path>`. The parse is async and lives above the pure layer: a part
in outline mode draws in glyph mode until its face arrives.

**Status:** executed on `feat/wheel-themes`. What landed, and where it deviated, is in
`docs/superpowers/specs/2026-08-15-composed-slices-design.md` — read that first; this file
is the plan it was built from.

**Tech Stack:** TypeScript, React 19, Vite, vitest, opentype.js (lazy, browser and build
script), Google Fonts as the download source (fetched once by a script; nothing is fetched at
runtime from a CDN).

---

## Decisions this plan locks in

**One `.ttf` per face, used by the stylesheet and the parser.** opentype.js cannot read
WOFF2 — that needs a Brotli decompressor (wawoff2, an emscripten blob) — and the spec's rule
is that the parser fetches the same binary the stylesheet uses. TTF is that one binary. It
costs transfer against today's WOFF2 (Bevan: 99KB against 25KB across two subsets), and only
for faces a wheel actually names.

**The solve stays canvas-measured.** Outline mode changes the *shape* a run is drawn as, never
its layout, so switching `shape` reflows nothing. Advances agree because both readings come
from the same file.

**`wof` keeps Bevan as its default face**, against the spec's "wof defaults to Anton": the
look was tuned in Bevan on this branch. Anton ships in the catalogue and is one pick away.

**The catalogue is fetched by a committed script and the binaries are committed.** Roughly
4.5MB across 33 faces. Self-hosting is a spec requirement; a script that can refresh them is
what keeps that maintainable.

## File structure

| File | Responsibility |
| --- | --- |
| `src/slice/fonts/catalog.ts` | *new* — the face list: id, name, class, family, file, and the Google family the script fetches. Data only. |
| `src/slice/fonts/registry.ts` | *new* — `FONTS`, `FONT_LIST`, `getFont`, `resolveFamily`. Validates an id; unknown resolves to the default. |
| `src/slice/fonts/load.ts` | *new* — fetch + parse a face once, memoised. Lazily imports opentype.js. Exposes a `GlyphSource` synchronously once ready. |
| `src/slice/fonts/specimens.ts` | *new, generated* — one baked SVG path per face for the picker. |
| `src/slice/outline.ts` | *new* — a placed run + a `GlyphSource` to one warped `d`. Pure. |
| `src/slice/glyphRun.ts` | Solves into run space (`PlacedRun`); `toGlyphs` derives today's `Glyph[]`. |
| `src/slice/measure.ts` | `createMeasure` measures in a named family, cached per family and string. |
| `src/slice/typeset.ts` | Resolves the part's face, routes `shape` to glyphs or outline. |
| `src/slice/types.ts` | `PlacedRun`, `GlyphSource`, `font` on the elements, `measure`/`font` on `SliceContext`. |
| `src/wheel/SliceElements.tsx` | Paints `font-family` per element. Still decides nothing. |
| `src/wheel/useFaces.ts` | *new* — asks for the faces a wheel needs, re-renders when they land. |
| `src/wheel/fonts.css` | *new, generated* — an `@font-face` per catalogue entry. |
| `src/wheel/theme.ts`, `themes/wof.ts` | `Theme.font?: FontId`. |
| `src/editor/PartsField.tsx` | Face picker (with specimen) and a shape toggle. |
| `src/editor/ThemePanel.tsx` | The look's default face. |
| `scripts/fonts.mjs` | *new* — downloads the catalogue, writes `public/fonts/*`, generates `src/wheel/fonts.css`. |
| `scripts/specimens.mjs` | *new* — bakes `src/slice/fonts/specimens.ts` from the downloaded files. |

---

### Task 1: The catalogue and the registry

**Files:** Create `src/slice/fonts/catalog.ts`, `src/slice/fonts/registry.ts`,
`src/slice/fonts/registry.test.ts`. Modify `src/slice/types.ts`.

- [ ] **Step 1: Write the failing test** — `registry.test.ts`: `getFont('anton')` returns an
  entry whose `family` is `Anton`; `getFont('constructor')` and `getFont('nope')` return
  `null`; every `FONT_LIST` id is unique and every entry has a non-empty `file`;
  `resolveFamily(undefined, undefined)` is the default family; a part id beats a theme id.
- [ ] **Step 2: Run it and watch it fail** — `npx vitest run src/slice/fonts` → module not found.
- [ ] **Step 3: Write `catalog.ts`** — one entry per face in the spec's list, grouped by
  `class: 'display' | 'woodtype' | 'serif' | 'sans' | 'script'`. `file` is
  `/fonts/<id>.ttf`; `google` is the family as the API spells it.
- [ ] **Step 4: Write `registry.ts`** — `FONTS: Record<FontId, Font>` built from the list,
  `getFont` guarded with `Object.hasOwn` (the `getSlice` precedent: ids come out of
  localStorage and `constructor` would otherwise resolve through the prototype chain),
  `DEFAULT_FONT_ID = 'bevan'`, `resolveFamily(part, theme)`.
- [ ] **Step 5: Run the tests** — pass.
- [ ] **Step 6: Commit** — `feat(fonts): name every face the wheel can set type in`.

### Task 2: Fetch the catalogue, generate the stylesheet

**Files:** Create `scripts/fonts.mjs`, `src/wheel/fonts.css` (generated),
`public/fonts/*.ttf`, `public/fonts/licenses/*`. Modify `src/wheel/Wheel.css`,
`public/fonts/README.md`, `src/wheel/Wheel.css.test.ts`.

- [ ] **Step 1: Write the failing test** — in `Wheel.css.test.ts`, read `fonts.css?raw` and
  assert every catalogue entry has an `@font-face` naming its `family` and its `file`, that
  no rule points at `fonts.gstatic.com`, and that `public/fonts` holds each `file` on disk.
- [ ] **Step 2: Run it** → fails, no `fonts.css`.
- [ ] **Step 3: Write `scripts/fonts.mjs`** — for each catalogue entry: read the CSS API with
  no browser UA (which serves `format('truetype')`), download the single `.ttf` to
  `public/fonts/<id>.ttf`, download `OFL.txt` from `google/fonts` into
  `public/fonts/licenses/<id>.txt`, then write `src/wheel/fonts.css` — one `@font-face` per
  entry, `font-display: swap`, no `unicode-range` (one file, whole charset).
- [ ] **Step 4: Run it** — `node scripts/fonts.mjs`, one line per face as it lands.
- [ ] **Step 5: Move Bevan onto the same footing** — drop the two hand-written `@font-face`
  rules and the split WOFF2 files; `Wheel.css` imports `fonts.css`.
- [ ] **Step 6: Run the tests** — pass.
- [ ] **Step 7: Commit** — `feat(fonts): serve the catalogue from the app`.

### Task 3: Measure in the face the part is set in

**Files:** Modify `src/slice/measure.ts`, `src/slice/types.ts`, `src/slice/fit.ts`,
`src/slice/glyphRun.ts`, `src/slice/typeset.ts`, `src/wheel/SliceElements.tsx`,
`src/wheel/Wheel.tsx`, and the tests that build a `Measure`.

- [ ] **Step 1: Write the failing test** — `measure.test.ts`: a measurer asked for two
  different families sets `context.font` twice and caches them apart, so the same string can
  come back with two widths. `SliceElements.test.tsx`: a `glyphRun` whose glyphs carry
  `font: 'Anton'` paints `font-family="Anton"`; without it, no attribute (the class's family
  stands).
- [ ] **Step 2: Run them** → fail.
- [ ] **Step 3: Widen `Measure`** — `(text: string, size: number, family?: string) => number`;
  cache key is `family + ' ' + text`; the canvas font string is rebuilt when the family
  changes. `estimateWidth` ignores the family.
- [ ] **Step 4: Carry the family on the drawn elements** — `font?: string` on `Glyph`, on the
  `text`, `curvedText` and `glyphRun` element kinds; `SliceElements` writes `fontFamily`.
- [ ] **Step 5: Run the suite** — pass.
- [ ] **Step 6: Commit** — `feat(slice): measure and paint a part in its own face`.

### Task 4: A look names its default face

**Files:** Modify `src/wheel/theme.ts`, `src/wheel/themes/wof.ts`, `src/wheel/themes/flat.ts`,
`src/slice/types.ts` (`SliceContext.font`), `src/wheel/Wheel.tsx`, `src/preset/storage.ts`,
`src/editor/ThemePanel.tsx`. Tests alongside each.

- [ ] **Step 1: Write the failing test** — `theme.test.ts`: `wof.font` is a catalogue id.
  `typeset.test.ts`: a part with no `font` is drawn in `ctx.font`'s family; a part naming one
  overrides it; an unknown id falls back rather than throwing.
- [ ] **Step 2: Run them** → fail.
- [ ] **Step 3: Add `font?: FontId` to `Theme`**, set `wof.font = 'bevan'`, thread it into
  `SliceContext` where `Wheel` builds the context, and resolve it in `typeset`.
- [ ] **Step 4: Run the suite** — pass.
- [ ] **Step 5: Commit** — `feat(wheel): let a look name the face its wedges are set in`.

### Task 5: Solve once, into run space

**Files:** Modify `src/slice/glyphRun.ts`, `src/slice/types.ts`. Create
`src/slice/glyphRun.diff.test.ts` (throwaway differential, deleted in the same task).

- [ ] **Step 1: Write the differential harness** — import the pre-change module from `HEAD`
  (`git show HEAD:src/slice/glyphRun.ts > /tmp/glyphRunBefore.ts`), sweep parts × orientations
  × labels × wedge counts, and assert `toGlyphs(place…(…))` equals the old `Glyph[]` exactly.
  This is the technique that caught the last rewrite's regressions.
- [ ] **Step 2: Run it against the unchanged module** — passes trivially; that is the baseline.
- [ ] **Step 3: Refactor** — `placeAlongRadius`/`placeAlongArc` return
  `PlacedRun = { frame, glyphs }` where `frame` is
  `{ kind: 'radial'; mid; upright; inward }` or `{ kind: 'arc'; mid; baseline }` and each
  placed glyph is `{ char; size; along; factor }` — `along` being the radius for a radial run
  and the arc distance from the run's centre for an arc one. `toGlyphs(run)` derives today's
  `Glyph[]` from that, unchanged in output.
- [ ] **Step 4: Run the differential and the suite** — both pass.
- [ ] **Step 5: Delete the differential file, commit** —
  `refactor(slice): solve a run into run space, and derive its glyphs`.

### Task 6: The warp

**Files:** Create `src/slice/outline.ts`, `src/slice/outline.test.ts`. Modify
`src/slice/types.ts` (`GlyphSource`, `Contour`).

- [ ] **Step 1: Write the failing test** with a synthetic source — a face whose every glyph is
  a unit square. Assert: a radial run's outline scales a point's across-offset by the room at
  *that point's* radius, so the top and bottom edges of one square come back different widths
  (the continuous taper glyph mode cannot draw); an arc run bends — a point further along the
  run has a larger angle and the same radius; a run whose face lacks one character returns
  `null` so the whole part falls back; the emitted `d` starts with `M` and closes each contour.
- [ ] **Step 2: Run it** → fails.
- [ ] **Step 3: Implement** — `outline(run: PlacedRun, source: GlyphSource): string | null`.
  Flatten each contour to line segments (quadratics and cubics subdivided into
  `CURVE_STEPS = 8`), map every point through the run's warp, emit `M`/`L`/`Z`.
  Radial: local `(across, radius)` → `pointAt(mid, radius)` offset along the tangent by
  `across × taper(radius)`. Arc: local `(along, height)` → `pointAt(mid + along / (2π ×
  (baseline + height)), baseline + height)`.
- [ ] **Step 4: Run the tests** — pass.
- [ ] **Step 5: Commit** — `feat(slice): warp a run's outlines into the wedge it sits in`.

### Task 7: Getting a face into the pure layer

**Files:** Create `src/slice/fonts/load.ts`, `src/slice/fonts/load.test.ts`,
`src/wheel/useFaces.ts`, `src/wheel/useFaces.test.tsx`. Modify `src/wheel/Wheel.tsx`,
`src/slice/types.ts` (`SliceContext.outlines`). Add `opentype.js` to dependencies.

- [ ] **Step 1: Write the failing test** — `load.ts`: two requests for one face fetch once;
  a failed fetch resolves to null and does not retry forever; `sourceFor(id)` returns null
  until the parse lands. `useFaces`: given ids, it calls `document.fonts.load` for each and
  bumps its token when they resolve.
- [ ] **Step 2: Run them** → fail.
- [ ] **Step 3: Implement `load.ts`** — `requestFace(id)` (memoised promise, dynamic
  `import('opentype.js')`), `sourceFor(id): GlyphSource | null` reading the settled cache,
  and a per-face-per-char path memo.
- [ ] **Step 4: Implement `useFaces`** — takes the ids a wheel needs, requests each, and
  returns a token that changes when one lands so the measurer is retired and the wheel
  redraws.
- [ ] **Step 5: Wire `Wheel`** — collect the ids the resolved slices name, pass
  `outlines: sourceFor` into `SliceContext`.
- [ ] **Step 6: Run the suite** — pass.
- [ ] **Step 7: Commit** — `feat(fonts): parse a face on demand, once`.

### Task 8: `shape: 'outline'` draws

**Files:** Modify `src/slice/typeset.ts`, `src/slice/typeset.test.ts`.

- [ ] **Step 1: Write the failing test** — a part with `shape: 'outline'` and a source emits
  one `path` element; the same part with no source emits a `glyphRun`; the two agree on the
  run (same solve), so the glyph count and sizes are untouched by the shape.
- [ ] **Step 2: Run it** → fails.
- [ ] **Step 3: Implement** — after the solve, `part.shape === 'outline'` and
  `ctx.outlines?.(font)` both present → `outline(run, source)`; `null` from either falls back
  to `toGlyphs(run)`.
- [ ] **Step 4: Run the suite** — pass.
- [ ] **Step 5: Commit** — `feat(slice): draw a part's run as one warped shape`.

### Task 9: Baked specimens

**Files:** Create `scripts/specimens.mjs`, `src/slice/fonts/specimens.ts` (generated),
`src/slice/fonts/specimens.test.ts`.

- [ ] **Step 1: Write the failing test** — every catalogue id has a specimen; each is path
  data (`starts with M`), and the module imports nothing.
- [ ] **Step 2: Run it** → fails.
- [ ] **Step 3: Write `scripts/specimens.mjs`** — parse each downloaded `.ttf`, set one short
  run ("Wheel"), normalise to a fixed em height and a shared viewBox, write the module.
- [ ] **Step 4: Run it, run the tests** — pass.
- [ ] **Step 5: Commit** — `feat(fonts): bake a specimen for every face in the catalogue`.

### Task 10: The pickers

**Files:** Modify `src/editor/PartsField.tsx`, `src/editor/PartsField.test.tsx`,
`src/editor/ThemePanel.tsx`, `src/editor/ThemePanel.test.tsx`, `src/editor/Editor.css`.

- [ ] **Step 1: Write the failing test** — a part slot offers a face list grouped by class and
  a shape toggle; choosing a face writes `font` into the part; choosing "Theme default" clears
  it; the specimen for the selected face is rendered as an `<svg>` with its path.
- [ ] **Step 2: Run them** → fail.
- [ ] **Step 3: Implement** — a `FontField` used by both panels, specimens drawn inline.
- [ ] **Step 4: Run the suite** — pass.
- [ ] **Step 5: Commit** — `feat(editor): pick a face, and see it before you do`.

### Task 11: Look at it, then write it down

**Files:** Modify `docs/superpowers/specs/2026-08-15-composed-slices-design.md`,
`public/fonts/README.md`.

- [ ] **Step 1: Build and run** — `npm run build`, `npm run dev`, and look at a wheel in a
  browser: a roster in glyph mode, the same roster with the parts switched to outline, a
  script face (Great Vibes) in both shapes, and a face that lacks a character.
- [ ] **Step 2: Screenshot both shapes side by side** and check the seams the spec predicts —
  Monoton's inline strokes and Lobster's joins are the cases outline mode exists for.
- [ ] **Step 3: Settle the spec's two open questions from what the screenshots show** —
  whether a script face is worth warping, and whether `archedRim` needs it.
- [ ] **Step 4: Update the docs** — the deviations this plan locked in (TTF over WOFF2, Bevan
  over Anton), what shipped, and what the next reader needs.
- [ ] **Step 5: Commit** — `docs: record what outline mode draws and what it costs`.
