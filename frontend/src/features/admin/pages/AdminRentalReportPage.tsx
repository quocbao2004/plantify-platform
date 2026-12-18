import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND, formatDateOnly } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { adminRentalReportApi, type RentalReport } from "../api/adminRentalReportApi";
import { LoadState } from "../components/contracts/LoadState";

const T = LABELS.adminRentalReport;
const money = (value: string | number) => formatCurrencyVND(Number(value));

export function AdminRentalReportPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [applied, setApplied] = useState({ from: "", to: "" });
  const report = useQuery({
    queryKey: ["admin-rental-report", applied.from, applied.to],
    queryFn: () => adminRentalReportApi.get(applied.from, applied.to),
    meta: { silentError: true },
  });
  const download = useMutation({ mutationFn: adminRentalReportApi.download, meta: { silentError: true } });
  const data = report.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <TextFieldCommon label={T.FROM} type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
        </div>
        <div className="w-44">
          <TextFieldCommon label={T.TO} type="date" value={to} onChange={(event) => setTo(event.target.value)} />
        </div>
        <ButtonCommon size="sm" onClick={() => setApplied({ from, to })}>
          {T.APPLY}
        </ButtonCommon>
        <ButtonCommon
          size="sm"
          variant="outline"
          isLoading={download.isPending}
          onClick={() => download.mutate(applied)}
          className="flex items-center gap-1.5"
        >
          <Download className="h-3.5 w-3.5" />
          {T.EXPORT}
        </ButtonCommon>
      </div>
      {report.isError || download.isError ? (
        <p role="alert" className="text-sm text-rose-600">
          {getApiErrorMessage(report.error ?? download.error)}
        </p>
      ) : null}

      {!data ? (
        report.isError ? null : <LoadState isError={false} onRetry={() => void report.refetch()} />
      ) : (
        <ReportBody data={data} />
      )}
    </div>
  );
}

function ReportBody({ data }: { data: RentalReport }) {
  const ops = data.operations;
  return (
    <>
      <p className="text-sm text-surface-600">{T.PERIOD(formatDateOnly(data.date_from), formatDateOnly(data.date_to))}</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={T.REVENUE_TOTAL} value={money(data.revenue_total)} />
        <Tile label={T.CONTRACTS_ACTIVE} value={String(ops.contracts_active)} />
        <Tile label={T.PLANTS_ON_RENT} value={String(ops.plants_on_rent)} />
        <Tile label={T.OVERDUE} value={`${ops.overdue_invoices} · ${money(ops.overdue_amount)}`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={T.REVENUE_TITLE}>
          <AmountTable rows={data.revenue} total={data.revenue_total} />
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-surface-500">{T.DEPOSITS_TITLE}</p>
          <AmountTable rows={data.deposits} />
        </Card>
        <Card title={T.OPERATIONS_TITLE}>
          <dl className="divide-y divide-surface-100 text-sm">
            {T.OPERATIONS.map(([key, label]) => (
              <div key={key} className="flex justify-between gap-3 py-1.5">
                <dt className="text-surface-600">{label}</dt>
                <dd className="font-medium text-surface-900 tabular-nums">
                  {key === "overdue_amount" ? money(ops[key]) : ops[key]}
                </dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <Card title={T.MONTHLY_TITLE}>
        <div className="overflow-x-auto">
          <table className="min-w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-surface-500">
              <tr>
                <th className="py-2 pr-3 text-left font-medium">{T.MONTH}</th>
                {data.revenue.map((row) => (
                  <th key={row.key} className="px-2 py-2 font-medium">
                    {row.label}
                  </th>
                ))}
                <th className="py-2 pl-2 font-semibold text-surface-800">{T.REVENUE_TOTAL}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-100">
              {data.monthly.map((month) => (
                <tr key={month.month}>
                  <td className="py-1.5 pr-3 text-left text-surface-700">{T.MONTH_LABEL(month.month)}</td>
                  {data.revenue.map((row) => (
                    <td key={row.key} className="px-2 py-1.5 text-surface-600">
                      {Number(month[row.key]) ? money(month[row.key]) : "–"}
                    </td>
                  ))}
                  <td className="py-1.5 pl-2 font-semibold text-surface-900">{money(month.revenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={T.TOP_PLANTS_TITLE}>
          {data.top_plants.length === 0 ? (
            <p className="text-sm text-surface-500">{T.EMPTY}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-xs text-surface-500">
                <tr>
                  <th className="py-1 text-left font-medium">{T.PLANT}</th>
                  <th className="py-1 text-right font-medium">{T.QUANTITY}</th>
                  <th className="py-1 text-right font-medium">{T.ORDERS}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100 tabular-nums">
                {data.top_plants.map((plant) => (
                  <tr key={`${plant.plant_name}-${plant.size}`}>
                    <td className="py-1.5 text-surface-800">
                      {plant.plant_name} ({plant.size})
                    </td>
                    <td className="py-1.5 text-right">{plant.quantity}</td>
                    <td className="py-1.5 text-right">{plant.orders}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title={T.OVERDUE_TITLE}>
          {data.overdue.length === 0 ? (
            <p className="text-sm text-surface-500">{T.NO_OVERDUE}</p>
          ) : (
            <ul className="divide-y divide-surface-100 text-sm">
              {data.overdue.map((invoice) => (
                <li key={invoice.invoice_code} className="flex justify-between gap-3 py-1.5">
                  <span>
                    <span className="block text-surface-900">{invoice.invoice_code}</span>
                    <span className="block text-xs text-surface-500">
                      {invoice.customer} · {invoice.phone}
                    </span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="block font-medium text-surface-900">{money(invoice.amount)}</span>
                    <span className="block text-xs text-rose-600">{T.DAYS_LATE(invoice.days_overdue)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-surface-200 bg-white p-4">
      <p className="text-xs text-surface-500">{label}</p>
      <p className="mt-1 text-xl font-semibold text-surface-900 tabular-nums">{value}</p>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="rounded-xl border border-surface-200 bg-white p-4">
      <h2 className="mb-3 font-semibold text-surface-900">{title}</h2>
      {children}
    </section>
  );
}

function AmountTable({ rows, total }: { rows: { key: string; label: string; amount: string }[]; total?: string }) {
  return (
    <dl className="divide-y divide-surface-100 text-sm">
      {rows.map((row) => (
        <div key={row.key} className="flex justify-between gap-3 py-1.5">
          <dt className="text-surface-600">{row.label}</dt>
          <dd className="text-surface-900 tabular-nums">{money(row.amount)}</dd>
        </div>
      ))}
      {total !== undefined ? (
        <div className="flex justify-between gap-3 py-1.5 font-semibold">
          <dt className="text-surface-900">{T.REVENUE_TOTAL}</dt>
          <dd className="text-surface-900 tabular-nums">{money(total)}</dd>
        </div>
      ) : null}
    </dl>
  );
}
