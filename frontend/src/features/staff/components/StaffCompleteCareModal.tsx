import React, { useCallback, useEffect, useState } from "react";
import { Camera } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { MAINTENANCE_HEALTH_CONFIG } from "@/features/admin/constants/maintenance";
import type { AdminMaintenanceTask, CarePlant, MaintenanceHealthStatus } from "@/features/admin/types";
import { getApiErrorMessage } from "@/utils/apiError";
import { useCheckPlant } from "../hooks/useStaffTasks";
import type { CompleteCarePayload } from "../types";
import { ProofImageUploader } from "./ProofImageUploader";
import { QrCameraScanner } from "./QrCameraScanner";

const T = LABELS.staff;

const HEALTH_OPTIONS = (Object.keys(MAINTENANCE_HEALTH_CONFIG) as MaintenanceHealthStatus[]).map((value) => ({
  value,
  label: MAINTENANCE_HEALTH_CONFIG[value].label,
}));

/** Mã QR in trên chậu là `<site>/qr/<mã cây>`; nhân viên cũng có thể gõ mã. */
export function scannedCode(raw: string): string {
  let text = raw.trim();
  const at = text.lastIndexOf("/qr/");
  if (at >= 0) text = text.slice(at + 4);
  return text.split(/[?#]/)[0].replace(/^\/+|\/+$/g, "").trim();
}

interface StaffCompleteCareModalProps {
  task: AdminMaintenanceTask | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (taskId: string, payload: CompleteCarePayload) => void;
}

/** Phiếu chăm sóc: nhân viên quét từng cây, chụp ảnh, đánh giá rồi hoàn thành lượt. */
export const StaffCompleteCareModal: React.FC<StaffCompleteCareModalProps> = ({
  task,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const [current, setCurrent] = useState<AdminMaintenanceTask | null>(task);
  const [scan, setScan] = useState("");
  const [scanError, setScanError] = useState("");
  const [selected, setSelected] = useState<CarePlant | null>(null);
  const [health, setHealth] = useState<MaintenanceHealthStatus>("GOOD");
  const [photo, setPhoto] = useState("");
  const [plantNotes, setPlantNotes] = useState("");
  const [damageCause, setDamageCause] = useState("");
  const [damageSeverity, setDamageSeverity] = useState("");
  const [uploading, setUploading] = useState(false);
  const [notes, setNotes] = useState("");
  const checkPlant = useCheckPlant();

  useEffect(() => {
    setCurrent(task);
    setScan("");
    setScanError("");
    setSelected(null);
    setNotes("");
    checkPlant.reset();
    // Chỉ làm mới khi mở cho lượt chăm sóc khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task?.id]);

  const [cameraOpen, setCameraOpen] = useState(false);
  const findPlantRef = React.useRef<(raw: string) => void>(() => undefined);
  // Ổn định để camera không bị mở lại mỗi lần phiếu vẽ lại.
  const handleDetected = useCallback((text: string) => {
    setCameraOpen(false);
    setScan(scannedCode(text));
    findPlantRef.current(text);
  }, []);

  if (!current) return null;

  const plants = current.plants ?? [];
  const items = current.items ?? [];
  const resultOf = (assetId: string) => items.find((item) => item.asset === assetId);
  const checkedCount = plants.filter((plant) => resultOf(plant.asset)).length;
  const isPeriodic = current.task_type === "PERIODIC_CARE";
  const canComplete = isPeriodic ? plants.length > 0 && checkedCount === plants.length : items.length > 0;

  const pick = (plant: CarePlant) => {
    const earlier = resultOf(plant.asset);
    setSelected(plant);
    setHealth(earlier?.health_status ?? "GOOD");
    setPhoto(earlier?.photo ?? "");
    setPlantNotes(earlier?.notes ?? "");
    setDamageCause(earlier?.damage_cause ?? "");
    setDamageSeverity(earlier?.damage_severity ?? "");
    setScan("");
    setScanError("");
    checkPlant.reset();
  };

  const findPlant = (raw: string) => {
    const code = scannedCode(raw);
    if (!code) return;
    const plant = plants.find((item) => item.asset_code.toLowerCase() === code.toLowerCase());
    if (plant) pick(plant);
    else setScanError(T.CARE_UNKNOWN_CODE(code));
  };

  const handleScan = (event: React.FormEvent) => {
    event.preventDefault();
    findPlant(scan);
  };

  findPlantRef.current = findPlant;

  // Cây hư hại: nhân viên tự đánh giá nguyên nhân, mức độ và ghi kết luận để lập biên bản.
  const isDamaged = health === "DAMAGED";
  const damageReady = !isDamaged || Boolean(damageCause && damageSeverity && plantNotes.trim());

  const savePlant = () => {
    if (!selected) return;
    checkPlant.mutate(
      {
        taskId: current.id,
        payload: {
          code: selected.asset_code,
          health_status: health,
          photo,
          notes: plantNotes.trim(),
          ...(isDamaged ? { damage_cause: damageCause, damage_severity: damageSeverity } : {}),
        },
      },
      {
        onSuccess: (updated) => {
          setCurrent(updated);
          setSelected(null);
        },
      },
    );
  };

  return (
    <ModalCommon open={open} onClose={onClose} title={T.MODAL_CARE_TITLE} className="w-full max-w-lg">
      <div className="space-y-4 pt-2 text-sm">
        <div className="space-y-1 rounded-lg border border-surface-200 bg-surface-50 p-3 text-xs">
          <p className="font-mono font-bold text-surface-900">
            {current.task_code} · {current.contract_code}
          </p>
          <p className="font-medium text-surface-700">{current.title}</p>
          <p className="text-surface-500">
            {current.recipient_name} · {current.delivery_address}
          </p>
        </div>
        <p className="text-surface-600">{T.CARE_HELP}</p>

        <form onSubmit={handleScan} className="flex items-end gap-2">
          <TextFieldCommon
            id="care-scan"
            label={T.CARE_SCAN_LABEL}
            placeholder={T.CARE_SCAN_PLACEHOLDER}
            value={scan}
            onChange={(event) => setScan(event.target.value)}
            error={scanError || undefined}
            wrapperClassName="flex-1"
            autoComplete="off"
          />
          <ButtonCommon
            type="button"
            variant="outline"
            size="sm"
            aria-label={T.QR_SCAN_BUTTON}
            title={T.QR_SCAN_BUTTON}
            onClick={() => setCameraOpen(true)}
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">{T.QR_SCAN_BUTTON}</span>
          </ButtonCommon>
          <ButtonCommon type="submit" variant="secondary" size="sm" disabled={!scan.trim()}>
            {T.CARE_SCAN_BUTTON}
          </ButtonCommon>
        </form>
        <QrCameraScanner open={cameraOpen} onClose={() => setCameraOpen(false)} onDetected={handleDetected} />

        <div className="space-y-1">
          <p className="text-xs font-medium text-surface-700">{T.CARE_PROGRESS(checkedCount, plants.length)}</p>
          <ul className="divide-y divide-surface-100 rounded-lg border border-surface-200">
            {plants.map((plant) => {
              const result = resultOf(plant.asset);
              const config = result ? MAINTENANCE_HEALTH_CONFIG[result.health_status] : null;
              return (
                <li key={plant.asset}>
                  <button
                    type="button"
                    onClick={() => pick(plant)}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-surface-50 ${
                      selected?.asset === plant.asset ? "bg-brand-sage" : ""
                    }`}
                  >
                    <span>
                      <span className="font-mono font-semibold text-surface-900">{plant.asset_code}</span>
                      <span className="text-surface-600"> · {plant.plant_name} ({plant.size})</span>
                    </span>
                    {config ? (
                      <BadgeCommon variant={config.variant} size="sm">
                        {config.label}
                      </BadgeCommon>
                    ) : (
                      <span className="text-surface-400">{T.CARE_NOT_CHECKED}</span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {selected ? (
          <div className="space-y-3 rounded-lg border border-brand-line p-3">
            <p className="font-semibold text-surface-900">{T.CARE_PLANT_TITLE(selected.asset_code, selected.plant_name)}</p>
            <SelectCommon
              id="care-health-status"
              label={T.CARE_HEALTH}
              value={health}
              onChange={(event) => setHealth(event.target.value as MaintenanceHealthStatus)}
              options={HEALTH_OPTIONS}
              className="w-full text-xs"
            />
            <ProofImageUploader
              key={selected.asset}
              id={`care-photo-${selected.asset}`}
              label={T.CARE_PHOTO}
              value={photo}
              onChange={setPhoto}
              onUploadingChange={setUploading}
              disabled={checkPlant.isPending}
            />
            {isDamaged ? (
              <div className="space-y-3 rounded-lg border border-rose-200 bg-rose-50/50 p-3">
                <p className="text-xs text-rose-800">{T.CARE_DAMAGE_HELP}</p>
                <SelectCommon
                  id="care-damage-cause"
                  label={T.CARE_DAMAGE_CAUSE}
                  value={damageCause}
                  onChange={(event) => setDamageCause(event.target.value)}
                  options={[{ value: "", label: T.CARE_DAMAGE_PICK, disabled: true }, ...LABELS.adminDamage.CAUSE_OPTIONS]}
                  className="w-full text-xs"
                />
                <SelectCommon
                  id="care-damage-severity"
                  label={T.CARE_DAMAGE_SEVERITY}
                  value={damageSeverity}
                  onChange={(event) => setDamageSeverity(event.target.value)}
                  options={[{ value: "", label: T.CARE_DAMAGE_PICK, disabled: true }, ...LABELS.adminDamage.SEVERITY_OPTIONS]}
                  className="w-full text-xs"
                />
              </div>
            ) : null}
            <TextareaCommon
              id="care-plant-notes"
              label={isDamaged ? LABELS.adminDamage.NOTES : T.CARE_PLANT_NOTES}
              rows={2}
              maxLength={1000}
              value={plantNotes}
              onChange={(event) => setPlantNotes(event.target.value)}
              className="w-full resize-none text-xs"
            />
            {checkPlant.error ? (
              <p role="alert" className="text-red-600">
                {getApiErrorMessage(checkPlant.error)}
              </p>
            ) : null}
            <div className="flex justify-end">
              <ButtonCommon
                size="sm"
                disabled={!photo || uploading || !damageReady}
                isLoading={checkPlant.isPending}
                onClick={savePlant}
              >
                {T.CARE_SAVE_PLANT}
              </ButtonCommon>
            </div>
          </div>
        ) : null}

        <TextareaCommon
          id="care-notes"
          label={T.CARE_NOTES}
          rows={2}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          className="w-full resize-none text-xs"
        />

        {!canComplete ? (
          <p className="text-xs text-amber-700">{isPeriodic ? T.CARE_ALL_REQUIRED : T.CARE_ONE_REQUIRED}</p>
        ) : null}

        <div className="flex items-center justify-end gap-2 border-t border-surface-200 pt-3">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon
            size="sm"
            disabled={!canComplete || Boolean(selected)}
            isLoading={isLoading}
            onClick={() => onSubmit(current.id, { notes: notes.trim() || undefined })}
          >
            {T.ACTION_COMPLETE_CARE}
          </ButtonCommon>
        </div>
      </div>
    </ModalCommon>
  );
};
