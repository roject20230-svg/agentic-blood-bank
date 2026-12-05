/** Style guide: colors, typography, logo and icons (the foundations). */
import { COLOR_TOKENS, ICON_NAMES, Icon, Logo } from "@/design-system";
import { useI18n } from "@/i18n";
import { Caption, StyleSection } from "../StyleSection";

/** Swatches read their color from the token CSS variable: no color is repeated here. */
export function ColorSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="colors" title={t.styleGuide.sections.colors}>
      <div className="flex flex-col gap-6">
        {Object.entries(COLOR_TOKENS).map(([group, names]) => (
          <div key={group}>
            <Caption>{t.styleGuide.captions[group as keyof typeof COLOR_TOKENS]}</Caption>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              {names.map((name) => (
                <li key={name} className="overflow-hidden rounded-md border border-border bg-surface">
                  <span className="block h-14" style={{ background: `var(--color-${name})` }} />
                  <code className="block px-3 py-2 text-xs text-ink" dir="ltr">
                    {name}
                  </code>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </StyleSection>
  );
}

export function TypographySection() {
  const { t } = useI18n();
  const type = t.styleGuide.type;
  return (
    <StyleSection id="typography" title={t.styleGuide.sections.typography}>
      <div className="flex flex-col gap-4">
        <p className="text-5xl font-extrabold text-brand">{type.display}</p>
        <p className="text-4xl font-extrabold">{type.h1}</p>
        <p className="text-2xl font-bold">{type.h2}</p>
        <p className="text-xl font-bold">{type.h3}</p>
        <p className="max-w-2xl text-base">{type.body}</p>
        <p className="text-sm text-muted">{type.small}</p>
      </div>
    </StyleSection>
  );
}

export function LogoSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="logo" title={t.styleGuide.sections.logo}>
      <Caption>{t.styleGuide.captions.logoVariants}</Caption>
      <div className="flex flex-wrap items-center gap-8">
        <Logo />
        <Logo variant="3d" withWordmark={false} size={96} />
        <Logo variant="icon" withWordmark={false} size={32} />
        <span className="rounded-md bg-brand p-4">
          <Logo variant="reverse" size={40} inverted />
        </span>
        <span className="rounded-md bg-ink p-4">
          <Logo inverted />
        </span>
      </div>
    </StyleSection>
  );
}

export function IconSection() {
  const { t } = useI18n();
  return (
    <StyleSection id="icons" title={t.styleGuide.sections.icons}>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-8">
        {ICON_NAMES.map((name) => (
          <li key={name} className="flex flex-col items-center gap-2 rounded-md border border-border bg-surface p-3 text-ink">
            <Icon name={name} size={24} />
            <code className="text-[11px] text-muted" dir="ltr">
              {name}
            </code>
          </li>
        ))}
      </ul>
    </StyleSection>
  );
}
