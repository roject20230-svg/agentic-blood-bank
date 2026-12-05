/** S-31 Donors: search/filter list; a row opens the donor's profile and donation history. */
import { useEffect, useState } from "react";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { STAFF_PATHS, useDashPath } from "@/app/dashboard/paths";
import {
  BLOOD_GROUPS,
  Badge,
  BloodGroupTag,
  ButtonLink,
  Checkbox,
  DataTable,
  Input,
  SelectField,
  SidePanel,
  Skeleton,
  type Column,
} from "@/design-system";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { GOVERNORATES, governorateById } from "@/lib/reference/governorates";
import { useDebounced } from "@/lib/useDebounced";
import { useUrlState } from "@/lib/useUrlState";
import { useDonor, useDonors } from "../api";
import type { DonorRow } from "../types";
import { UnitStatusBadge, daysUntil, shortDate } from "./shared";

export function DonorsPage() {
  const { t, lang } = useI18n();
  const s = t.staff.donors;
  const dash = useDashPath();
  const state = useUrlState();
  const [search, setSearch] = useState(state.get("search"));
  const debounced = useDebounced(search);
  // Push the typed search to the URL once typing pauses (the guard prevents loops).
  useEffect(() => {
    if (debounced !== state.get("search")) state.set({ search: debounced });
  }, [debounced, state]);
  const donors = useDonors(state.query);
  const openCode = state.get("code") || null;

  const eligibleCell = (d: DonorRow) => {
    if (!d.next_eligible_date) return <Badge tone="success" size="sm">{s.now}</Badge>;
    return daysUntil(d.next_eligible_date) <= 0 ? (
      <Badge tone="success" size="sm">{s.now}</Badge>
    ) : (
      <span className="text-muted">{interpolate(s.from, { date: shortDate(d.next_eligible_date, lang) })}</span>
    );
  };

  const columns: Column<DonorRow>[] = [
    { key: "code", header: s.columns.code, sortKey: "donor_code", render: (d) => <span className="font-semibold" dir="ltr">{d.donor_code}</span> },
    { key: "name", header: s.columns.name, render: (d) => d.full_name },
    { key: "group", header: s.columns.group, render: (d) => (d.blood_group ? <BloodGroupTag group={d.blood_group} size="sm" /> : t.dashboard.common.none) },
    { key: "gov", header: s.columns.governorate, render: (d) => governorateById(d.governorate)?.name[lang] ?? d.governorate },
    { key: "last", header: s.columns.lastDonation, sortKey: "last_donation", render: (d) => (d.last_donation ? shortDate(d.last_donation, lang) : <span className="text-muted">{s.neverDonated}</span>) },
    { key: "next", header: s.columns.nextEligible, render: eligibleCell },
    { key: "count", header: s.columns.donations, sortKey: "donations_count", align: "end", render: (d) => formatNumber(d.donations_count, lang) },
    { key: "consent", header: s.columns.consent, render: (d) => <Badge tone={d.consent_messages ? "success" : "neutral"} size="sm">{d.consent_messages ? s.consentOn : s.consentOff}</Badge> },
  ];

  return (
    <>
      <PageHeading
        title={s.title}
        lead={s.lead}
        actions={<ButtonLink to={dash(STAFF_PATHS.newDonor)} leadingIcon="plus">{s.register}</ButtonLink>}
      />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={donors.data?.results}
        getRowId={(d) => d.donor_code}
        isLoading={donors.isPending}
        isError={donors.isError}
        onRetry={() => donors.refetch()}
        emptyTitle={s.empty}
        sort={state.sort}
        onSortChange={state.setSort}
        onRowClick={(d) => state.set({ code: d.donor_code, page: state.get("page") || undefined })}
        activeRowId={openCode}
        pagination={{ page: state.page, pageSize: 20, total: donors.data?.count ?? 0, onPageChange: state.setPage }}
        toolbar={
          <>
            <label className="flex min-w-64 flex-1 flex-col gap-1.5 text-sm font-semibold text-ink">
              {t.dashboard.common.search}
              <Input type="search" leadingIcon="search" placeholder={s.searchPlaceholder} value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
            <SelectField label={s.columns.group} value={state.get("blood_group")} onChange={(e) => state.set({ blood_group: e.target.value })} placeholder={s.allGroups} options={BLOOD_GROUPS.map((g) => ({ value: g, label: g.replace("-", "−") }))} />
            <SelectField label={s.columns.governorate} value={state.get("governorate")} onChange={(e) => state.set({ governorate: e.target.value })} placeholder={s.allGovernorates} options={GOVERNORATES.map((g) => ({ value: g.id, label: g.name[lang] }))} />
            <Checkbox label={s.eligibleOnly} checked={state.get("eligible") === "1"} onChange={(e) => state.set({ eligible: e.target.checked ? "1" : undefined })} className="pb-2" />
          </>
        }
      />
      <DonorPanel code={openCode} onClose={() => state.set({ code: undefined, page: state.get("page") || undefined })} />
    </>
  );
}

function DonorPanel({ code, onClose }: { code: string | null; onClose: () => void }) {
  const { t, lang } = useI18n();
  const s = t.staff.donors;
  const dash = useDashPath();
  const donor = useDonor(code);
  const d = donor.data;
  return (
    <SidePanel
      open={code !== null}
      onClose={onClose}
      title={d ? d.full_name : code ?? ""}
      subtitle={<span dir="ltr">{code}</span>}
      footer={<ButtonLink to={`${dash(STAFF_PATHS.record)}?donor=${code ?? ""}`} leadingIcon="drop">{s.panel.record}</ButtonLink>}
    >
      {!d ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted">{s.columns.group}</dt><dd>{d.blood_group ? <BloodGroupTag group={d.blood_group} variant="solid" /> : t.dashboard.common.none}</dd></div>
            <div><dt className="text-muted">{s.columns.nextEligible}</dt><dd className="font-semibold">{d.next_eligible_date && daysUntil(d.next_eligible_date) > 0 ? shortDate(d.next_eligible_date, lang) : s.now}</dd></div>
            <div><dt className="text-muted">{s.panel.nationalId}</dt><dd dir="ltr" className="text-start font-semibold">{d.masked_national_id}</dd></div>
            <div><dt className="text-muted">{s.panel.phone}</dt><dd dir="ltr" className="text-start">{d.phone}</dd></div>
            <div><dt className="text-muted">{s.panel.channel}</dt><dd>{d.channel === "whatsapp" ? t.donor.fields.whatsapp : t.donor.fields.emailChannel} · {d.consent_messages ? s.consentOn : s.consentOff}</dd></div>
            <div><dt className="text-muted">{s.columns.governorate}</dt><dd>{governorateById(d.governorate)?.name[lang]}</dd></div>
          </dl>
          <section>
            <h3 className="mb-3 font-semibold text-ink">{s.panel.history}</h3>
            {d.donations.length === 0 ? (
              <p className="text-sm text-muted">{s.panel.noHistory}</p>
            ) : (
              <ul className="divide-y divide-border rounded-md border border-border">
                {d.donations.map((donation) => (
                  <li key={donation.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span>
                      <span className="block font-semibold">{shortDate(donation.donated_on, lang)}</span>
                      <span className="block text-muted">{donation.place_label}</span>
                    </span>
                    {donation.unit && (
                      <span className="flex flex-col items-end gap-1">
                        <span dir="ltr" className="text-xs text-muted">{donation.unit.unit_number}</span>
                        <UnitStatusBadge status={donation.unit.status} />
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </SidePanel>
  );
}
