# TODO

- **Not registered with alpo**, so weasel, blits and blinken releases don't reach it on their own (read 2026-11-25). Closes when `alpo` lists it.

- **Nothing reads the wheel mix's `dark` channel** since the clicker kept ticking in the dark (`0934914`).
  Either something should paint it or the voice goes. (from the blits migration)

- **The wedge panel is machinery with no user.** The `wof` look turned `panel` off (the gloss plate over each
  wedge), so the `panel` part, `.wheel__panel`, `metrics.panel` and their tests are now reachable only by a look
  that does not exist (`panelPath` itself also draws the studio's wedge preview). Either a second look wants it
  or it goes; nothing in between is worth carrying. (from the composed-slices build)

- **A look cannot be given a face from the editor.** `Theme.font` is authored in code, like the rest of a
  look, and only a part's face is editable. That is a UI gap, not a data one. (from the composed-slices build)

- **Author a pool in the editor.** A preset's `pool` (candidate wedges, how many to draw, and affinity groups) is
  read, kept, and drawn at load, but the editor has no controls for it. It shows a pooled preset's static
  `segments` only, which for the wheel-of-D sample is none, and saving keeps the pool untouched. Wanted: a pool
  section listing candidates like the wedge list, a draw count, and affinity groups with their boost, plus a
  "draw again" preview.

## Audio

- **(P3) [maintainer] The flapper has exactly one sound.** `createClicker()` in
  `src/wheel/flapperAudio.ts` synthesizes a single square-wave tick; no preset or theme can pick
  another. Wanted: several flapper sounds to choose from (more synthesized voices, samples, or both),
  chosen per preset or theme in the editor. Picking the sounds is the maintainer's ear.
  Closes when the editor offers at least three flapper sounds and the chosen one plays on spin.
- **(P2) [maintainer] Flapper songs are hidden behind a flag.** The show page only offers them with
  `songs` in the hash query (`#/?songs`), via `songsEnabled()` in `src/flapper/enabled.ts`, so the
  meeting screen keeps its controls while the feature is unfinished (2026-11-05). Closes when the
  feature is done and the flag is removed.
- **An audio layer**, not yet designed. The clicker (`src/wheel/flapperAudio.ts`) and the outage
  (`src/outage/fx.ts`, plus magicsmoke's overlay) each make sound on their own, and `Reveal.sound`, a URL that
  `preset/read/wedges.ts` parses and the preset keeps, is never played. What a layer has to settle:
  - **One context, one owner.** The clicker and the outage each build an `AudioContext` and hold their own mute
    state. Whoever owns the context has to sit above both.
  - **Synthesis and samples together.** `Reveal.sound` needs loading, caching, and failing quietly when a sample
    404s, without the generated path paying for any of it.
  - **Unlock is a gesture, not a lifecycle.** `Wheel`'s one-time `pointerdown` listener unlocks only the clicker.
    The first gesture has to unlock every source, including ones that do not exist yet.
  - **Who else wants sound.** Spin start, the settle, the landing sting, a trick firing, a wedge arriving or
    leaving. Each is an event some layer already knows about; none of them can reach audio today.
  - **Mute versus volume.** `setMuted` is a boolean. Per-source levels (ticks under a sting) need a mix, and an
    operator running a show wants one master control.
  - Whether it is a hook, a module with a singleton, or a context provider is open, and depends on whether
    anything outside `Wheel` ends up needing to trigger a sound directly.
