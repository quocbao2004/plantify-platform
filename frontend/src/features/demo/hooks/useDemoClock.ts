import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { setClockOffset } from "@/utils/clock";
import { demoClockApi, type DemoClock } from "../api/demoClockApi";

const DEMO_CLOCK_KEY = ["demo-clock"] as const;

function syncOffset(clock: DemoClock) {
  // Lệch giữa máy chủ và máy này chỉ đáng tin khi đang tua; bình thường dùng giờ máy.
  setClockOffset(clock.enabled && clock.offset_days ? new Date(clock.now).getTime() - Date.now() : 0);
}

export const useDemoClock = () =>
  useQuery({
    queryKey: DEMO_CLOCK_KEY,
    queryFn: async () => {
      const clock = await demoClockApi.get();
      syncOffset(clock);
      return clock;
    },
    staleTime: 60_000,
    meta: { silentError: true },
  });

/** Số việc lịch tự động vừa làm sau khi tua, để người trình bày nói được "hệ thống vừa làm gì". */
function schedulerSummary(result: DemoClock["scheduler"]): string {
  if (!result) return "";
  const parts = Object.entries(MESSAGES.DEMO_CLOCK_RESULT)
    .map(([key, label]) => [label, result[key] ?? 0] as const)
    .filter(([, count]) => count > 0)
    .map(([label, count]) => `${label}: ${count}`);
  return parts.length ? parts.join(" · ") : MESSAGES.DEMO_CLOCK_NOTHING;
}

export const useAdvanceDemoClock = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: demoClockApi.advance,
    meta: { errorMessage: MESSAGES.DEMO_CLOCK_ERROR },
    onSuccess: (clock) => {
      syncOffset(clock);
      queryClient.setQueryData(DEMO_CLOCK_KEY, clock);
      // Ngày đổi thì hạn, trạng thái, hóa đơn... đều có thể đổi: tải lại mọi thứ.
      void queryClient.invalidateQueries({ predicate: (query) => query.queryKey[0] !== DEMO_CLOCK_KEY[0] });
      notify.success(MESSAGES.DEMO_CLOCK_MOVED(clock.today.split("-").reverse().join("/")), {
        description: clock.scheduler_error || schedulerSummary(clock.scheduler),
        duration: 8000,
      });
    },
  });
};
