import { useMemo, useState } from "react";
import { History, MapPin, Pencil, Printer, X } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { notify } from "@/services/notifications";
import { cn } from "@/utils/cn";
import { formatDateOnly } from "@/utils/formatDate";
import { adminAssetsApi } from "../api/adminAssetsApi";
import { AdminAssetHistoryModal } from "../components/AdminAssetHistoryModal";
import { AdminPlantAssetEditModal } from "../components/AdminPlantAssetEditModal";
import { LoadState } from "../components/contracts/LoadState";
import {
  ASSET_HEALTHS,
  ASSET_HEALTH_LABELS,
  ASSET_HEALTH_TONE,
  ASSET_STATUSES,
  ASSET_STATUS_CONFIG,
  ASSETS_PAGE_SIZE,
  ASSETS_PRINT_LIMIT,
} from "../constants/assets";
import { useAdminAssets, useAdminAssetSummary } from "../hooks/useAdminAssets";
import type { AdminPlantAsset, AdminPlantAssetQueryParams, AssetStatus } from "../types";
import { printAssetLabels, type AssetLabel } from "../utils/printAssetLabels";

const T = LABELS.adminAssets;

const STATUS_OPTIONS = [
  { value: "ALL", label: T.ALL },
  ...ASSET_STATUSES.map((status) => ({ value: status, label: ASSET_STATUS_CONFIG[status].label })),
];
const HEALTH_OPTIONS = [
  { value: "ALL", label: T.ALL },
  ...ASSET_HEALTHS.map((health) => ({ value: health, label: ASSET_HEALTH_LABELS[health] })),
];

function print(labels: AssetLabel[]) {
  if (!printAssetLabels(labels)) notify.error(T.PRINT_BLOCKED);
}

export function AdminAssetsPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"ALL" | AssetStatus>("ALL");
  const [health, setHealth] = useState("ALL");
  const [ordering, setOrdering] = useState("code");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Map<string, AdminPlantAsset>>(new Map());
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminPlantAsset | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);

  const filters: AdminPlantAssetQueryParams = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: status === "ALL" ? undefined : status,
      health: health === "ALL" ? undefined : health,
      ordering,
    }),
    [search, status, health, ordering],
  );
  const { data, isLoading, isError, refetch } = useAdminAssets({ ...filters, page, page_size: ASSETS_PAGE_SIZE });
  const { data: summary } = useAdminAssetSummary();

  const rows = data?.results ?? [];
  const total = data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / ASSETS_PAGE_SIZE));
  const pageSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));

  const applyFilter = (apply: () => void) => {
    apply();
    setPage(1);
  };

  const toggle = (row: AdminPlantAsset) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });

  const togglePage = () =>
    setSelected((current) => {
      const next = new Map(current);
      rows.forEach((row) => (pageSelected ? next.delete(row.id) : next.set(row.id, row)));
      return next;
    });

  const printFiltered = async () => {
    setIsPreparing(true);
    try {
      print(await adminAssetsApi.getAllAssets(filters, ASSETS_PRINT_LIMIT));
    } finally {
      setIsPreparing(false);
    }
  };

  const columns: TableColumn<AdminPlantAsset>[] = [
    {
      key: "select",
      header: (
        <input
          type="checkbox"
          aria-label={T.SELECT_PAGE}
          checked={pageSelected}
          onChange={togglePage}
          className="h-4 w-4 accent-brand"
        />
      ),
      render: (row) => (
        <input
          type="checkbox"
          aria-label={T.SELECT_ROW(row.asset_code)}
          checked={selected.has(row.id)}
          onChange={() => toggle(row)}
          onClick={(event) => event.stopPropagation()}
          className="h-4 w-4 accent-brand"
        />
      ),
    },
    {
      key: "code",
      header: T.COL_CODE,
      render: (row) => (
        <span className="rounded border border-surface-200 bg-surface-100 px-2 py-0.5 font-mono text-xs font-bold text-surface-900">
          {row.asset_code}
        </span>
      ),
    },
    {
      key: "plant",
      header: T.COL_PLANT,
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-surface-900">{row.plant_name}</p>
          {row.size ? <p className="text-xs text-surface-500">Size {row.size}</p> : null}
        </div>
      ),
    },
    {
      key: "status",
      header: T.COL_STATUS,
      render: (row) => (
        <BadgeCommon variant={ASSET_STATUS_CONFIG[row.status].variant} size="sm">
          {ASSET_STATUS_CONFIG[row.status].label}
        </BadgeCommon>
      ),
    },
    {
      key: "health",
      header: T.COL_HEALTH,
      render: (row) => (
        <span className={cn("rounded px-2 py-0.5 text-[11px] font-medium", ASSET_HEALTH_TONE[row.health_condition])}>
          {ASSET_HEALTH_LABELS[row.health_condition]}
        </span>
      ),
    },
    {
      key: "location",
      header: T.COL_LOCATION,
      render: (row) => (
        <span className="flex max-w-[220px] items-center gap-1 text-xs text-surface-600" title={row.current_location}>
          <MapPin className="h-3 w-3 shrink-0 text-surface-400" />
          <span className="truncate">{row.current_location}</span>
        </span>
      ),
    },
    {
      key: "inspected",
      header: T.COL_INSPECTED,
      render: (row) => (
        <span className="whitespace-nowrap text-xs text-surface-600">
          {row.last_inspected_at ? formatDateOnly(row.last_inspected_at) : T.NEVER_INSPECTED}
        </span>
      ),
    },
    {
      key: "actions",
      header: T.COL_ACTIONS,
      align: "right",
      render: (row) => (
        <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
          <ButtonCommon
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            aria-label={`${LABELS.admin.ASSETS_ACTION_EDIT} ${row.asset_code}`}
            title={LABELS.admin.ASSETS_ACTION_EDIT}
            onClick={() => setEditing(row)}
          >
            <Pencil className="h-4 w-4" />
          </ButtonCommon>
          <ButtonCommon
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            aria-label={`${T.HISTORY} ${row.asset_code}`}
            title={T.HISTORY}
            onClick={() => setHistoryId(row.id)}
          >
            <History className="h-4 w-4" />
          </ButtonCommon>
          <ButtonCommon
            variant="ghost"
            size="sm"
            className="h-8 w-8 p-0"
            aria-label={`${T.PRINT_ONE} ${row.asset_code}`}
            title={T.PRINT_ONE}
            onClick={() => print([row])}
          >
            <Printer className="h-4 w-4" />
          </ButtonCommon>
        </div>
      ),
    },
  ];

  const tiles: { value: "ALL" | AssetStatus; label: string; count?: number }[] = [
    { value: "ALL", label: T.TOTAL, count: summary?.total },
    ...ASSET_STATUSES.map((value) => ({
      value,
      label: ASSET_STATUS_CONFIG[value].label,
      count: summary?.by_status[value],
    })),
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <button
            key={tile.value}
            type="button"
            aria-pressed={status === tile.value}
            onClick={() => applyFilter(() => setStatus(tile.value))}
            className={cn(
              "rounded-xl border bg-white p-3 text-left transition-colors",
              status === tile.value
                ? "border-brand ring-1 ring-brand/30"
                : "border-surface-200 hover:border-surface-300",
            )}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-surface-500">{tile.label}</p>
            <p className="mt-1 text-xl font-bold text-surface-900">{tile.count ?? "–"}</p>
          </button>
        ))}
      </div>

      <div className="grid gap-3 rounded-xl border border-surface-200 bg-white p-4 md:grid-cols-[minmax(0,1fr)_180px_180px_200px]">
        <TextFieldCommon
          type="search"
          label={T.SEARCH}
          placeholder={T.SEARCH_PLACEHOLDER}
          value={search}
          onChange={(event) => applyFilter(() => setSearch(event.target.value))}
        />
        <SelectCommon
          label={T.FILTER_STATUS}
          options={STATUS_OPTIONS}
          value={status}
          onChange={(event) => applyFilter(() => setStatus(event.target.value as "ALL" | AssetStatus))}
        />
        <SelectCommon
          label={T.FILTER_HEALTH}
          options={HEALTH_OPTIONS}
          value={health}
          onChange={(event) => applyFilter(() => setHealth(event.target.value))}
        />
        <SelectCommon
          label={T.SORT}
          options={T.SORT_OPTIONS}
          value={ordering}
          onChange={(event) => applyFilter(() => setOrdering(event.target.value))}
        />
      </div>

      {isError ? (
        <LoadState isError onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-100 px-4 py-3 text-xs text-surface-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold">{T.COUNT(total)}</span>
              {selected.size > 0 ? (
                <>
                  <span>· {T.SELECTED(selected.size)}</span>
                  <ButtonCommon size="sm" onClick={() => print([...selected.values()])}>
                    <Printer className="h-3.5 w-3.5" />
                    {T.PRINT_SELECTED(selected.size)}
                  </ButtonCommon>
                  <ButtonCommon variant="ghost" size="sm" onClick={() => setSelected(new Map())}>
                    <X className="h-3.5 w-3.5" />
                    {T.CLEAR_SELECTION}
                  </ButtonCommon>
                </>
              ) : total > 0 ? (
                <ButtonCommon variant="outline" size="sm" disabled={isPreparing} onClick={() => void printFiltered()}>
                  <Printer className="h-3.5 w-3.5" />
                  {isPreparing ? T.PRINT_PREPARING : T.PRINT_FILTERED(Math.min(total, ASSETS_PRINT_LIMIT))}
                </ButtonCommon>
              ) : null}
            </div>
            {pageCount > 1 ? (
              <span className="flex items-center gap-2">
                <ButtonCommon variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>
                  {T.PREVIOUS}
                </ButtonCommon>
                {T.PAGE(page, pageCount)}
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={page >= pageCount}
                  onClick={() => setPage(page + 1)}
                >
                  {T.NEXT}
                </ButtonCommon>
              </span>
            ) : null}
          </div>
          <TableCommon
            columns={columns}
            data={rows}
            rowKey="id"
            isLoading={isLoading}
            emptyTitle={T.EMPTY}
            onRowClick={(row) => setHistoryId(row.id)}
          />
        </div>
      )}

      <AdminPlantAssetEditModal asset={editing} onClose={() => setEditing(null)} />
      <AdminAssetHistoryModal assetId={historyId} onClose={() => setHistoryId(null)} onPrint={(asset) => print([asset])} />
    </div>
  );
}
