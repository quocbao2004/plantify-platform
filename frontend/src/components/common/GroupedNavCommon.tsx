import type { ReactNode } from "react";
import { LinkCommon } from "./LinkCommon";

export interface GroupedNavItem {
  key: string;
  label: string;
  to: string;
  icon: ReactNode;
  active?: boolean;
}

export interface GroupedNavGroup {
  key: string;
  label: string;
  items: GroupedNavItem[];
}

export function NavItemCommon({ item }: { item: GroupedNavItem }) {
  return (
    <LinkCommon
      to={item.to}
      aria-current={item.active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
        item.active
          ? "bg-brand text-white shadow-xs"
          : "text-surface-600 hover:bg-surface-100 hover:text-surface-900"
      }`}
    >
      <span className="h-4 w-4 shrink-0">{item.icon}</span>
      <span className="flex-1">{item.label}</span>
    </LinkCommon>
  );
}

export function GroupedNavCommon({
  groups,
  className = "",
}: {
  groups: GroupedNavGroup[];
  className?: string;
}) {
  return (
    <nav className={className}>
      {groups.map((group) => (
        <section key={group.key}>
          <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-widest text-surface-400">
            {group.label}
          </p>
          <div className="space-y-1">
            {group.items.map((item) => (
              <NavItemCommon key={item.key} item={item} />
            ))}
          </div>
        </section>
      ))}
    </nav>
  );
}
