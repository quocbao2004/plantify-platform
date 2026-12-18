import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { LABELS } from "@/constants/labels";
import { formatDateTime } from "@/utils";
import { notificationsApi, type AppNotification } from "../api/notificationsApi";

const T = LABELS.notifications;
export const NOTIFICATIONS_QUERY_KEY = ["notifications"];
const REFRESH_MS = 60_000;

/** Chuông thông báo trong web: tải lại mỗi phút, bấm một thông báo thì đánh dấu đã đọc và mở trang liên quan. */
export function NotificationBell({ buttonClassName, iconSize = 19 }: { buttonClassName: string; iconSize?: number }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const feed = useQuery({
    queryKey: NOTIFICATIONS_QUERY_KEY,
    queryFn: notificationsApi.list,
    refetchInterval: REFRESH_MS,
    meta: { silentError: true },
  });
  const refresh = () => void queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_QUERY_KEY });
  const read = useMutation({ mutationFn: notificationsApi.read, onSuccess: refresh, meta: { silentError: true } });
  const readAll = useMutation({ mutationFn: notificationsApi.readAll, onSuccess: refresh, meta: { silentError: true } });

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const unread = feed.data?.unread_count ?? 0;
  const items = feed.data?.results ?? [];
  const openItem = (item: AppNotification) => {
    if (!item.read_at) read.mutate(item.id);
    setOpen(false);
    if (item.link) navigate(item.link);
  };

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className={`relative ${buttonClassName}`}
        aria-label={T.OPEN(unread)}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={iconSize} />
        {unread ? (
          <span className="absolute -right-0.5 -top-0.5 min-w-4 rounded-full bg-orange-500 px-1 text-center text-[10px] font-semibold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 top-11 z-40 w-80 max-w-[90vw] rounded-xl border border-surface-200 bg-white shadow-lg">
          <div className="flex items-center justify-between border-b border-surface-100 px-3 py-2">
            <p className="text-sm font-semibold text-surface-900">{T.TITLE}</p>
            {unread ? (
              <button type="button" className="text-xs font-medium text-brand" onClick={() => readAll.mutate()}>
                {T.MARK_ALL}
              </button>
            ) : null}
          </div>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-surface-500">{T.EMPTY}</p>
          ) : (
            <ul className="max-h-96 divide-y divide-surface-100 overflow-y-auto">
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    className={`block w-full px-3 py-2 text-left hover:bg-surface-50 ${item.read_at ? "" : "bg-emerald-50/50"}`}
                    onClick={() => openItem(item)}
                  >
                    <span className="flex items-start gap-2">
                      {item.read_at ? null : (
                        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
                      )}
                      <span className="min-w-0">
                        <span className="block text-sm text-surface-900">{item.title}</span>
                        {item.body ? <span className="block text-xs text-surface-600">{item.body}</span> : null}
                        <span className="block text-[11px] text-surface-400">{formatDateTime(item.created_at)}</span>
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
