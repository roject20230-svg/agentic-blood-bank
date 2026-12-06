/**
 * S-06 Where to donate: filters + list of the centre and mobile-unit visits +
 * Leaflet map. Desktop shows list and map side by side; phones toggle between
 * them. Selecting a card flies the map to it; clicking a marker highlights the card.
 */
import { lazy, Suspense, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Alert, BLOOD_GROUPS, Button, Icon, PageHeader, SegmentedControl, Skeleton, Stagger, StaggerItem, type BloodGroup } from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { cn } from "@/lib/cn";
import { useDocumentTitle } from "@/lib/useDocumentTitle";
import { useMediaQuery } from "@/lib/useMediaQuery";
import { usePlaceFilters } from "../hooks/usePlaceFilters";
import { useFilteredPlaces, usePlaces } from "../hooks/usePlaces";
import type { Place } from "../types";
import { PlaceCard } from "./PlaceCard";
import { PlaceFiltersBar } from "./PlaceFiltersBar";

const PlacesMap = lazy(() => import("./PlacesMap"));

type View = "list" | "map";

export function WhereToDonatePage() {
  const { t, lang } = useI18n();
  useDocumentTitle(t.places.title, t.meta.siteName);
  const [filters, setFilters, clearFilters] = usePlaceFilters();
  // Blood group chosen on the home quick-start card (?group=O-): shown as a reassurance note.
  const [params] = useSearchParams();
  const groupParam = params.get("group");
  const group = BLOOD_GROUPS.includes(groupParam as BloodGroup) ? (groupParam as BloodGroup) : null;
  const query = usePlaces();
  const places = useFilteredPlaces(query.data, filters, lang);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<View>("list");
  // Phones show the list first: Leaflet (~46 KB) downloads only once the map is actually shown.
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const mapVisible = isDesktop || view === "map";

  const showOnMap = (place: Place) => {
    setSelectedId(place.id);
    setView("map");
  };

  return (
    <>
      <PageHeader title={t.places.title} lead={t.places.lead} />
      <div className="container-site flex flex-col gap-6 py-10 md:py-14">
        <PlaceFiltersBar filters={filters} onChange={(patch) => { setSelectedId(null); setFilters(patch); }} />

        {group && (
          <p className="flex items-start gap-2 rounded-md bg-blush px-4 py-3 text-sm text-brand-deep">
            <Icon name="drop" size={18} className="mt-0.5 shrink-0 text-brand" />
            {interpolate(t.places.groupNote, { group: `⁦${group.replace("-", "−")}⁩` })}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="font-semibold text-ink" aria-live="polite">
            {query.isSuccess && interpolate(t.places.results, { count: formatNumber(places.length, lang) })}
          </p>
          <SegmentedControl
            className="lg:hidden"
            label={t.places.view.label}
            hideLabel
            value={view}
            onChange={setView}
            options={[
              { value: "list", label: t.places.view.list },
              { value: "map", label: t.places.view.map },
            ]}
          />
        </div>

        {query.isError && (
          <Alert tone="danger" title={t.errors.loadFailed} action={<Button size="sm" variant="outline" onClick={() => query.refetch()}>{t.actions.tryAgain}</Button>} />
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className={cn(view === "map" && "hidden lg:block")}>
            {query.isPending ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" role="status" aria-busy="true" aria-label={t.a11y.loading}>
                {[0, 1, 2, 3].map((key) => (
                  <Skeleton key={key} className="h-52" />
                ))}
              </div>
            ) : places.length === 0 && query.isSuccess ? (
              <div className="flex flex-col items-start gap-3 rounded-md border border-dashed border-border-strong p-8">
                <p className="text-lg font-semibold text-ink">{t.places.empty.title}</p>
                <p className="text-muted">{t.places.empty.text}</p>
                <Button variant="outline" size="sm" onClick={clearFilters}>
                  {t.places.filters.clear}
                </Button>
              </div>
            ) : (
              <Stagger as="ul" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" key={places.map((p) => p.id).join()}>
                {places.map((place) => (
                  <StaggerItem as="li" key={place.id}>
                    <PlaceCard place={place} selected={place.id === selectedId} onShowOnMap={showOnMap} headingLevel="h2" />
                  </StaggerItem>
                ))}
              </Stagger>
            )}
          </div>

          <div className={cn("h-[60vh] min-h-96 lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)]", view === "list" && "hidden lg:block")}>
            {mapVisible && (
              <Suspense fallback={<Skeleton className="h-full w-full" />}>
                <PlacesMap places={places} selectedId={selectedId} onSelect={(place) => setSelectedId(place.id)} />
              </Suspense>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
