/**
 * PlacesMap: Leaflet + OpenStreetMap tiles (free, no API key), with marker clustering
 * (leaflet.markercluster) so all 27 governorates stay readable at country zoom.
 * Loaded lazily by the page, so Leaflet only downloads on S-06.
 *
 * - Custom markers (red drop = centre, van = mobile unit), no image files.
 * - Popups are built with DOM text nodes (never innerHTML from data) and say
 *   "Demo data for testing only" on synthetic places.
 * - Fits all visible places; flies to the selected one (jumps instantly
 *   when the user prefers reduced motion), opening its cluster if needed.
 * - The map is always LTR (map tiles are not mirrored); the list next to it is
 *   the accessible alternative for screen-reader users.
 */
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import L from "leaflet";
import "leaflet.markercluster";
import { useEffect, useMemo, useRef } from "react";
import { MapContainer, TileLayer, useMap } from "react-leaflet";
import { interpolate, timeRange, useI18n, type Dictionary, type Lang } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { directionsUrl } from "../logic";
import type { Place } from "../types";

const EGYPT: L.LatLngTuple = [26.8, 30.8];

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

/** Cluster bubble in the brand colours, sized by how many places it holds. */
function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count < 10 ? 36 : count < 50 ? 44 : 52;
  return L.divIcon({
    className: "",
    html: `<span class="flex items-center justify-center rounded-full border-4 border-surface bg-brand-deep text-sm font-bold text-surface shadow-raised" style="width:${size}px;height:${size}px">${count}</span>`,
    iconSize: [size, size],
  });
}

/** Popup content with text nodes only (no HTML from the data). */
function popupContent(place: Place, t: Dictionary, lang: Lang): HTMLElement {
  const box = document.createElement("div");
  box.dir = lang === "ar" ? "rtl" : "ltr";
  box.className = "font-sans flex flex-col gap-1 text-sm";
  const line = (text: string, className = "m-0 text-muted") => {
    const p = document.createElement("p");
    p.className = className;
    p.style.margin = "0"; // Leaflet's popup CSS adds 1.3em margins to <p>
    p.textContent = text;
    box.append(p);
    return p;
  };
  const link = (href: string, text: string) => {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.className = "block font-semibold text-brand";
    a.textContent = text;
    box.append(a);
  };
  line(t.places.types[place.type], "m-0 text-xs font-semibold text-brand-deep");
  line(place.name[lang], "m-0 font-bold text-ink");
  if (place.is_demo) line(t.places.demo, "m-0 text-xs font-bold text-warning-strong");
  line(place.address[lang]);
  const hours = place.opens && place.closes ? timeRange(place.opens, place.closes) : null;
  line(
    place.date
      ? interpolate(t.places.schedule, { date: formatDate(place.date, lang), hours: hours ?? "" })
      : hours
        ? interpolate(t.places.everyDay, { hours })
        : t.places.callForHours,
  );
  if (place.code) line(`${t.places.code}: ${place.code}`);
  if (place.phone) link(`tel:${place.phone}`, place.phone);
  link(place.maps_url, t.places.googleMaps);
  link(directionsUrl(place), t.actions.directions);
  return box;
}

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

interface ClusterLayerProps {
  places: readonly Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
}

/** All markers in one cluster group; fits the visible places or zooms to the selected one. */
function ClusterLayer({ places, selectedId, onSelect }: ClusterLayerProps) {
  const map = useMap();
  const { t, lang } = useI18n();
  const markers = useRef(new Map<string, L.Marker>());
  const group = useMemo(
    () => L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 48, iconCreateFunction: clusterIcon }),
    [],
  );
  const select = useRef(onSelect);
  select.current = onSelect;

  // The map may start hidden (phone list view): re-measure whenever its box changes size.
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);

  useEffect(() => {
    map.addLayer(group);
    return () => {
      map.removeLayer(group);
    };
  }, [map, group]);

  // (Re)build the markers when the visible places or the language change.
  useEffect(() => {
    group.clearLayers();
    markers.current.clear();
    for (const place of places) {
      const marker = L.marker([place.lat, place.lng], { icon: markerIcon(place, false), title: place.name[lang], alt: place.name[lang] });
      marker.bindPopup(() => popupContent(place, t, lang));
      marker.on("click", () => select.current(place));
      markers.current.set(place.id, marker);
    }
    group.addLayers([...markers.current.values()]);
    if (places.length > 0) {
      const bounds = L.latLngBounds(places.map((p) => [p.lat, p.lng] as L.LatLngTuple));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13, animate: !prefersReducedMotion() });
    }
  }, [group, map, places, t, lang]);

  // Highlight the selected place and bring it into view (opening its cluster).
  useEffect(() => {
    for (const [id, marker] of markers.current) {
      const place = places.find((p) => p.id === id);
      if (place) marker.setIcon(markerIcon(place, id === selectedId));
    }
    const marker = selectedId ? markers.current.get(selectedId) : undefined;
    if (!marker) return;
    if (prefersReducedMotion()) {
      map.setView(marker.getLatLng(), 14);
      group.zoomToShowLayer(marker, () => marker.openPopup());
    } else {
      map.flyTo(marker.getLatLng(), 14, { duration: 0.6 });
      map.once("moveend", () => group.zoomToShowLayer(marker, () => marker.openPopup()));
    }
  }, [group, map, places, selectedId]);

  return null;
}

export interface PlacesMapProps {
  places: readonly Place[];
  selectedId: string | null;
  onSelect: (place: Place) => void;
}

/** Interactive, clustered map of donation places. Default export for React.lazy. */
export default function PlacesMap({ places, selectedId, onSelect }: PlacesMapProps) {
  const { t } = useI18n();
  return (
    <div dir="ltr" className="h-full overflow-hidden rounded-md border border-border" aria-label={t.places.mapLabel} role="region">
      <MapContainer center={EGYPT} zoom={6} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />
        <ClusterLayer places={places} selectedId={selectedId} onSelect={onSelect} />
      </MapContainer>
    </div>
  );
}
