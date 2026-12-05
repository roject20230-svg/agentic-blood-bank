/**
 * PlacesMap: Leaflet + OpenStreetMap tiles (free, no API key).
 * Loaded lazily by the page, so Leaflet's ~45 KB only downloads on S-06.
 *
 * - Custom markers (red drop = centre, van = mobile unit), no image files.
 * - Fits all visible places; flies to the selected one (jumps instantly
 *   when the user prefers reduced motion).
 * - The map is always LTR (map tiles are not mirrored); the list next to it is
 *   the accessible alternative for screen-reader users.
 */
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useEffect, useMemo } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import { useI18n } from "@/i18n";
import { directionsUrl } from "../logic";
import type { Place } from "../types";

const CAIRO: L.LatLngTuple = [30.0444, 31.2357];

const ICON_SVG = {
  centre:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 3c3.5 4.5 6 7.8 6 11a6 6 0 0 1-12 0c0-3.2 2.5-6.5 6-11z"/></svg>',
  mobile:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>',
};

function markerIcon(place: Place, selected: boolean): L.DivIcon {
  const tone = place.kind === "centre" ? "bg-brand text-surface" : "bg-surface text-brand border-2 border-brand";
  const ring = selected ? " ring-4 ring-artery scale-110" : "";
  return L.divIcon({
    className: "",
    html: `<span class="flex size-9 items-center justify-center rounded-full shadow-raised transition-transform ${tone}${ring}">${ICON_SVG[place.kind]}</span>`,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Keep the view on the visible places, or on the selected one. */
function ViewController({ places, selected }: { places: readonly Place[]; selected: Place | null }) {
  const map = useMap();
  // The map may start hidden (phone list view): re-measure whenever its box changes size.
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useEffect(() => {
    if (selected) {
      const target: L.LatLngTuple = [selected.lat, selected.lng];
      if (prefersReducedMotion()) map.setView(target, 14);
      else map.flyTo(target, 14, { duration: 0.6 });
      return;
    }
    if (places.length === 0) return;
    const bounds = L.latLngBounds(places.map((p) => [p.lat, p.lng] as L.LatLngTuple));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: !prefersReducedMotion() });
  }, [map, places, selected]);
  return null;
}

export interface PlacesMapProps {
  places: readonly Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
}

/** Interactive map of donation places. Default export for React.lazy. */
export default function PlacesMap({ places, selectedId, onSelect }: PlacesMapProps) {
  const { t, lang } = useI18n();
  const selected = useMemo(() => places.find((p) => p.id === selectedId) ?? null, [places, selectedId]);

  return (
    <div dir="ltr" className="h-full overflow-hidden rounded-md border border-border" aria-label={t.places.mapLabel} role="region">
      <MapContainer center={CAIRO} zoom={11} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        {places.map((place) => (
          <Marker
            key={place.id}
            position={[place.lat, place.lng]}
            icon={markerIcon(place, place.id === selectedId)}
            title={place.name[lang]}
            alt={place.name[lang]}
            eventHandlers={{ click: () => onSelect(place) }}
          >
            <Popup>
              <div dir={lang === "ar" ? "rtl" : "ltr"} className="font-sans">
                <p className="m-0 font-bold text-ink">{place.name[lang]}</p>
                <p className="m-0 text-muted">{place.address[lang]}</p>
                <a href={directionsUrl(place)} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand">
                  {t.actions.directions}
                </a>
              </div>
            </Popup>
          </Marker>
        ))}
        <ViewController places={places} selected={selected} />
      </MapContainer>
    </div>
  );
}
