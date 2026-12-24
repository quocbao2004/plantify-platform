import React, { useEffect, useState } from "react";
import {
  Leaf,
  Tag,
  DollarSign,
  Layers,
  Calendar,
  Pencil,
  BookOpen,
  Info,
  QrCode,
  Sparkles,
  MapPin,
  Sun,
  Droplets,
  Search,
  X,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { formatCurrencyVND } from "@/utils/formatCurrency";
import { AdminPlant, AdminPlantAsset } from "../types";
import {
  ADMIN_PLANT_STATUS_CONFIG,
  ADMIN_PLANT_SERVICE_TYPE_CONFIG,
  ADMIN_PLANT_LIGHT_OPTIONS,
  ADMIN_PLANT_CARE_OPTIONS,
} from "../constants/plants";
import { useAdminAssets, useBatchGenerateAssets } from "../hooks/useAdminAssets";
import { AdminPlantAssetQRModal } from "./AdminPlantAssetQRModal";
import { AdminBatchGenerateAssetsModal } from "./AdminBatchGenerateAssetsModal";
import { sortDetailsBySize } from "./AdminPlantVariantsEditor";
import { AdminPlantAssetEditModal } from "./AdminPlantAssetEditModal";
import {
  ASSET_HEALTHS, ASSET_HEALTH_LABELS, ASSET_HEALTH_TONE,
  ASSET_STATUSES, ASSET_STATUS_CONFIG, ASSETS_PAGE_SIZE,
} from "../constants/assets";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.adminAssets;
const ALL_OPTION = { value: "ALL", label: T.ALL };
const STATUS_OPTIONS = [ALL_OPTION, ...ASSET_STATUSES.map((value) => ({
  value, label: ASSET_STATUS_CONFIG[value].label,
}))];
const HEALTH_OPTIONS = [ALL_OPTION, ...ASSET_HEALTHS.map((value) => ({
  value, label: ASSET_HEALTH_LABELS[value],
}))];

interface AdminPlantDetailModalProps {
  plant: AdminPlant | null;
  open: boolean;
  onClose: () => void;
  onEdit: (plant: AdminPlant) => void;
}

export const AdminPlantDetailModal: React.FC<AdminPlantDetailModalProps> = ({
  plant,
  open,
  onClose,
  onEdit,
}) => {
  const [selectedAssetForQR, setSelectedAssetForQR] = useState<AdminPlantAsset | null>(null);
  const [isGenerateModalOpen, setIsGenerateModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AdminPlantAsset | null>(null);
  const [assetSearch, setAssetSearch] = useState("");
  const [assetStatus, setAssetStatus] = useState("ALL");
  const [assetHealth, setAssetHealth] = useState("ALL");
  const [assetSize, setAssetSize] = useState("ALL");
  const [assetPage, setAssetPage] = useState(1);

  useEffect(() => {
    setAssetSearch("");
    setAssetStatus("ALL");
    setAssetHealth("ALL");
    setAssetSize("ALL");
    setAssetPage(1);
  }, [plant?.id, open]);

  // Fetch danh sách các cây cảnh định danh thuộc plant này
  const { data: assetsData, refetch: refetchAssets, isLoading: assetsLoading, isError: assetsError } = useAdminAssets(
    {
      plant_id: plant?.id,
      search: assetSearch.trim() || undefined,
      status: assetStatus === "ALL" ? undefined : assetStatus,
      health: assetHealth === "ALL" ? undefined : assetHealth,
      detail_id: assetSize === "ALL" ? undefined : assetSize,
      page: assetPage,
      page_size: ASSETS_PAGE_SIZE,
      ordering: "code",
    },
    Boolean(plant?.id && open)
  );
  const { mutate: batchGenerate, isPending: isGenerating } = useBatchGenerateAssets();

  if (!plant) return null;

  const assets = assetsData?.results ?? [];
  const assetCount = assetsData?.count ?? 0;
  const assetPages = Math.max(1, Math.ceil(assetCount / ASSETS_PAGE_SIZE));
  const hasAssetFilters = Boolean(assetSearch.trim() || assetStatus !== "ALL" || assetHealth !== "ALL" || assetSize !== "ALL");
  const clearAssetFilters = () => {
    setAssetSearch("");
    setAssetStatus("ALL");
    setAssetHealth("ALL");
    setAssetSize("ALL");
    setAssetPage(1);
  };
  const details = sortDetailsBySize(plant.details ?? []);
  const serviceType = plant.service_type || "BOTH";
  const canRent = serviceType !== "BUY_ONLY";
  const priceLabel =
    serviceType === "RENT_ONLY"
      ? LABELS.admin.PLANTS_VARIANTS_PLANT_VALUE
      : LABELS.admin.PLANTS_VARIANTS_SALE_PRICE;

  const statusConfig = plant.is_active
    ? ADMIN_PLANT_STATUS_CONFIG.ACTIVE
    : ADMIN_PLANT_STATUS_CONFIG.INACTIVE;

  const formattedDate = plant.created_at
    ? new Intl.DateTimeFormat("vi-VN", {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(plant.created_at))
    : LABELS.admin.STATUS_UNAVAILABLE;

  const handleBatchGenerateSubmit = (payload: any) => {
    batchGenerate(payload, {
      onSuccess: () => {
        setIsGenerateModalOpen(false);
        refetchAssets();
      },
    });
  };

  return (
    <>
      <ModalCommon
        open={open}
        onClose={onClose}
        title={LABELS.admin.PLANTS_MODAL_DETAIL_TITLE}
        className="max-w-4xl w-full"
      >
        <div className="space-y-6 pt-2">
          {/* Header Preview Banner */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 rounded-xl bg-surface-50 border border-surface-200/80">
            <div className="flex items-center gap-3.5">
              {plant.primary_image ? (
                <img
                  src={mediaUrl(plant.primary_image)}
                  alt={plant.name}
                  className="w-14 h-14 rounded-xl object-cover border border-surface-200 shrink-0 bg-white"
                />
              ) : (
                <div className="w-14 h-14 rounded-xl bg-brand/10 border border-brand/20 flex items-center justify-center shrink-0 text-brand">
                  <Leaf className="w-6 h-6" />
                </div>
              )}
              <div>
                <h3 className="text-base font-bold text-surface-900 font-serif">
                  {plant.name}
                </h3>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <span className="text-xs text-surface-500 font-mono">
                    slug: {plant.slug}
                  </span>
                  {plant.category_name && (
                    <BadgeCommon variant="default" size="sm">
                      {plant.category_name}
                    </BadgeCommon>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <BadgeCommon
                variant={
                  ADMIN_PLANT_SERVICE_TYPE_CONFIG[plant.service_type || "BOTH"]
                    .variant
                }
                size="md"
              >
                {
                  ADMIN_PLANT_SERVICE_TYPE_CONFIG[plant.service_type || "BOTH"]
                    .label
                }
              </BadgeCommon>
              <BadgeCommon
                variant={statusConfig.variant}
                size="md"
                dot
                dotColor={statusConfig.dotColor}
              >
                {statusConfig.label}
              </BadgeCommon>
            </div>
          </div>

          {/* Giá & tồn kho theo từng size */}
          <div className="space-y-2">
            <h4 className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              {LABELS.admin.PLANTS_VARIANTS_TITLE}
              <BadgeCommon variant="default" size="sm">
                {LABELS.admin.PLANTS_VARIANTS_COUNT(details.length)}
              </BadgeCommon>
            </h4>
            {details.length > 0 ? (
              <div className="border border-surface-200 rounded-xl overflow-hidden bg-white">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-surface-50 border-b border-surface-200/80 text-surface-500 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-2.5 px-3">{LABELS.admin.PLANTS_VARIANTS_SIZE}</th>
                      <th className="py-2.5 px-3">{LABELS.admin.PLANTS_VARIANTS_HEIGHT}</th>
                      <th className="py-2.5 px-3 text-right">
                        <span className="inline-flex items-center gap-1">
                          <DollarSign className="w-3.5 h-3.5" />
                          {priceLabel}
                        </span>
                      </th>
                      {canRent && (
                        <th className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center gap-1">
                            <Tag className="w-3.5 h-3.5" />
                            {LABELS.admin.PLANTS_VARIANTS_RENTAL_PRICE}
                          </span>
                        </th>
                      )}
                      <th className="py-2.5 px-3 text-right">{LABELS.admin.PLANTS_VARIANTS_STOCK}</th>
                      <th className="py-2.5 px-3 text-right">{LABELS.admin.PLANTS_VARIANTS_ASSETS}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-100">
                    {details.map((detail) => {
                      const rental = Number(detail.rental_price ?? 0);
                      return (
                        <tr key={detail.id} data-testid="plant-detail-size-row">
                          <td className="py-2.5 px-3">
                            <span className="font-bold text-surface-900">
                              {detail.size ? `Size ${detail.size}` : LABELS.common.DEFAULT}
                            </span>
                            <span className="block font-mono text-[10px] text-surface-400">{detail.sku}</span>
                          </td>
                          <td className="py-2.5 px-3 text-surface-600">
                            {detail.height ? `${Number(detail.height)} cm` : "—"}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold text-brand-dark">
                            {formatCurrencyVND(Number(detail.sale_price ?? 0))}
                          </td>
                          {canRent && (
                            <td className="py-2.5 px-3 text-right font-semibold text-surface-900">
                              {rental > 0 ? (
                                formatCurrencyVND(rental)
                              ) : (
                                <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                  {LABELS.admin.PLANTS_VARIANTS_NO_RENTAL_PRICE}
                                </span>
                              )}
                            </td>
                          )}
                          <td className="py-2.5 px-3 text-right font-semibold text-surface-900">
                            {detail.stock_quantity}
                          </td>
                          <td className="py-2.5 px-3 text-right text-surface-600">
                            {LABELS.admin.PLANTS_VARIANTS_ASSETS_READY(
                              detail.available_assets_count ?? 0,
                              detail.assets_count ?? 0,
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-4 text-center text-xs text-surface-500 bg-white rounded-xl border border-dashed border-surface-300">
                {LABELS.admin.PLANTS_VARIANTS_EMPTY}
              </p>
            )}
          </div>

          {/* ── KHU VỰC: QUẢN LÝ CÂY CẢNH ĐỊNH DANH & MÃ QR ── */}
          <div className="p-4 rounded-2xl border-2 border-brand/20 bg-brand/5/20 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-surface-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-brand" />
                  <h4 className="text-sm font-bold text-surface-900 font-sans">
                    {LABELS.admin.ASSETS_TAB_TITLE}
                  </h4>
                  <BadgeCommon variant="default" size="sm">
                    {assetCount}
                  </BadgeCommon>
                </div>
                <p className="text-xs text-surface-500 mt-0.5">
                  {LABELS.admin.ASSETS_MGMT_DESCRIPTION}
                </p>
              </div>

              <ButtonCommon
                type="button"
                variant="brand"
                size="sm"
                onClick={() => setIsGenerateModalOpen(true)}
                disabled={!plant.details || plant.details.length === 0}
                className="flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{LABELS.admin.ASSETS_BATCH_GENERATE_BTN}</span>
              </ButtonCommon>
            </div>

            <div className="grid gap-2 rounded-xl border border-surface-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_110px_145px_145px]">
              <TextFieldCommon
                type="search"
                label={T.SEARCH}
                placeholder={LABELS.admin.ASSETS_DETAIL_SEARCH_PLACEHOLDER}
                value={assetSearch}
                rightElement={<Search className="h-4 w-4" />}
                onChange={(event) => {
                  setAssetSearch(event.target.value);
                  setAssetPage(1);
                }}
              />
              <SelectCommon
                label={LABELS.admin.ASSETS_COL_SIZE}
                value={assetSize}
                options={[ALL_OPTION, ...details.map((detail) => ({
                  value: detail.id,
                  label: detail.size ? `Size ${detail.size}` : detail.sku,
                }))]}
                onChange={(event) => {
                  setAssetSize(event.target.value);
                  setAssetPage(1);
                }}
              />
              <SelectCommon
                label={T.FILTER_STATUS}
                value={assetStatus}
                options={STATUS_OPTIONS}
                onChange={(event) => {
                  setAssetStatus(event.target.value);
                  setAssetPage(1);
                }}
              />
              <SelectCommon
                label={LABELS.admin.ASSETS_COL_HEALTH}
                value={assetHealth}
                options={HEALTH_OPTIONS}
                onChange={(event) => {
                  setAssetHealth(event.target.value);
                  setAssetPage(1);
                }}
              />
              {hasAssetFilters && (
                <ButtonCommon type="button" variant="ghost" size="sm" onClick={clearAssetFilters} className="justify-self-start">
                  <X className="h-3.5 w-3.5" />
                  {LABELS.admin.ASSETS_CLEAR_FILTERS}
                </ButtonCommon>
              )}
            </div>

            {/* Bảng danh sách từng cây cảnh */}
            {assetsLoading ? (
              <p role="status" className="py-4 text-center text-xs text-surface-500">{LABELS.admin.ASSETS_LOADING}</p>
            ) : assetsError ? (
              <div role="alert" className="py-4 text-center text-xs text-surface-600">
                {LABELS.admin.ASSETS_LOAD_ERROR}{" "}
                <ButtonCommon type="button" variant="outline" size="sm" onClick={() => void refetchAssets()}>
                  {LABELS.admin.PLANTS_ACTION_REFRESH}
                </ButtonCommon>
              </div>
            ) : assets.length > 0 ? (
              <div className="border border-surface-200 rounded-xl overflow-x-auto bg-white shadow-2xs">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-surface-50 border-b border-surface-200/80 text-surface-500 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-2.5 px-3">{LABELS.admin.ASSETS_COL_CODE}</th>
                      <th className="py-2.5 px-3">{LABELS.admin.ASSETS_COL_SIZE}</th>
                      <th className="py-2.5 px-3 text-center">{LABELS.admin.ASSETS_COL_STATUS}</th>
                      <th className="py-2.5 px-3 text-center">{LABELS.admin.ASSETS_COL_HEALTH}</th>
                      <th className="py-2.5 px-3">{LABELS.admin.ASSETS_COL_LOCATION}</th>
                      <th className="py-2.5 px-3 text-right">{LABELS.admin.ASSETS_COL_ACTIONS}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-100">
                    {assets.map((asset) => (
                      <tr key={asset.id} className="hover:bg-surface-50/60">
                        <td className="py-2.5 px-3">
                          <span className="font-mono font-bold text-xs text-surface-900 bg-surface-100 px-2 py-0.5 rounded border border-surface-200/70 inline-block">
                            {asset.asset_code}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-surface-600 font-medium">
                          {asset.size ? `Size ${asset.size}` : LABELS.admin.STATUS_UNAVAILABLE}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <BadgeCommon variant={ASSET_STATUS_CONFIG[asset.status]?.variant ?? "default"} size="sm">
                            {ASSET_STATUS_CONFIG[asset.status]?.label ?? asset.status}
                          </BadgeCommon>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`text-[11px] font-medium px-2 py-0.5 rounded ${ASSET_HEALTH_TONE[asset.health_condition] ?? ""}`}>
                            {ASSET_HEALTH_LABELS[asset.health_condition] ?? asset.health_condition}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-surface-600 max-w-[150px] truncate">
                          <div className="flex items-center gap-1 truncate" title={asset.current_location}>
                            <MapPin className="w-3 h-3 text-surface-400 shrink-0" />
                            <span className="truncate">{asset.current_location}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="flex justify-end gap-1.5">
                          <ButtonCommon
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs"
                            onClick={() => setEditingAsset(asset)}
                            title={LABELS.admin.ASSETS_ACTION_EDIT}
                            aria-label={`${LABELS.admin.ASSETS_ACTION_EDIT} ${asset.asset_code}`}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline ml-1">{LABELS.admin.ASSETS_ACTION_EDIT}</span>
                          </ButtonCommon>
                          <ButtonCommon
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs text-brand border-brand/30 hover:bg-brand/5"
                            onClick={() => setSelectedAssetForQR(asset)}
                            title={LABELS.admin.ASSETS_ACTION_VIEW_QR}
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline ml-1">
                              {LABELS.admin.ASSETS_COL_QR}
                            </span>
                          </ButtonCommon>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : hasAssetFilters ? (
              <p role="status" className="py-6 text-center text-xs text-surface-500">{T.EMPTY}</p>
            ) : (
              <div className="py-8 text-center bg-white rounded-xl border border-dashed border-surface-300 p-4">
                <QrCode className="w-8 h-8 text-surface-300 mx-auto mb-2" />
                <p className="text-xs font-semibold text-surface-700">
                  {hasAssetFilters ? LABELS.admin.ASSETS_EMPTY_FILTERED : LABELS.admin.ASSETS_EMPTY_TITLE}
                </p>
                {!hasAssetFilters && (
                  <p className="text-[11px] text-surface-400 max-w-sm mx-auto mt-1">
                    {LABELS.admin.ASSETS_EMPTY_DESC}
                  </p>
                )}
              </div>
            )}
            {assetPages > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-surface-600">
                <span>{T.COUNT(assetCount)}</span>
                <div className="flex items-center gap-2">
                  <ButtonCommon type="button" variant="outline" size="sm" disabled={assetPage <= 1}
                    onClick={() => setAssetPage((page) => page - 1)}>{T.PREVIOUS}</ButtonCommon>
                  {T.PAGE(assetPage, assetPages)}
                  <ButtonCommon type="button" variant="outline" size="sm" disabled={assetPage >= assetPages}
                    onClick={() => setAssetPage((page) => page + 1)}>{T.NEXT}</ButtonCommon>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex items-center gap-2.5 rounded-xl border border-surface-200 bg-white p-3">
              <Sun className="h-5 w-5 shrink-0 text-amber-500" />
              <div>
                <p className="text-xs text-surface-500">{LABELS.admin.PLANTS_FORM_LIGHT_REQUIREMENT}</p>
                <p className="text-sm font-semibold text-surface-900">
                  {ADMIN_PLANT_LIGHT_OPTIONS.find((option) => option.value === (plant.light_requirement || ""))?.label
                    ?? LABELS.admin.PLANTS_FORM_ATTRIBUTE_UNSET}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-surface-200 bg-white p-3">
              <Droplets className="h-5 w-5 shrink-0 text-blue-500" />
              <div>
                <p className="text-xs text-surface-500">{LABELS.admin.PLANTS_FORM_CARE_LEVEL}</p>
                <p className="text-sm font-semibold text-surface-900">
                  {ADMIN_PLANT_CARE_OPTIONS.find((option) => option.value === (plant.care_level || ""))?.label
                    ?? LABELS.admin.PLANTS_FORM_ATTRIBUTE_UNSET}
                </p>
              </div>
            </div>
          </div>

          {/* Description & Care Guide */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-surface-200/80 bg-white space-y-2">
              <h4 className="text-xs font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5" />
                {LABELS.admin.PLANTS_FORM_DESCRIPTION}
              </h4>
              <p className="text-xs text-surface-700 leading-relaxed whitespace-pre-line">
                {plant.description || LABELS.admin.PLANTS_NO_DESCRIPTION}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-surface-200/80 bg-white space-y-2">
              <h4 className="text-xs font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                {LABELS.admin.PLANTS_FORM_CARE_GUIDE}
              </h4>
              <p className="text-xs text-surface-700 leading-relaxed whitespace-pre-line">
                {plant.care_guide || LABELS.admin.PLANTS_NO_CARE_GUIDE}
              </p>
            </div>
          </div>

          {/* Date Timestamp */}
          <div className="flex items-center gap-1.5 text-xs text-surface-400">
            <Calendar className="w-3.5 h-3.5" />
            <span>{LABELS.admin.ORDERS_COL_DATE}: {formattedDate}</span>
          </div>

          {/* Modal Action Footer */}
          <div className="flex items-center justify-between pt-4 border-t border-surface-200/80">
            <ButtonCommon
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
            >
              {LABELS.common.CLOSE}
            </ButtonCommon>

            <ButtonCommon
              type="button"
              variant="brand"
              size="sm"
              onClick={() => {
                onClose();
                onEdit(plant);
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              {LABELS.admin.PLANTS_ACTION_EDIT}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>

      {/* Modal In & Xem QR Code của cây cảnh */}
      <AdminPlantAssetQRModal
        open={Boolean(selectedAssetForQR)}
        asset={selectedAssetForQR}
        onClose={() => setSelectedAssetForQR(null)}
      />

      <AdminPlantAssetEditModal
        asset={editingAsset}
        sizes={details}
        onClose={() => setEditingAsset(null)}
      />

      {/* Modal Sinh mã số riêng hàng loạt */}
      <AdminBatchGenerateAssetsModal
        open={isGenerateModalOpen}
        plant={plant}
        isLoading={isGenerating}
        onClose={() => setIsGenerateModalOpen(false)}
        onSubmit={handleBatchGenerateSubmit}
      />
    </>
  );
};

