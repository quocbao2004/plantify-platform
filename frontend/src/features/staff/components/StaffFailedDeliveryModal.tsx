import { useEffect, useState } from "react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextareaCommon } from "@/components/common/TextareaCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import type { AdminShipment } from "@/features/admin/types";
import { todayInputValue } from "@/utils/formatDate";
import { getApiErrorMessage } from "@/utils/apiError";
import { FAILURE_REASONS, type FailureReason, useFailDelivery } from "../hooks/useStaffTasks";

const T = LABELS.staff;

interface StaffFailedDeliveryModalProps {
  shipment: AdminShipment | null;
  onClose: () => void;
}

/** Nhân viên giao báo không giao được cây thuê; cửa hàng sẽ hẹn lại hoặc hủy đơn (BR-25). */
export function StaffFailedDeliveryModal({ shipment, onClose }: StaffFailedDeliveryModalProps) {
  const [reason, setReason] = useState<FailureReason>("CUSTOMER_ABSENT");
  const [note, setNote] = useState("");
  const [nextDate, setNextDate] = useState("");
  const fail = useFailDelivery();

  useEffect(() => {
    setReason("CUSTOMER_ABSENT");
    setNote("");
    setNextDate("");
    fail.reset();
    // Chỉ làm mới khi mở cho vận đơn khác.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shipment?.id]);

  const postponed = reason === "CUSTOMER_POSTPONED";
  const incomplete = (reason === "OTHER" && !note.trim()) || (postponed && !nextDate);

  return (
    <ModalCommon open={Boolean(shipment)} onClose={onClose} title={T.FAILED_TITLE} className="w-full max-w-md">
      {shipment ? (
        <div className="space-y-4 pt-2 text-sm">
          <p className="font-mono text-xs font-bold text-surface-900">{shipment.ship_code}</p>
          <p className="text-surface-600">{T.FAILED_HELP}</p>
          <SelectCommon
            id="failed-reason"
            label={T.FAILED_REASON}
            options={FAILURE_REASONS}
            value={reason}
            onChange={(event) => setReason(event.target.value as FailureReason)}
          />
          {postponed ? (
            <TextFieldCommon
              id="failed-next-date"
              type="date"
              label={T.FAILED_NEXT_DATE}
              required
              min={todayInputValue()}
              value={nextDate}
              onChange={(event) => setNextDate(event.target.value)}
            />
          ) : null}
          {reason === "WRONG_ADDRESS" ? (
            <p className="text-amber-700">{T.FAILED_WRONG_ADDRESS}</p>
          ) : null}
          <TextareaCommon
            id="failed-note"
            label={T.FAILED_NOTE}
            rows={2}
            maxLength={500}
            required={reason === "OTHER"}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
          {fail.error ? (
            <p role="alert" className="text-red-600">
              {getApiErrorMessage(fail.error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-surface-200 pt-3">
            <ButtonCommon variant="outline" size="sm" disabled={fail.isPending} onClick={onClose}>
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              size="sm"
              variant="danger"
              disabled={incomplete}
              isLoading={fail.isPending}
              onClick={() =>
                fail.mutate(
                  {
                    shipmentId: shipment.id,
                    reason,
                    note: note.trim(),
                    ...(postponed ? { next_date: nextDate } : {}),
                  },
                  { onSuccess: onClose },
                )
              }
            >
              {T.FAILED_SUBMIT}
            </ButtonCommon>
          </div>
        </div>
      ) : null}
    </ModalCommon>
  );
}
