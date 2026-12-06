/** S-11 Donation history: the donor's own donations, each with a certificate. FR-10. */
import { useNavigate } from "react-router-dom";
import { PageHeading } from "@/app/dashboard/PageHeading";
import { donorCertificatePath, useDashPath } from "@/app/dashboard/paths";
import { ButtonLink, Code, DataTable, type Column } from "@/design-system";
import { shortDate } from "@/features/staff/components/shared";
import { formatNumber, interpolate, useI18n } from "@/i18n";
import { useUrlState } from "@/lib/useUrlState";
import { useOwnDonations } from "../api";
import type { OwnDonation } from "../types";

export function DonationHistoryPage() {
  const { t, lang } = useI18n();
  const s = t.donorPortal.history;
  const dash = useDashPath();
  const navigate = useNavigate();
  const state = useUrlState({});
  const donations = useOwnDonations(state.page);

  const columns: Column<OwnDonation>[] = [
    { key: "date", header: s.columns.date, render: (r) => shortDate(r.donated_on, lang) },
    { key: "place", header: s.columns.place, render: (r) => r.place[lang] },
    { key: "volume", header: s.columns.volume, align: "end", render: (r) => interpolate(s.volume, { ml: formatNumber(r.volume_ml, lang) }) },
    {
      key: "certificate",
      header: s.columns.certificate,
      align: "end",
      render: (r) => (
        <span className="inline-flex items-center gap-3">
          <Code>{r.certificate_no}</Code>
          <ButtonLink to={dash(donorCertificatePath(r.id))} variant="ghost" size="sm" leadingIcon="eye" onClick={(e) => e.stopPropagation()}>
            {s.view}
          </ButtonLink>
        </span>
      ),
    },
  ];

  return (
    <>
      <PageHeading title={s.title} lead={s.lead} />
      <DataTable
        caption={s.title}
        columns={columns}
        rows={donations.data?.results}
        getRowId={(r) => String(r.id)}
        isLoading={donations.isPending}
        isError={donations.isError}
        onRetry={() => donations.refetch()}
        emptyTitle={s.empty}
        onRowClick={(r) => navigate(dash(donorCertificatePath(r.id)))}
        pagination={{ page: state.page, pageSize: 20, total: donations.data?.count ?? 0, onPageChange: state.setPage }}
      />
    </>
  );
}
