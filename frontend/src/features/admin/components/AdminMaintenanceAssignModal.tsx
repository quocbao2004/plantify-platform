import React, { useEffect, useState } from "react";
import { LABELS } from "@/constants/labels";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import {
  AdminMaintenanceTask,
  AdminStaffProfile,
  UpdateAdminMaintenancePayload,
} from "../types";

interface AdminMaintenanceAssignModalProps {
  task: AdminMaintenanceTask | null;
  staffList: AdminStaffProfile[];
  open: boolean;
  isLoading?: boolean;
  onClose: () => void;
  onSubmit: (id: string, payload: UpdateAdminMaintenancePayload) => void;
}

export const AdminMaintenanceAssignModal: React.FC<AdminMaintenanceAssignModalProps> = ({
  task,
  staffList,
  open,
  isLoading = false,
  onClose,
  onSubmit,
}) => {
  const [selectedStaff, setSelectedStaff] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (open && task) {
      setSelectedStaff(task.staff || "");
      setNotes(task.notes || "");
    }
  }, [open, task]);

  if (!task) return null;

  const staffOptions = [
    { value: "", label: "-- Chọn nhân viên chăm sóc --", disabled: true },
    ...staffList
      .filter((s) => s.is_available && (s.user.role === "STAFF" || s.user.role === "WARRANTY"))
      .map((s) => ({
        value: s.id,
        label: `${s.user.full_name} (${s.staff_code}) · Hôm nay: ${s.active_tasks_today ?? 0}/${s.max_daily_tasks}`,
      })),
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStaff) return;
    onSubmit(task.id, {
      staff: selectedStaff,
      notes: notes.trim() || undefined,
    });
  };

  return (
    <ModalCommon
      open={open}
      onClose={onClose}
      title={LABELS.admin.MAINTENANCE_MODAL_ASSIGN_TITLE}
      className="max-w-md w-full"
    >
      <FormCommon onSubmit={handleSubmit} isSubmitting={isLoading} className="space-y-4 pt-2">
        <div className="p-3 rounded-lg bg-surface-50 border border-surface-200 space-y-1 text-xs">
          <p className="font-mono font-bold text-surface-900">{task.task_code} · {task.contract_code}</p>
          <p className="text-surface-700 font-medium">{task.title}</p>
          <p className="text-surface-500">{task.recipient_name} · {task.delivery_address}</p>
        </div>

        <SelectCommon
          id="maintenance-assign-staff"
          label="Nhân viên phụ trách"
          value={selectedStaff}
          onChange={(e) => setSelectedStaff(e.target.value)}
          options={staffOptions}
          className="w-full text-xs"
        />

        <TextareaCommon
          id="maintenance-assign-notes"
          label="Ghi chú công việc"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full text-xs resize-none min-h-0"
        />

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-surface-200">
          <ButtonCommon type="button" variant="outline" size="sm" onClick={onClose} disabled={isLoading}>
            {LABELS.common.CLOSE}
          </ButtonCommon>
          <ButtonCommon
            type="submit"
            variant="primary"
            size="sm"
            disabled={!selectedStaff}
            isLoading={isLoading}
          >
            {LABELS.admin.SHIPPING_ACTION_SAVE}
          </ButtonCommon>
        </div>
      </FormCommon>
    </ModalCommon>
  );
};
