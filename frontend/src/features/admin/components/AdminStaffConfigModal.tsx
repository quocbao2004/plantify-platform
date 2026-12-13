import React, { useEffect, useState } from "react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { AdminStaffProfile, UpdateAdminStaffPayload } from "../types";

const HCMC_DISTRICT_OPTIONS = [
  "Quận 1", "Quận 3", "Quận 4", "Quận 5", "Quận 6", "Quận 7",
  "Quận 8", "Quận 10", "Quận 11", "Quận 12", "Quận Bình Thạnh",
  "Quận Phú Nhuận", "Quận Gò Vấp", "Quận Tân Bình", "Quận Tân Phú",
  "Quận Bình Tân", "TP. Thủ Đức", "Huyện Bình Chánh", "Huyện Hóc Môn",
  "Huyện Củ Chi", "Huyện Nhà Bè", "Huyện Cần Giờ",
];

interface AdminStaffConfigModalProps {
  staff: AdminStaffProfile | null;
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (id: string, payload: UpdateAdminStaffPayload) => void;
}

export const AdminStaffConfigModal: React.FC<AdminStaffConfigModalProps> = ({
  staff,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const [isAvailable, setIsAvailable] = useState(true);
  const [maxDailyTasks, setMaxDailyTasks] = useState("8");
  const [serviceAreas, setServiceAreas] = useState<string[]>([]);

  useEffect(() => {
    if (open && staff) {
      setIsAvailable(staff.is_available);
      setMaxDailyTasks(String(staff.max_daily_tasks || 8));
      setServiceAreas(staff.service_areas || []);
    }
  }, [open, staff]);

  if (!staff) return null;

  const toggleArea = (district: string) => {
    setServiceAreas((prev) =>
      prev.includes(district)
        ? prev.filter((item) => item !== district)
        : [...prev, district]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedMax = Math.max(1, Math.min(50, Number(maxDailyTasks) || 8));
    onSubmit(staff.id, {
      is_available: isAvailable,
      max_daily_tasks: parsedMax,
      service_areas: serviceAreas,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={`${LABELS.admin.STAFF_CONFIG_TITLE} — ${staff.user.full_name}`}
      className="max-w-lg w-full"
    >
      <FormCommon onSubmit={handleSubmit} isSubmitting={isLoading} className="space-y-4 pt-2">
        <div className="p-3 rounded-lg bg-surface-50 border border-surface-200 flex items-center justify-between text-xs">
          <div>
            <p className="font-semibold text-surface-900">{staff.staff_code}</p>
            <p className="text-surface-500">{staff.position} · {staff.user.email}</p>
          </div>
          <span className="font-mono text-xs text-surface-700">
            Hôm nay: {staff.active_tasks_today ?? 0} việc
          </span>
        </div>

        <CheckboxCommon
          id="staff-is-available"
          label={LABELS.admin.STAFF_CONFIG_AVAILABLE}
          checked={isAvailable}
          onChange={(e) => setIsAvailable(e.target.checked)}
        />

        <TextFieldCommon
          id="staff-max-daily-tasks"
          type="number"
          min={1}
          max={50}
          label={LABELS.admin.STAFF_CONFIG_MAX_TASKS}
          value={maxDailyTasks}
          onChange={(e) => setMaxDailyTasks(e.target.value)}
        />

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-surface-700">
              {LABELS.admin.STAFF_CONFIG_AREAS}
            </span>
            {serviceAreas.length > 0 && (
              <button
                type="button"
                onClick={() => setServiceAreas([])}
                className="text-[11px] text-brand hover:underline"
              >
                Xóa chọn ({serviceAreas.length})
              </button>
            )}
          </div>
          <p className="text-[11px] text-surface-400">{LABELS.admin.STAFF_CONFIG_AREAS_HINT}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-2 rounded-lg border border-surface-200 bg-white">
            {HCMC_DISTRICT_OPTIONS.map((district) => (
              <label key={district} className="flex items-center gap-2 text-xs text-surface-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={serviceAreas.includes(district)}
                  onChange={() => toggleArea(district)}
                  className="rounded border-surface-300 text-brand focus:ring-brand"
                />
                <span className="truncate">{district}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-200">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon type="submit" variant="primary" size="sm" isLoading={isLoading}>
            {LABELS.admin.CUSTOMERS_EDIT_SAVE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
