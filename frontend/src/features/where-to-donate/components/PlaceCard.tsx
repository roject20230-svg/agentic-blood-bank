/**
 * PlaceCard: one donation place: kind and live status, name, address, hours,
 * van code (with a "verify" link) and actions. Used on S-06 and the home preview.
 */
import { Link } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Badge, Card, Icon, type BadgeTone } from "@/design-system";
import { interpolate, timeRange, useI18n } from "@/i18n";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { directionsUrl, placeStatus } from "../logic";
import type { Place, PlaceStatus } from "../types";

const STATUS_TONE: Record<PlaceStatus, BadgeTone> = {
  open: "success",
  today: "gold",
  upcoming: "info",
  closed: "neutral",
};

export interface PlaceCardProps {
  place: Place;
  /** Highlighted (selected on the map). */
  selected?: boolean;
  /** Show the "Show on map" button (full page only). */
  onShowOnMap?: (place: Place) => void;
  headingLevel?: "h2" | "h3";
}

/** A donation place summary card. */
export function PlaceCard({ place, selected = false, onShowOnMap, headingLevel: Heading = "h3" }: PlaceCardProps) {
  const { t, lang } = useI18n();
  const to = useRoutePath();
  const status = placeStatus(place);
  const when = place.date
    ? interpolate(t.places.schedule, { date: formatDate(place.date, lang), hours: timeRange(place.opens, place.closes) })
    : interpolate(t.places.everyDay, { hours: timeRange(place.opens, place.closes) });

  return (
    <Card
      as="article"
      interactive
      padding="sm"
      className={cn("flex h-full flex-col gap-3", selected && "outline-2 outline-offset-2 outline-brand")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={place.kind === "centre" ? "brand" : "neutral"} size="sm">
          <Icon name={place.kind === "centre" ? "drop" : "truck"} size={14} />
          {t.places.kind[place.kind]}
        </Badge>
        <Badge tone={STATUS_TONE[status]} size="sm" dot>
          {t.places.status[status]}
        </Badge>
      </div>
      <Heading className="text-lg font-semibold text-ink">{place.name[lang]}</Heading>
      <ul className="flex flex-col gap-1.5 text-sm text-muted">
        <li className="flex items-start gap-2">
          <Icon name="map-pin" size={16} className="mt-0.5 text-brand" />
          {place.address[lang]}
        </li>
        <li className="flex items-start gap-2">
          <Icon name="clock" size={16} className="mt-0.5 text-brand" />
          <span>{when}</span>
        </li>
        {place.code && (
          <li className="flex items-center gap-2">
            <Icon name="shield-check" size={16} className="text-brand" />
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
      </ul>
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-2 pt-1 text-sm font-semibold">
        {onShowOnMap && (
          <button type="button" onClick={() => onShowOnMap(place)} className="inline-flex items-center gap-1.5 text-brand hover:text-brand-deep">
            <Icon name="map-pin" size={16} />
            {t.actions.showOnMap}
          </button>
        )}
        <a
          href={directionsUrl(place)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-brand hover:text-brand-deep"
        >
          <Icon name="external-link" size={16} />
          {t.actions.directions}
        </a>
      </div>
    </Card>
  );
}
