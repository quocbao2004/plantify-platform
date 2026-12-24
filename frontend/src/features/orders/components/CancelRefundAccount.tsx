import { useQueryClient } from "@tanstack/react-query";
import { RefundAccountForm } from "@/components/common/RefundAccountForm";
import { isRefundOpen, type RefundInfo } from "@/types/refund";
import { orderApi } from "../api/orderApi";

/** Ô nhập tài khoản nhận tiền của đơn đã hủy, chỉ hiện khi cửa hàng chưa hoàn. */
export function CancelRefundAccount({ requestId, refund }: { requestId: string; refund?: RefundInfo | null }) {
  const queryClient = useQueryClient();
  if (!refund || !isRefundOpen(refund.status)) return null;
  return (
    <RefundAccountForm
      id={requestId}
      account={refund}
      onSave={async (account) => {
        await orderApi.saveRefundAccount(requestId, account);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["user-returns"] }),
          queryClient.invalidateQueries({ queryKey: ["orders"] }),
        ]);
      }}
    />
  );
}
