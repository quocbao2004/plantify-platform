import { useState } from "react";
import { LABELS } from "@/constants/labels";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LoadingOverlay } from "@/components/common/LoadingOverlay";
import { EmptyState } from "@/components/common/EmptyState";
import { useStaffMyReport } from "../hooks/useStaffTasks";
import type { StaffReportPeriod } from "../types";

const T = LABELS.staff;
const formatDay = (value: string) => new Intl.DateTimeFormat("vi-VN").format(new Date(`${value}T00:00:00`));
const formatTime = (value: string) =>
  new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(value));

/** Việc nhân viên đã làm xong trong kỳ: chuyến giao/thu hồi/đổi cây và lượt chăm sóc. */
export function StaffWorkReport() {
  const [period, setPeriod] = useState<StaffReportPeriod>("today");
  const { data: report, isLoading } = useStaffMyReport(period);

  const stats: [string, number][] = report
    ? [
        [T.REPORT_DELIVERIES, report.summary.deliveries],
        [T.REPORT_RECALLS, report.summary.recalls],
        [T.REPORT_REPLACEMENTS, report.summary.replacements],
        [T.REPORT_FAILED, report.summary.failed_deliveries],
        [T.REPORT_CARE_VISITS, report.summary.care_visits],
      ]
    : [];

  return (
    <section className="space-y-4" aria-label={T.TAB_REPORT}>
      <div className="flex flex-wrap items-center gap-2">
        {T.REPORT_PERIODS.map((option) => (
          <ButtonCommon
            key={option.value}
            size="sm"
            variant={period === option.value ? "primary" : "outline"}
            onClick={() => setPeriod(option.value as StaffReportPeriod)}
          >
            {option.label}
          </ButtonCommon>
        ))}
        {report ? (
          <span className="text-xs text-surface-500">{T.REPORT_RANGE(formatDay(report.start), formatDay(report.end))}</span>
        ) : null}
      </div>

      {isLoading ? (
        <LoadingOverlay message={LABELS.common.LOADING_DATA} className="min-h-[200px]" />
      ) : !report ? (
        <EmptyState title={T.REPORT_EMPTY} />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {stats.map(([label, value]) => (
              <div key={label} className="rounded-lg border border-surface-200 bg-white p-3">
                <dt className="text-xs font-medium text-surface-500">{label}</dt>
                <dd className="mt-1 font-mono text-2xl font-bold text-surface-900">{value}</dd>
              </div>
            ))}
          </dl>
          {report.summary.plants_checked > 0 ? (
            <p className="text-xs text-surface-600">
              {T.REPORT_PLANTS(
                report.summary.plants_checked,
                report.summary.plants_good,
                report.summary.plants_need_care,
                report.summary.plants_damaged,
              )}
            </p>
          ) : null}

          {report.rows.length === 0 ? (
            <EmptyState title={T.REPORT_EMPTY} />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-surface-200 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-50 text-surface-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">{T.REPORT_COL_TIME}</th>
                    <th className="px-3 py-2 font-medium">{T.REPORT_COL_CODE}</th>
                    <th className="px-3 py-2 font-medium">{T.REPORT_COL_TYPE}</th>
                    <th className="px-3 py-2 font-medium">{T.REPORT_COL_REF}</th>
                    <th className="px-3 py-2 font-medium">{T.REPORT_COL_RESULT}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-100">
                  {report.rows.map((row) => (
                    <tr key={`${row.kind}-${row.code}`}>
                      <td className="whitespace-nowrap px-3 py-2 text-surface-600">{formatTime(row.done_at)}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-surface-900">{row.code}</td>
                      <td className="px-3 py-2">{row.type_display}</td>
                      <td className="px-3 py-2">
                        {row.reference}
                        {row.customer ? <span className="block text-surface-500">{row.customer}</span> : null}
                      </td>
                      <td className={`px-3 py-2 ${row.failed ? "text-red-600" : ""}`}>
                        {row.failed ? T.REPORT_FAILED_RESULT : row.result}
                        {row.plants ? <span className="block text-surface-500">{T.REPORT_PLANT_COUNT(row.plants)}</span> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
