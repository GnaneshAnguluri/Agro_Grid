import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useRef, useEffect, useState } from "react";
import { places, placeName } from "../../public/i18n.js";
import { map } from "../../public/map.js";
import { Map, MapPinned } from "lucide-react";
import type { State, Plan } from "./client";
import { clock } from "./client";
const coords = (id: string): L.LatLngTuple => {
  const p = places[id as keyof typeof places];
  return [p.lat, p.lng];
};
export function TripMap({ s, p, lang }: { s: State; p: Plan; lang: string }) {
  const [failed, mark] = useState(false),
    [geo, toggle] = useState(false),
    el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!geo || !el.current) return;
    const m = L.map(el.current).fitBounds(Object.keys(places).map(coords), {
      padding: [20, 20],
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    })
      .on("tileerror", () => {
        mark(true);
        toggle(false);
      })
      .addTo(m);
    for (const id of Object.keys(places))
      L.circleMarker(coords(id), {
        radius: 7,
        color: "white",
        fillColor: id === p.id ? "#e59915" : "#086849",
        fillOpacity: 1,
      })
        .bindTooltip(placeName(id, lang), { permanent: true })
        .addTo(m);
    for (const key of Object.keys(s.roads))
      L.polyline(key.match(/[A-Z]\d?/g)!.map(coords), {
        color: s.closed.includes(key)
          ? "#cc4b40"
          : p.path.includes(key)
            ? "#087550"
            : "#7b8b88",
        dashArray: p.path.includes(key) ? undefined : "6 6",
      }).addTo(m);
    if (s.position)
      L.circleMarker([s.position.lat, s.position.lng], {
        color: Date.now() / 1000 - s.position.measured > 120 ? "gray" : "blue",
      })
        .bindTooltip(s.vehicle)
        .addTo(m);
    return () => {
      m.remove();
    };
  }, [geo, p.id, s.revision, s.position?.measured, lang]);
  return (
    <>
      <div className="head">
        <h2>
          <Map /> {lang === "hi" ? "मार्ग" : "Route overview"}
        </h2>
        <button
          onClick={() => {
            mark(false);
            toggle(!geo);
          }}
        >
          <MapPinned size={16} />
          {geo ? "Diagram" : "Street map"}
        </button>
      </div>
      {failed && (
        <div className="map-fallback">
          Street tiles unavailable. Showing the route diagram.
        </div>
      )}
      {geo ? (
        <div ref={el} style={{ height: 335 }} />
      ) : (
        <div
          className="drawing"
          dangerouslySetInnerHTML={{ __html: map(s, p, lang) }}
        />
      )}
      <div className="line">
        {p.eta
          ? [
              (p.nodes[0] === "D" ? "Depot " : p.nodes[0] + " ") +
                clock(s.depart),
              ...p.stops
                .filter((l) => !s.picked?.[l.id])
                .map((l) => l.name + " " + clock(l.time)),
              "Mandi " + p.id + " " + clock(p.eta),
            ].join(" → ")
          : "No route available"}
      </div>
      <small className="legend">
        Illustrative links ·{" "}
        {p.margin == null ? "No path" : p.margin + " min margin"} · Cutoff{" "}
        {clock(p.cut)}
      </small>
    </>
  );
}
