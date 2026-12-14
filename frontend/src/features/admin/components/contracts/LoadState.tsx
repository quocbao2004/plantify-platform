import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LABELS } from "@/constants/labels";

/** Hiện khi trang chưa có dữ liệu: đang tải, hoặc lỗi kèm nút tải lại. */
export function LoadState({ isError, onRetry }: { isError: boolean; onRetry: () => void }) {
  return (
    <div className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">
      {isError ? (
        <div className="space-y-3">
          <p role="alert">{LABELS.contracts.LOAD_ERROR}</p>
          <ButtonCommon variant="outline" size="sm" onClick={onRetry}>
            {LABELS.contracts.RETRY}
          </ButtonCommon>
        </div>
      ) : (
        <p role="status">{LABELS.common.LOADING_DATA}</p>
      )}
    </div>
  );
}
