/** Local vector illustration. Decorative, never used as route data. */
export function HarvestScene() {
  return (
    <svg
      className="harvest-scene"
      viewBox="0 0 500 240"
      aria-hidden="true"
      preserveAspectRatio="xMidYMax meet"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#0c594b" />
          <stop offset="1" stopColor="#75af85" />
        </linearGradient>
        <pattern
          id="row"
          width="18"
          height="20"
          patternUnits="userSpaceOnUse"
          patternTransform="skewX(-35)"
        >
          <rect width="9" height="20" fill="#fff2a6" opacity=".26" />
        </pattern>
        <g id="tree">
          <path d="M0 0v-24" stroke="#254839" strokeWidth="4" />
          <path d="M0-10Q-21-14 0-65Q21-14 0-10" fill="#083f35" />
          <path d="M0-14V-61Q18-18 0-14" fill="#246548" />
        </g>
        <g id="wheel">
          <circle r="16" fill="#0b302b" />
          <circle r="9" fill="#dce3c7" />
          <circle r="5" fill="#5e7d71" />
        </g>
        <g id="crate">
          <path d="M0 0h40v25H0z" fill="#b65b28" />
          <g fill="#ef7035">
            <circle cx="8" r="6" />
            <circle cx="20" cy="-3" r="7" />
            <circle cx="32" r="6" />
          </g>
          <path d="M0 2h40M0 12h40M0 22h40" stroke="#ffbc5e" strokeWidth="7" />
          <path d="M3 0v25M37 0v25" stroke="#de883a" strokeWidth="4" />
        </g>
      </defs>
      <rect width="500" height="240" fill="url(#sky)" />
      <circle cx="329" cy="96" r="68" fill="#fee3a0" opacity=".09" />
      <circle cx="329" cy="96" r="52" fill="#ffdc85" />
      <path
        d="M0 104Q55 53 132 96T267 104Q330 86 418 68T500 62V240H0"
        fill="#538e66"
      />
      <path d="M0 91Q125 77 248 122Q375 148 500 86V240H0" fill="#94b858" />
      <path d="M0 100Q153 105 320 160L500 92V240H0" fill="url(#row)" />
      <path d="M0 146Q75 85 221 145T500 110V240H0" fill="#36734c" />
      <path d="M0 118Q188 161 285 159T500 132V240H0" fill="#759e42" />
      <path
        d="M0 135L499 181M99 142L450 195M285 160L500 205"
        stroke="#bad371"
        strokeWidth="6"
        fill="none"
      />
      {[64, 82, 116, 414, 437, 479].map((x, i) => (
        <use
          href="#tree"
          key={x}
          transform={
            "translate(" +
            x +
            " " +
            (146 + i * 2) +
            ") scale(" +
            (i % 2 ? 0.9 : 1.3) +
            ")"
          }
        />
      ))}
      <path d="M0 170Q130 166 500 180V240H0Z" fill="#174e39" />
      <path d="M0 187L500 191V213H0Z" fill="#c5bf92" />
      <path
        d="M0 204H500"
        stroke="#fff6ca"
        strokeDasharray="22 16"
        strokeWidth="2"
      />
      <ellipse cx="270" cy="194" rx="143" ry="7" fill="#184536" opacity=".42" />
      <g transform="translate(159 107)">
        {[0, 43, 86].map((x) => (
          <g key={x}>
            <use href="#crate" x={x} y="13" />
            <use href="#crate" x={x} y="40" />
          </g>
        ))}
        <path d="M-5 34h137v41H-5z" fill="#fff3cc" />
        <path d="M-5 41H132M-5 62H132" stroke="#e4d7aa" strokeWidth="4" />
        <path d="M135 6h42l22 35v34h-64z" fill="#efab34" />
        <path d="M143 13h29l15 27h-44z" fill="#11473e" />
        <path d="M157 13v27" stroke="#edb64b" strokeWidth="3" />
        <path d="M0 74H205" stroke="#11382e" strokeWidth="9" />
        <rect x="188" y="54" width="11" height="8" rx="3" fill="#fff8df" />
        <use href="#wheel" x="26" y="76" />
        <use href="#wheel" x="167" y="76" />
        <text
          x="63"
          y="56"
          fontSize="14"
          fill="#086549"
          fontWeight="800"
          textAnchor="middle"
        >
          AgroGrid
        </text>
      </g>
      <path d="M0 208Q144 231 278 222T500 205V240H0" fill="#0f402f" />
      <path
        d="M176 51q7-5 14 3q6-8 14-5M222 36q6-4 11 3q6-6 11-4M390 42q5-3 10 3q5-7 10-4"
        stroke="#d3eec6"
        fill="none"
        strokeWidth="2"
      />
    </svg>
  );
}
