# Composed slices — handoff

**What this is:** what the build of `docs/superpowers/specs/2026-08-15-composed-slices-design.md`
settled or learned that neither the spec nor the code says. The work landed on `main`; open items
are in `docs/TODO.md`.

## Decided, so don't re-litigate

**`placeAlongRadius` and `placeAlongArc` keep their small duplication.** The solves differ
enough — multi-pass fan versus single-shot size — that sharing would add indirection
without removing complexity. No fourth orientation is planned.

Not a bug: a part banded inside the hub's radius is painted over by the hub. The spec already
says type belongs in the outer half.

## Traps

**A test that measures the drawing with the layout's own assumption proves nothing.** The
solve reserved 0.72 em across the wedge for a quarter-turned glyph and the face painted up
to 0.99, so filled runs crossed their wedge's edges. Written with `GLYPH_EXTENT` on both
sides, the test that was meant to catch it reported no overflow at all. Before trusting a
geometry test, break the thing it checks and watch it fail — `outline.test.ts` was written
that way, one mutation per assertion.

**The test fixture's widths are deliberate and easy to trip over.** `WIDTHS` in
`typeset.test.ts` gives real advances only to `I` (0.28), `W` (0.95) and `M` (0.9);
everything else is a flat `0.5`. A test about per-glyph advance that does not use those
letters silently measures uniform widths and proves nothing.
