# TODO

- **Not registered with alpo**, so weasel, blits and blinken releases don't reach it on their own (read 2026-11-25). Closes when `alpo` lists it.

- **Nothing reads the wheel mix's `dark` channel** since the clicker kept ticking in the dark (`0934914`).
  Either something should paint it or the voice goes. (from the blits migration)

- **The wedge panel is machinery with no user.** The `wof` look turned `panel` off (the gloss plate over each
  wedge), so `panelPath`, `.wheel__panel`, `metrics.panel` and their tests are now reachable only by a look
  that does not exist. Either a second look wants it or it goes; nothing in between is worth carrying. (from
  the composed-slices build)

- **A look cannot be given a face from the editor.** `Theme.font` is authored in code, like the rest of a
  look, and only a part's face is editable. That is a UI gap, not a data one. (from the composed-slices build)
