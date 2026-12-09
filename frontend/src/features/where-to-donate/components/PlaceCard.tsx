/**
 * PlaceCard: one donation place: type, live status and (when synthetic) the demo badge,
 * name, address, hours (or "Call to confirm the hours"), phone, van code (with a "verify"
 * link), groups needed there, and actions: show on map, Google Maps, directions, source.
 * Used on S-06, the home preview and the donor home.
 */
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Badge, Card, Icon, type BadgeTone, type IconName } from "@/design-system";
import { interpolate, timeRange, useI18n } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { directionsUrl, placeStatus } from "../logic";
import type { Place, PlaceStatus, PlaceType } from "../types";

const STATUS_TONE: Record<PlaceStatus, BadgeTone> = {
  open: "success",
  today: "gold",
  upcoming: "info",
  closed: "neutral",
  unknown: "neutral",
};

const TYPE_STYLE: Record<PlaceType, { tone: BadgeTone; icon: IconName }> = {
  main_centre: { tone: "brand", icon: "drop" },
  regional_centre: { tone: "brand", icon: "hospital" },
  red_crescent: { tone: "brand", icon: "plus" },
  mobile_van: { tone: "neutral", icon: "truck" },
};

export interface PlaceCardProps {
  place: Place;
  /** Highlighted (selected on the map). */
  selected?: boolean;
  /** Show the "Show on map" button (full page only). */
  onShowOnMap?: (place: Place) => void;
  headingLevel?: "h2" | "h3";
}

/** "Demo data for testing only": shown on every synthetic place (cards, map, van check, admin). */
export function DemoBadge({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <Badge tone="warning" size="sm" className={className}>
      <Icon name="info" size={14} />
      {t.places.demo}
    </Badge>
  );
}

/** A donation place summary card. */
export function PlaceCard({ place, selected = false, onShowOnMap, headingLevel: Heading = "h3" }: PlaceCardProps) {
  const { t, lang } = useI18n();
  const to = useRoutePath();
  const status = placeStatus(place);
  const style = TYPE_STYLE[place.type];
  const hours = place.opens && place.closes ? timeRange(place.opens, place.closes) : null;
  const when = place.date
    ? interpolate(t.places.schedule, { date: formatDate(place.date, lang), hours: hours ?? "" })
    : hours
      ? interpolate(t.places.everyDay, { hours })
      : t.places.callForHours;

  return (
    <Card
      as="article"
      interactive
      padding="sm"
      className={cn("flex h-full flex-col gap-3", selected && "outline-2 outline-offset-2 outline-brand")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={style.tone} size="sm">
          <Icon name={style.icon} size={14} />
          {t.places.types[place.type]}
        </Badge>
        {status !== "unknown" && (
          <Badge tone={STATUS_TONE[status]} size="sm" dot>
            {t.places.status[status]}
          </Badge>
        )}
        {place.is_demo && <DemoBadge />}
      </div>
      <Heading className="text-lg font-semibold text-ink">{place.name[lang]}</Heading>
      <ul className="flex flex-col gap-1.5 text-sm text-muted">
        <li className="flex items-start gap-2">
          <Icon name="map-pin" size={16} className="mt-0.5 shrink-0 text-brand" />
          <span>
            {place.address[lang]}
            {place.coords_precision === "approximate_city" && <span className="block text-xs">{t.places.approximate}</span>}
          </span>
        </li>
        <li className="flex items-start gap-2">
          <Icon name="clock" size={16} className="mt-0.5 shrink-0 text-brand" />
          <span className={cn(!hours && "font-semibold text-ink")}>{when}</span>
        </li>
        {place.phone && (
          <li className="flex items-center gap-2">
            <Icon name="phone" size={16} className="shrink-0 text-brand" />
            <a href={`tel:${place.phone}`} className="font-semibold text-brand-deep underline-offset-2 hover:underline" dir="ltr">
              {place.phone}
            </a>
          </li>
        )}
        {place.code && (
          <li className="flex items-center gap-2">
            <Icon name="shield-check" size={16} className="shrink-0 text-brand" />
            {t.places.code}:
            <Link
              to={`${to("verifyVan")}?code=${place.code}`}
              className="font-bold text-brand-deep underline-offset-2 hover:underline"
              dir="ltr"
              title={t.places.verifyHint}
            >
              {place.code}
            </Link>
          </li>
        )}
        {place.needs.length > 0 && (
          <li className="flex flex-wrap items-center gap-1.5">
            <Icon name="drop" size={16} className="shrink-0 text-brand" />
            {t.places.neededDemo}:
            {place.needs.map((group) => (
              <span key={group} dir="ltr" className="rounded-sm bg-blush px-1.5 font-bold text-brand-deep">
                {group.replace("-", "−")}
              </span>
            ))}
          </li>
        )}
      </ul>
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-1 text-sm font-semibold">
        {onShowOnMap && (
          <button type="button" onClick={() => onShowOnMap(place)} className="inline-flex items-center gap-1.5 text-brand hover:text-brand-deep">
            <Icon name="map-pin" size={16} />
            {t.actions.showOnMap}
          </button>
        )}
        <a href={place.maps_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-brand hover:text-brand-deep">
          <Icon name="globe" size={16} />
          {t.places.googleMaps}
        </a>
        <a
          href={directionsUrl(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-brand hover:text-brand-deep"
        >
          <Icon name="external-link" size={16} />
          {t.actions.directions}
        </a>
        {place.source_url && (
          <a href={place.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-muted hover:text-brand">
            <Icon name="info" size={16} />
            {t.places.source}
          </a>
        )}
      </div>
    </Card>
  );
}
