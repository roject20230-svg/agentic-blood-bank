/**
 * Hero quick-start card (S-01 → S-06): three numbered steps on a glass card
 * over the blood cells: 1) blood group (8 chips; groups needed now carry a red
 * dot), 2) governorate, 3) "Find the nearest place to donate", which opens
 * Where to donate with both filters in the URL (?group=O-&gov=cairo).
 * Safety: it only ever points to official places, never to people.
 */
import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useRoutePath } from "@/app/paths";
import { BloodGroupPicker, Button, Card, SelectField, type BloodGroup } from "@/design-system";
import { formatNumber, useI18n } from "@/i18n";
import { GOVERNORATES } from "@/lib/reference/governorates";
import { useBloodNeeds } from "../hooks/useHomeData";

/** A numbered step: the number in a small red circle, then its content. */
function Step({ n, children }: { n: number; children: ReactNode }) {
  const { lang } = useI18n();
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-surface">
        {formatNumber(n, lang)}
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </li>
  );
}

export function QuickStartCard() {
  const { t, lang } = useI18n();
  const q = t.home.quickStart;
  const to = useRoutePath();
  const navigate = useNavigate();
  const needs = useBloodNeeds();
  const [group, setGroup] = useState<BloodGroup | null>(null);
  const [governorate, setGovernorate] = useState("");

  const needed = useMemo(
    () => new Set((needs.data ?? []).filter((need) => need.status === "critical").map((need) => need.group)),
    [needs.data],
  );
  const options = useMemo(() => GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] })), [lang]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const query = new URLSearchParams();
    if (governorate) query.set("gov", governorate);
    if (group) query.set("group", group);
    const search = query.toString();
    navigate(`${to("whereToDonate")}${search ? `?${search}` : ""}`);
  };

  return (
    <Card variant="glass" padding="sm" className="w-full sm:w-80">
      <h2 className="text-base font-bold text-ink">{q.title}</h2>
      <form onSubmit={submit} className="mt-3">
        <ol className="flex flex-col gap-4">
          <Step n={1}>
            <BloodGroupPicker label={q.groupLabel} value={group} onChange={setGroup} needed={needed} hint={needed.size > 0 ? q.groupHint : undefined} />
          </Step>
          <Step n={2}>
            <SelectField
              label={q.governorateLabel}
              placeholder={q.allGovernorates}
              value={governorate}
              onChange={(event) => setGovernorate(event.target.value)}
              options={options}
            />
          </Step>
          <Step n={3}>
            <Button type="submit" fullWidth trailingIcon="arrow-right">
              {q.cta}
            </Button>
          </Step>
        </ol>
      </form>
    </Card>
  );
}
