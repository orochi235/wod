/**
 * The named paints a theme's tokens select with `url(#…)`. A gradient cannot be
 * written as a custom property, so the theme chooses among these rather than
 * describing one. Ids are fixed: the app renders one wheel.
 */
export function WheelPaints() {
  return (
    <defs>
      <radialGradient id="wheel-gold" cx="42%" cy="16%" r="88%">
        <stop offset="0%" stopColor="#fff6cf" />
        <stop offset="30%" stopColor="#f0c651" />
        <stop offset="58%" stopColor="#b8871f" />
        <stop offset="82%" stopColor="#7d570f" />
        <stop offset="100%" stopColor="#4b330a" />
      </radialGradient>
      <linearGradient id="wheel-chrome" x1="0" y1="0" x2="0.25" y2="1">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="30%" stopColor="#d5dde7" />
        <stop offset="52%" stopColor="#5e6874" />
        <stop offset="72%" stopColor="#aab4c1" />
        <stop offset="100%" stopColor="#f2f6fa" />
      </linearGradient>
      <radialGradient id="wheel-hub" cx="36%" cy="28%" r="82%">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="26%" stopColor="#dbe2ea" />
        <stop offset="58%" stopColor="#767f8c" />
        <stop offset="100%" stopColor="#242931" />
      </radialGradient>
      <linearGradient
        id="wheel-gloss"
        gradientUnits="objectBoundingBox"
        x1="0"
        y1="0"
        x2="0.6"
        y2="1"
      >
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="45%" stopColor="#f4efe2" />
        <stop offset="100%" stopColor="#cfc8b8" />
      </linearGradient>
      <linearGradient id="wheel-sheen" x1="0.1" y1="0" x2="0.75" y2="1">
        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
        <stop offset="34%" stopColor="#ffffff" stopOpacity="0.09" />
        <stop offset="58%" stopColor="#000000" stopOpacity="0.06" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.34" />
      </linearGradient>
      <radialGradient id="wheel-inner" cx="50%" cy="50%" r="50%">
        <stop offset="76%" stopColor="#000000" stopOpacity="0" />
        <stop offset="93%" stopColor="#000000" stopOpacity="0.3" />
        <stop offset="100%" stopColor="#000000" stopOpacity="0.62" />
      </radialGradient>
    </defs>
  )
}
