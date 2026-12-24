import {
  ArrowLeftRight,
  ClipboardCheck,
  HeartPulse,
  Handshake,
  PackageOpen,
  PackagePlus,
  Printer,
  Sprout,
  type LucideIcon,
} from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { LABELS } from "@/constants/labels";
import { formatDateTime } from "@/utils/formatDate";
import { ASSET_HEALTH_LABELS, ASSET_STATUS_CONFIG } from "../constants/assets";
import { useAdminAssetHistory } from "../hooks/useAdminAssets";
import type { AssetHistoryKind } from "../types";
import { LoadState } from "./contracts/LoadState";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.adminAssets;

const KIND_ICON: Record<AssetHistoryKind, LucideIcon> = {
  CREATED: PackagePlus,
  RENTED: Handshake,
  HANDOVER: Sprout,
  CARE: ClipboardCheck,
  DAMAGE: HeartPulse,
  REPLACED_OUT: ArrowLeftRight,
  REPLACED_IN: ArrowLeftRight,
  RETURNED: PackageOpen,
};

const KIND_TONE: Partial<Record<AssetHistoryKind, string>> = {
  DAMAGE: "bg-rose-50 text-rose-600",
  RENTED: "bg-brand/10 text-brand",
  RETURNED: "bg-amber-50 text-amber-700",
};

export function AdminAssetHistoryModal({
  assetId,
  onClose,
  onPrint,
}: {
  assetId: string | null;
  onClose: () => void;
  onPrint: (asset: { asset_code: string; plant_name: string; size?: string }) => void;
}) {
  const { data, isLoading, isError, refetch } = useAdminAssetHistory(assetId);
  const asset = data?.asset;

  return (
    <ModalCommon
      open={Boolean(assetId)}
      onClose={onClose}
      title={asset ? T.HISTORY_TITLE(asset.asset_code) : T.HISTORY}
      className="max-w-2xl"
    >
      {isLoading || isError || !data || !asset ? (
        <LoadState isError={isError && !isLoading} onRetry={() => void refetch()} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4">
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-surface-900">
                {asset.plant_name}
                {asset.size ? ` · Size ${asset.size}` : ""}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <BadgeCommon variant={ASSET_STATUS_CONFIG[asset.status].variant} size="sm">
                  {ASSET_STATUS_CONFIG[asset.status].label}
                </BadgeCommon>
                <span className="text-xs text-surface-600">{ASSET_HEALTH_LABELS[asset.health_condition]}</span>
              </div>
              <p className="text-xs text-surface-500">
                {T.COL_LOCATION}: {asset.current_location}
              </p>
            </div>
            <ButtonCommon variant="outline" size="sm" onClick={() => onPrint(asset)}>
              <Printer className="h-3.5 w-3.5" />
              {T.PRINT_ONE}
            </ButtonCommon>
          </div>

          {data.events.length === 0 ? (
            <p className="text-sm text-surface-500">{T.HISTORY_EMPTY}</p>
          ) : (
            <ol className="relative space-y-4 border-l border-surface-200 pl-6">
              {data.events.map((event, index) => {
                const Icon = KIND_ICON[event.kind];
                return (
                  <li key={`${event.kind}-${event.at}-${index}`} className="relative">
                    <span
                      className={`absolute -left-[2.15rem] flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white ${
                        KIND_TONE[event.kind] ?? "bg-surface-100 text-surface-600"
                      }`}
                      aria-hidden="true"
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <p className="text-sm font-semibold text-surface-900">{event.title}</p>
                      {event.contract_code ? (
                        <span className="text-xs font-medium text-brand">{T.CONTRACT(event.contract_code)}</span>
                      ) : null}
                      {event.at_return ? (
                        <BadgeCommon variant="warning" size="sm">
                          {T.AT_RETURN}
                        </BadgeCommon>
                      ) : null}
                      <time className="ml-auto text-xs text-surface-400" dateTime={event.at}>
                        {formatDateTime(event.at)}
                      </time>
                    </div>
                    {event.detail ? <p className="mt-0.5 text-xs text-surface-600">{event.detail}</p> : null}
                    {event.status ? <p className="mt-0.5 text-xs text-surface-500">{T.CONTRACT_STATUS(event.status)}</p> : null}
                    {event.photo ? (
                      <a href={mediaUrl(event.photo)} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                        <img
                          src={mediaUrl(event.photo)}
                          alt={T.PHOTO_ALT(event.title)}
                          className="h-20 w-20 rounded-lg border border-surface-200 object-cover"
                          loading="lazy"
                        />
                      </a>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
    </ModalCommon>
  );
}
