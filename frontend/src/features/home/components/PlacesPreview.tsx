/**
 * S-01 "Where to donate" preview: the main centre + the next two mobile visits (gap 32px).
 * The list (350+ places in 27 governorates) is fetched only when this section nears the
 * screen, so the first paint of the home page does not pay for it.
 */
import { useMemo } from "react";
import { useRoutePath } from "@/app/paths";
import {
  ButtonLink,
  Section,
  SectionHeader,
  Skeleton,
  Stagger,
  StaggerItem,
  useNearViewport,
} from "@/design-system";
// Direct imports, not the feature's index: the index also exports WhereToDonatePage,
// which would pull the whole S-06 page into the home page's first download.
import { PlaceCard } from "@/features/where-to-donate/components/PlaceCard";
import { usePlaces } from "@/features/where-to-donate/hooks/usePlaces";
import { placeStatus, sortPlaces } from "@/features/where-to-donate/logic";
import { useI18n } from "@/i18n";

export function PlacesPreview() {
  const { t } = useI18n();
  const to = useRoutePath();
  const [ref, near] = useNearViewport<HTMLDivElement>();
  const places = usePlaces({ enabled: near });
  const preview = useMemo(() => {
    const now = new Date();
    const sorted = sortPlaces(places.data ?? [], now);
    const centre =
      sorted.find((p) => p.type === "main_centre") ??
      sorted.find((p) => p.kind === "centre");
    const visits = sorted
      .filter((p) => p.kind === "mobile" && placeStatus(p, now) !== "closed")
      .slice(0, 2);
    return centre ? [centre, ...visits] : visits;
  }, [places.data]);

  return (
    <Section tone="soft" labelledBy="places-title">
      <SectionHeader
        id="places-title"
        eyebrow={t.home.places.eyebrow}
        title={t.home.places.title}
        lead={t.home.places.lead}
        gap={32}
        action={
          <ButtonLink
            to={to("whereToDonate")}
            variant="outline"
            trailingIcon="arrow-right"
          >
            {t.home.places.cta}
          </ButtonLink>
        }
      />
      <div ref={ref}>
        {places.isPending ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((key) => (
              <Skeleton key={key} className="h-56" />
            ))}
          </div>
        ) : (
          <Stagger as="ul" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {preview.map((place) => (
              <StaggerItem as="li" key={place.id}>
                <PlaceCard place={place} />
              </StaggerItem>
            ))}
          </Stagger>
        )}
      </div>
    </Section>
  );
}
