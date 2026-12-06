/** S-01 "Where to donate" preview: the centre + the next two mobile visits (gap 32px). */
import { useMemo } from "react";
import { useRoutePath } from "@/app/paths";
import { ButtonLink, Section, SectionHeader, Skeleton, Stagger, StaggerItem } from "@/design-system";
import { PlaceCard, placeStatus, sortPlaces, usePlaces } from "@/features/where-to-donate";
import { useI18n } from "@/i18n";

export function PlacesPreview() {
  const { t } = useI18n();
  const to = useRoutePath();
  const places = usePlaces();
  const preview = useMemo(() => {
    const now = new Date();
    const upcoming = (places.data ?? []).filter((p) => placeStatus(p, now) !== "closed" || p.kind === "centre");
    const sorted = sortPlaces(upcoming, now);
    return sorted.slice(0, 3);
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
          <ButtonLink to={to("whereToDonate")} variant="outline" trailingIcon="arrow-right">
            {t.home.places.cta}
          </ButtonLink>
        }
      />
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
    </Section>
  );
}
