import { placeName, personName, roadLabel } from "./i18n.js";
const points = {
  D: [72, 245],
  P1: [177, 202],
  P2: [278, 244],
  P3: [357, 162],
  X: [465, 151],
  A: [550, 267],
  B: [666, 126],
  C: [559, 49],
  Y: [310, 44],
};
const curves = {
  DP1: "C107 232 98 185 177 202",
  P1P2: "C221 211 216 254 278 244",
  P2P3: "C340 235 302 184 357 162",
  P3X: "Q410 137 465 151",
  XA: "C515 165 491 254 550 267",
  XB: "C560 180 587 90 666 126",
  XC: "C521 144 496 66 559 49",
  XY: "C413 87 359 121 310 44",
  YC: "Q418 20 559 49",
};
let seed = 14;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let fields = "";
for (let x = -150; x < 900; x += 56)
  for (let y = -300; y < 550; y += 38) {
    const c = [
      "#dbe8c4",
      "#e8ebcb",
      "#cfe3bb",
      "#e6e9bb",
      "#d7e7ce",
      "#e9efda",
      "#d2e4b8",
    ][Math.floor(rand() * 7)];
    fields +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="55" height="37" fill="' +
      c +
      '"/>';
    if (rand() < 0.4)
      fields +=
        '<rect x="' +
        x +
        '" y="' +
        y +
        '" width="55" height="37" fill="url(#rows)"/>';
  }
let villages = "";
for (const [x, y] of Object.values(points))
  for (let i = 0; i < 45; i++) {
    const tree = i % 3 === 0;
    villages +=
      '<rect x="' +
      (x + rand() * 98 - 49) +
      '" y="' +
      (y + rand() * 70 - 35) +
      '" width="' +
      (tree ? 9 : 6) +
      '" height="9" rx="' +
      (tree ? 5 : 1) +
      '" fill="' +
      (tree ? "#a3ca91" : i % 2 ? "#d8c9ac" : "#fff8e8") +
      '"/>';
  }
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function map(s, plan, lang = "en") {
  let svg =
    '<svg viewBox="0 0 740 330" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Uttar Pradesh simulated road network"><defs><pattern id="rows" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M1 0V5" stroke="#99b878" opacity=".22"/></pattern></defs><g transform="rotate(-16 360 160)">' +
    fields +
    "</g>";
  svg +=
    '<path fill="none" stroke="#9ed4e6" stroke-width="19" d="M100 -15C85 100 276 30 265 158S475 208 416 350"/><path fill="none" stroke="#fffdf2" stroke-width="5" d="M0 95Q104 58 177 202T450 300L740 200M220 0L357 162L550 267L590 340M610 0L666 126L730 320M0 313L310 44L245 0M76 0L72 245L0 268M740 24L559 49L550 267"/>' +
    villages;
  for (const [edge, curve] of Object.entries(curves)) {
    const start = points[edge.match(/[A-Z]\d?/)[0]],
      d = "M" + start + curve;
    const closed = s.closed.includes(edge),
      on = !!(plan.stops?.length && plan.path?.includes(edge));
    svg +=
      "<g><title>" +
      esc(edge) +
      " · " +
      esc(roadLabel(edge, lang)) +
      " · " +
      esc(s.roads[edge]) +
      ' min</title><path d="' +
      d +
      '" fill="none" stroke="white" stroke-width="10"/><path d="' +
      d +
      '" fill="none" stroke="' +
      (closed ? "#cd4437" : on ? "#08794f" : "#899992") +
      '" stroke-width="' +
      (on ? 6 : 3) +
      '" stroke-dasharray="' +
      (on && !closed ? "none" : "7 5") +
      '"/></g>';
  }
  for (const [k, [x, y]] of Object.entries(points)) {
    const farm = k.startsWith("P"),
      market = "ABC".includes(k),
      active = k === plan.id && !plan.reason;
    const place = placeName(k, lang);
    const farmers = farm
      ? s.lots
          .filter((l) => l.node === k)
          .map((l) => personName(l.name, lang))
          .join(", ")
      : "";
    const name = farm ? (farmers ? `${farmers} · ${place}` : place) : place;
    const w = Math.max(54, name.length * 6.8 + 18);
    const boxX = Math.max(-x + 6, Math.min(734 - x - w, -w / 2));
    svg +=
      '<g transform="translate(' +
      x +
      " " +
      y +
      ')" text-anchor="middle" font-weight="700" font-size="13"><circle r="' +
      ("XY".includes(k) ? 6 : 16) +
      '" fill="' +
      (market
        ? active
          ? "#f7ad32"
          : "#465960"
        : farm
          ? "#08794f"
          : "#203b34") +
      '" stroke="white" stroke-width="3"/><text y="5" fill="' +
      (active ? "#352605" : "white") +
      '">' +
      (farm ? k[1] : "XY".includes(k) ? "" : k) +
      '</text><g transform="translate(0 ' +
      ("P1 P3 X Y C B".split(" ").includes(k) && k !== "P1"
        ? 32
        : k === "P1"
          ? -34
          : 33) +
      ')"><rect x="' +
      boxX +
      '" y="-13" width="' +
      w +
      '" height="25" rx="6" fill="' +
      (active ? "#ffe9b2" : "white") +
      '"/><text x="' +
      (boxX + w / 2) +
      '" y="5" fill="#233831">' +
      esc(name) +
      "</text></g></g>";
  }
  return svg + "</svg>";
}
