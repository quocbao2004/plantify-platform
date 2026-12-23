import { useState } from "react";
import { CalendarClock, ChevronDown, ChevronUp } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/authStore";
import { formatDateOnly } from "@/utils";
import { useAdvanceDemoClock, useDemoClock } from "../hooks/useDemoClock";

const T = LABELS.demoClock;
const STEPS = [1, 3, 7, 30] as const;

/**
 * Thanh "ngày của hệ thống" khi chạy chế độ demo (DEMO_MODE). Mọi vai trò đều thấy ngày đang
 * dùng; quản lý tua được ngày để trình bày các mốc thời gian mà không phải chờ.
 */
export function DemoClockBar() {
  const { data: clock } = useDemoClock();
  const isAdmin = useAuthStore((state) => state.user?.role === "ADMIN");
  const advance = useAdvanceDemoClock();
  const [open, setOpen] = useState(false);
  if (!clock?.enabled) return null;

  const shifted = clock.offset_days > 0;
  return (
    <div className="fixed bottom-4 left-4 z-50 max-w-[calc(100vw-2rem)] rounded-xl border border-amber-300 bg-amber-50/95 text-sm text-amber-900 shadow-lg backdrop-blur-xs">
      <ButtonCommon
        variant="ghost"
        size="unstyled"
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
        aria-expanded={open}
        disabled={!isAdmin}
        onClick={() => setOpen(!open)}
      >
        <CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {T.TODAY} <strong>{formatDateOnly(clock.today)}</strong>
          {shifted ? <span className="ml-1 text-xs">{T.SHIFTED(clock.offset_days)}</span> : null}
        </span>
        {isAdmin ? (
          open ? <ChevronDown className="ml-auto h-4 w-4" /> : <ChevronUp className="ml-auto h-4 w-4" />
        ) : null}
      </ButtonCommon>
      {isAdmin && open ? (
        <div className="space-y-2 border-t border-amber-200 px-3 py-2">
          <p className="text-xs text-amber-800">{T.HELP}</p>
          <div className="flex flex-wrap gap-1.5">
            {STEPS.map((days) => (
              <ButtonCommon
                key={days}
                size="sm"
                variant="outline"
                disabled={advance.isPending}
                onClick={() => advance.mutate({ days })}
              >
                {T.ADVANCE(days)}
              </ButtonCommon>
            ))}
            {shifted ? (
              <ButtonCommon
                size="sm"
                variant="ghost"
                disabled={advance.isPending}
                onClick={() => advance.mutate({ reset: true })}
              >
                {T.RESET}
              </ButtonCommon>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
