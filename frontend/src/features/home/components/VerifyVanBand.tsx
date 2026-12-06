/**
 * S-01 verify-a-van band (56px padding): short explanation + inline code form
 * that opens S-07 with the code already checked.
 */
import { useNavigate } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { Button, Icon, Input, Reveal, Section } from "@/design-system";
import { useI18n } from "@/i18n";
import { useId, useState, type FormEvent } from "react";
import { normalizeCode } from "@/lib/validation";

export function VerifyVanBand() {
  const { t } = useI18n();
  const to = useRoutePath();
  const navigate = useNavigate();
  const [code, setCode] = useState("");
  const inputId = useId();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = normalizeCode(code);
    navigate(value ? `${to("verifyVan")}?code=${encodeURIComponent(value)}` : to("verifyVan"));
  };

  return (
    <Section spacing="band" tone="blush" labelledBy="van-title">
      <Reveal className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-surface text-brand shadow-card">
            <Icon name="truck" size={28} />
          </span>
          <div className="flex max-w-xl flex-col gap-1">
            <h2 id="van-title" className="text-h3 font-semibold text-ink">
              {t.home.van.title}
            </h2>
            {/* muted grey on blush is below AA; ink at 80% stays soft and readable */}
            <p className="text-ink/80">{t.home.van.text}</p>
          </div>
        </div>
        <form onSubmit={onSubmit} className="flex w-full gap-2 lg:w-auto">
          <label htmlFor={inputId} className="sr-only">
            {t.van.form.label}
          </label>
          <Input
            id={inputId}
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={t.van.form.placeholder}
            dir="ltr"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className="uppercase lg:w-56"
          />
          <Button type="submit" leadingIcon="shield-check">
            {t.home.van.cta}
          </Button>
        </form>
      </Reveal>
    </Section>
  );
}
