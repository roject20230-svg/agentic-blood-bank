/** Style guide: buttons, navigation links, badges and blood group tags. */
import { LayoutGroup } from "motion/react";
import { useRoutePath } from "@/app/paths";
import {
  BLOOD_GROUPS,
  Badge,
  BloodGroupTag,
  Button,
  NavLink,
  type BadgeTone,
  type ButtonVariant,
} from "@/design-system";
import { useI18n } from "@/i18n";
import { Caption, StyleSection } from "../StyleSection";

const VARIANTS: Exclude<ButtonVariant, "outline-light">[] = ["primary", "secondary", "outline", "ghost", "gold", "danger"];
const TONES: BadgeTone[] = ["neutral", "brand", "success", "warning", "danger", "gold", "info"];

export function ButtonSection() {
  const { t } = useI18n();
  const b = t.styleGuide.buttons;
  return (
    <StyleSection id="buttons" title={t.styleGuide.sections.buttons}>
      <Caption>{t.styleGuide.captions.variants}</Caption>
      <div className="mb-6 flex flex-wrap gap-3">
        {VARIANTS.map((variant) => (
          <Button key={variant} variant={variant}>
            {b[variant]}
          </Button>
        ))}
        <span className="rounded-md bg-deep p-2">
          <Button variant="outline-light">{b.outlineLight}</Button>
        </span>
      </div>
      <Caption>{t.styleGuide.captions.sizesIcons}</Caption>
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <Button size="sm">{b.small}</Button>
        <Button size="md">{b.medium}</Button>
        <Button size="lg">{b.large}</Button>
        <Button variant="outline" leadingIcon="map-pin">
          {b.withIcon}
        </Button>
        <Button trailingIcon="arrow-right">{b.primary}</Button>
      </div>
      <Caption>{t.styleGuide.captions.states}</Caption>
      <div className="flex flex-wrap items-center gap-3">
        <Button loading>{b.loading}</Button>
        <Button disabled>{b.disabled}</Button>
        <Button variant="outline" disabled>
          {b.disabled}
        </Button>
      </div>
    </StyleSection>
  );
}

export function NavigationSection() {
  const { t } = useI18n();
  const to = useRoutePath();
  // Real routes: this page is the active one. Click another link to watch the underline slide.
  const links = [
    { to: to("home"), label: t.nav.home, end: true },
    { to: to("styleGuide"), label: t.styleGuide.title },
    { to: to("eligibility"), label: t.nav.eligibility },
  ];
  return (
    <StyleSection id="navigation" title={t.styleGuide.sections.navigation}>
      <LayoutGroup id="style-guide-nav">
        <ul className="flex flex-wrap gap-6">
          {links.map((link) => (
            <li key={link.to}>
              <NavLink to={link.to} end={link.end}>
                {link.label}
              </NavLink>
            </li>
          ))}
        </ul>
      </LayoutGroup>
    </StyleSection>
  );
}

export function BadgeSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="badges" title={t.styleGuide.sections.badges}>
      <div className="mb-4 flex flex-wrap gap-3">
        {TONES.map((tone) => (
          <Badge key={tone} tone={tone}>
            {t.styleGuide.badges[tone]}
          </Badge>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        {TONES.map((tone) => (
          <Badge key={tone} tone={tone} size="sm" dot>
            {t.styleGuide.badges[tone]}
          </Badge>
        ))}
      </div>
    </StyleSection>
  );
}

export function BloodGroupSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="blood-groups" title={t.styleGuide.sections.bloodGroups}>
      <Caption>{t.styleGuide.captions.softSolid}</Caption>
      <div className="mb-4 flex flex-wrap gap-2">
        {BLOOD_GROUPS.map((group) => (
          <BloodGroupTag key={group} group={group} />
        ))}
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        {BLOOD_GROUPS.map((group) => (
          <BloodGroupTag key={group} group={group} variant="solid" />
        ))}
      </div>
      <Caption>{t.styleGuide.captions.sizesStatus}</Caption>
      <div className="flex flex-wrap items-center gap-3">
        <BloodGroupTag group="O-" size="sm" status="critical" />
        <BloodGroupTag group="A+" status="ok" />
        <BloodGroupTag group="B-" size="lg" status="low" variant="solid" />
      </div>
    </StyleSection>
  );
}
