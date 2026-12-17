import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { LinkCommon } from "./LinkCommon";

export interface GroupedNavItem {
  key: string;
  label: string;
  to: string;
  icon: ReactNode;
  active?: boolean;
  /** Số việc đang chờ; 0 hoặc không có thì không hiện */
  badge?: number;
}

export interface GroupedNavGroup {
  key: string;
  label: string;
  items: GroupedNavItem[];
  /** Icon của nhóm, dùng khi menu thu gọn */
  icon?: ReactNode;
  /** Hiện thẳng các mục, không có tiêu đề gập/mở (ví dụ Tổng quan) */
  flat?: boolean;
}

function CountBadge({ count, className = "" }: { count?: number; className?: string }) {
  if (!count) return null;
  return (
    <span
      className={cn(
        "ml-auto min-w-5 rounded-full bg-orange-500 px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-white",
        className,
      )}
      aria-label={LABELS.common.PENDING_COUNT(count)}
      title={LABELS.common.PENDING_COUNT(count)}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function NavItemCommon({ item, nested = false }: { item: GroupedNavItem; nested?: boolean }) {
  return (
    <LinkCommon
      to={item.to}
      aria-current={item.active ? "page" : undefined}
      className={cn(
        "flex items-center gap-3 rounded-lg py-2 text-sm font-medium transition-colors",
        nested ? "pl-9 pr-3" : "px-3",
        item.active
          ? "bg-brand text-white shadow-xs"
          : "text-surface-600 hover:bg-surface-100 hover:text-surface-900",
      )}
    >
      {nested ? null : <span className="h-4 w-4 shrink-0">{item.icon}</span>}
      <span className="flex-1 truncate">{item.label}</span>
      <CountBadge count={item.badge} className={item.active ? "bg-white text-brand" : ""} />
    </LinkCommon>
  );
}

const total = (items: GroupedNavItem[]) => items.reduce((sum, item) => sum + (item.badge ?? 0), 0);

function readOpen(storageKey?: string): Record<string, boolean> {
  if (!storageKey || typeof window === "undefined") return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) ?? "{}");
    return stored && typeof stored === "object" ? stored : {};
  } catch {
    return {};
  }
}

function NavGroup({
  group,
  open,
  onToggle,
}: {
  group: GroupedNavGroup;
  open: boolean;
  onToggle: () => void;
}) {
  const panelId = useId();
  const active = group.items.some((item) => item.active);
  return (
    <section>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-semibold transition-colors hover:bg-surface-100",
          active && !open ? "text-brand" : "text-surface-800",
        )}
      >
        <span className="h-4 w-4 shrink-0 text-surface-500">{group.icon}</span>
        <span className="flex-1 truncate">{group.label}</span>
        {open ? null : <CountBadge count={total(group.items)} />}
        <ChevronDown
          className={cn("h-3.5 w-3.5 shrink-0 text-surface-400 transition-transform", open ? "" : "-rotate-90")}
          aria-hidden="true"
        />
      </button>
      <div id={panelId} hidden={!open} className="mt-0.5 space-y-0.5">
        {group.items.map((item) => (
          <NavItemCommon key={item.key} item={item} nested />
        ))}
      </div>
    </section>
  );
}

/** Menu thu gọn: mỗi nhóm một icon, rê chuột hoặc focus thì hiện danh sách mục bên cạnh. */
function CollapsedGroup({ group }: { group: GroupedNavGroup }) {
  const active = group.items.some((item) => item.active);
  const count = total(group.items);
  const only = group.flat && group.items.length === 1 ? group.items[0] : null;
  const triggerClass = cn(
    "relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
    active ? "bg-brand text-white" : "text-surface-600 hover:bg-surface-100 hover:text-surface-900",
  );
  const dot = count ? (
    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white" aria-hidden="true" />
  ) : null;

  return (
    <div className="group/nav relative flex justify-center">
      {only ? (
        <LinkCommon to={only.to} aria-label={only.label} title={only.label} aria-current={only.active ? "page" : undefined} className={triggerClass}>
          <span className="h-4 w-4">{only.icon}</span>
          {dot}
        </LinkCommon>
      ) : (
        <button type="button" aria-label={group.label} aria-haspopup="menu" className={triggerClass}>
          <span className="h-4 w-4">{group.icon}</span>
          {dot}
        </button>
      )}
      {only ? null : (
        <div className="invisible absolute left-full top-0 z-40 pl-2 opacity-0 transition-opacity group-focus-within/nav:visible group-focus-within/nav:opacity-100 group-hover/nav:visible group-hover/nav:opacity-100">
          <div className="w-56 rounded-xl border border-surface-200 bg-white p-1.5 shadow-lg">
            <p className="px-3 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-widest text-surface-400">
              {group.label}
            </p>
            {group.items.map((item) => (
              <NavItemCommon key={item.key} item={item} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function GroupedNavCommon({
  groups,
  className = "",
  storageKey,
  collapsed = false,
}: {
  groups: GroupedNavGroup[];
  className?: string;
  /** Lưu nhóm nào đang mở vào localStorage dưới khóa này */
  storageKey?: string;
  /** Chỉ hiện icon nhóm */
  collapsed?: boolean;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() => readOpen(storageKey));
  const activeGroup = groups.find((group) => group.items.some((item) => item.active))?.key;

  // Vào trang thuộc nhóm nào thì mở nhóm đó.
  useEffect(() => {
    if (activeGroup) setOpen((current) => (current[activeGroup] ? current : { ...current, [activeGroup]: true }));
  }, [activeGroup]);

  useEffect(() => {
    if (storageKey) window.localStorage.setItem(storageKey, JSON.stringify(open));
  }, [open, storageKey]);

  if (collapsed) {
    return (
      <nav className={className}>
        {groups.map((group) => (
          <CollapsedGroup key={group.key} group={group} />
        ))}
      </nav>
    );
  }

  return (
    <nav className={className}>
      {groups.map((group) =>
        group.flat ? (
          <div key={group.key} className="space-y-0.5">
            {group.items.map((item) => (
              <NavItemCommon key={item.key} item={item} />
            ))}
          </div>
        ) : (
          <NavGroup
            key={group.key}
            group={group}
            open={Boolean(open[group.key])}
            onToggle={() => setOpen((current) => ({ ...current, [group.key]: !current[group.key] }))}
          />
        ),
      )}
    </nav>
  );
}
