import { NavLink, Outlet } from "react-router-dom";
import { LayoutDashboard, ReceiptText, ShoppingBag, Sprout, UserRound } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { useAuthStore } from "@/stores/authStore";
import { cn } from "@/utils";
import { useAccountOverview } from "../hooks/useAccount";
import { ACCOUNT_ROUTES } from "../utils/todoLink";

const T = LABELS.account;

const ITEMS = [
  { to: ACCOUNT_ROUTES.OVERVIEW, label: T.NAV.OVERVIEW, icon: LayoutDashboard, end: true, badge: "todos" },
  { to: ACCOUNT_ROUTES.RENTALS, label: T.NAV.RENTALS, icon: Sprout },
  { to: ACCOUNT_ROUTES.ORDERS, label: T.NAV.ORDERS, icon: ShoppingBag },
  { to: ACCOUNT_ROUTES.TRANSACTIONS, label: T.NAV.TRANSACTIONS, icon: ReceiptText, badge: "due" },
  { to: ACCOUNT_ROUTES.PROFILE, label: T.NAV.PROFILE, icon: UserRound },
] as const;

/** Khu "Tài khoản của tôi": menu bên trái (trên điện thoại là thanh ngang), nội dung bên phải. */
export function AccountLayout() {
  const name = useAuthStore((auth) => auth.user?.full_name || auth.user?.email || "");
  const { data } = useAccountOverview();
  const todoCount = data?.todos.length ?? 0;
  const dueCount = data?.todos.filter((todo) => todo.amount && todo.kind.startsWith("PAY_")).length ?? 0;
  const badges = { todos: todoCount, due: dueCount };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-10 lg:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <p className="mb-3 hidden px-3 text-xs font-semibold uppercase tracking-wide text-surface-500 lg:block">
          {T.TITLE}
        </p>
        <p className="mb-3 hidden truncate px-3 text-sm font-medium text-surface-900 lg:block">{name}</p>
        <nav aria-label={T.TITLE} className="flex gap-1 overflow-x-auto lg:flex-col">
          {ITEMS.map((item) => {
            const Icon = item.icon;
            const count = "badge" in item ? badges[item.badge] : 0;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={"end" in item}
                className={({ isActive }) =>
                  cn(
                    "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                    isActive
                      ? "bg-brand/10 font-semibold text-brand"
                      : "text-surface-600 hover:bg-surface-100 hover:text-surface-900",
                  )
                }
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
                {count > 0 ? (
                  <span
                    className="ml-auto rounded-full bg-rose-100 px-1.5 text-[11px] font-semibold text-rose-700"
                    aria-label={T.TODO_BADGE(count)}
                  >
                    {count}
                  </span>
                ) : null}
              </NavLink>
            );
          })}
        </nav>
      </aside>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
