import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import {
  Sprout,
  Bell,
  PanelLeftClose,
  PanelLeftOpen,
  ClipboardCheck,
  Home,
  UserRound,
  LogOut,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { APP_ROUTES } from "@/constants";
import { LinkCommon } from "@/components/common/LinkCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { GroupedNavCommon, NavItemCommon } from "@/components/common/GroupedNavCommon";
import { useAuthStore } from "@/stores/authStore";
import { CONSULT_STATUS, DASHBOARD_NEW_PURCHASE_STATUSES } from "../constants/dashboard";
import {
  ADMIN_SIDEBAR_GROUPS,
  ADMIN_SIDEBAR_ITEMS,
  findActiveSidebarItem,
  type AdminSidebarItemKey,
} from "../constants/navigation";
import { useAdminDashboard, useAdminSidebarCounts } from "../hooks/useAdminDashboard";
import { useLogout } from "@/features/auth/hooks/useAuth";
import { useState } from "react";

const SIDEBAR_GROUPS_KEY = "plantify.admin.sidebar.groups";
const SIDEBAR_COLLAPSED_KEY = "plantify.admin.sidebar.collapsed";

const AdminSidebar: React.FC = () => {
  const { pathname, search } = useLocation();
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1",
  );
  const { data: counts } = useAdminSidebarCounts();
  const activeKey = findActiveSidebarItem(pathname, search);
  const groups = ADMIN_SIDEBAR_GROUPS.map((group) => {
    const GroupIcon = group.icon;
    return {
      key: group.key,
      label: group.label,
      flat: "flat" in group && group.flat,
      icon: <GroupIcon />,
      items: group.items.map((itemKey: AdminSidebarItemKey) => {
        const item = ADMIN_SIDEBAR_ITEMS[itemKey];
        const Icon = item.icon;
        return {
          key: itemKey,
          label: item.label,
          to: item.path,
          icon: <Icon />,
          active: itemKey === activeKey,
          badge: counts?.[itemKey],
        };
      }),
    };
  });
  const HelpIcon = ADMIN_SIDEBAR_ITEMS.help.icon;
  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
  };
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;
  const toggleLabel = collapsed ? LABELS.admin.SIDEBAR_EXPAND : LABELS.admin.SIDEBAR_COLLAPSE;

  return (
    <aside
      className={`${collapsed ? "w-16" : "w-56"} shrink-0 flex flex-col bg-white border-r border-surface-200 h-screen sticky top-0 z-30 transition-[width] duration-200`}
    >
      {/* Brand Header — lấy icon Sprout giống logo trang chủ */}
      <div className={`py-4 border-b border-surface-100 flex items-center ${collapsed ? "justify-center px-2" : "px-5"}`}>
        <LinkCommon
          to="/"
          className="inline-flex items-center gap-2 text-surface-900 hover:opacity-85 transition-opacity"
          aria-label={LABELS.navigation.BRAND_HOME}
          title={LABELS.navigation.BRAND_HOME}
        >
          <Sprout className="w-6 h-6 text-brand stroke-[1.5]" aria-hidden="true" />
          {collapsed ? null : (
            <>
              <span className="font-serif text-lg font-bold tracking-tight text-surface-900">
                {LABELS.common.BRAND}
              </span>
              <span className="text-[9px] text-brand -ml-1 -mt-2 font-semibold" aria-hidden="true">
                {LABELS.common.REGISTERED}
              </span>
            </>
          )}
        </LinkCommon>
      </div>

      {/* Navigation */}
      <GroupedNavCommon
        groups={groups}
        collapsed={collapsed}
        storageKey={SIDEBAR_GROUPS_KEY}
        className={collapsed ? "flex-1 space-y-1 px-2 py-4" : "flex-1 space-y-1 overflow-y-auto px-3 py-4"}
      />

      {/* Help link + thu gọn menu */}
      <div className={`py-3 border-t border-surface-100 space-y-1 ${collapsed ? "px-2" : "px-3"}`}>
        {collapsed ? null : (
          <NavItemCommon item={{ key: "help", icon: <HelpIcon />, label: ADMIN_SIDEBAR_ITEMS.help.label, to: ADMIN_SIDEBAR_ITEMS.help.path }} />
        )}
        <ButtonCommon
          variant="ghost"
          size="sm"
          onClick={toggleCollapsed}
          aria-label={toggleLabel}
          title={toggleLabel}
          className={`w-full gap-3 rounded-lg text-sm font-medium text-surface-500 hover:text-surface-900 ${collapsed ? "justify-center px-0" : "justify-start px-3"}`}
        >
          <ToggleIcon className="h-4 w-4" />
          {collapsed ? null : <span>{toggleLabel}</span>}
        </ButtonCommon>
      </div>
    </aside>
  );
};

const AdminHeader: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();
  const [openMenu, setOpenMenu] = useState<"notifications" | "account" | null>(null);
  const { data } = useAdminDashboard();
  const pendingPurchases = data?.stats.pending_purchase_orders ?? 0;
  const pendingRentals = data?.stats.pending_rental_orders ?? 0;
  const notificationCount = pendingPurchases + pendingRentals;
  const newPurchaseOrders = (data?.recent_orders ?? []).filter((order) => DASHBOARD_NEW_PURCHASE_STATUSES.includes(order.status.toLowerCase() as (typeof DASHBOARD_NEW_PURCHASE_STATUSES)[number]));
  const newRentalOrders = (data?.recent_consults ?? []).filter((rental) => rental.status === CONSULT_STATUS.NOT_CALLED);

  const initials = user?.full_name
    ? user.full_name
        .split(" ")
        .filter(Boolean)
        .slice(-2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()
    : "AD";

  return (
    <header className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs border-b border-surface-200/80 px-6 lg:px-8 py-3 flex items-center gap-4 shadow-2xs">
      {/* Global quick search using TextFieldCommon */}
      <div className="flex-1 max-w-sm">
        <TextFieldCommon
          type="search"
          label={LABELS.admin.HEADER_SEARCH_PLACEHOLDER}
          hideLabel
          placeholder={LABELS.admin.HEADER_SEARCH_PLACEHOLDER}
          className="text-xs h-9 bg-surface-50/80 border-surface-200 rounded-lg focus:bg-white"
          rightElement={
            <kbd className="hidden sm:inline-flex text-[10px] text-surface-400 bg-surface-100 px-1.5 py-0.5 rounded border border-surface-200">
              {LABELS.admin.SEARCH_SHORTCUT}
            </kbd>
          }
        />
      </div>

      {/* Right controls */}
      <div className="ml-auto flex items-center gap-3">
        {/* Notifications Button using ButtonCommon */}
        <div className="relative">
        <ButtonCommon
          variant="ghost"
          size="unstyled"
          aria-label={LABELS.admin.HEADER_NOTIFICATION}
          className="relative w-8 h-8 rounded-lg hover:bg-surface-100 flex items-center justify-center transition-colors p-0"
          aria-expanded={openMenu === "notifications"}
          onClick={() => setOpenMenu(openMenu === "notifications" ? null : "notifications")}
        >
          <Bell className="w-4 h-4 text-surface-600" />
          <span
            className={`absolute top-1 right-1 min-w-2 h-2 rounded-full ring-2 ring-white ${notificationCount ? "bg-orange-500" : "bg-surface-300"}`}
            aria-hidden="true"
          />
        </ButtonCommon>
        {openMenu === "notifications" && <div className="absolute right-0 top-10 z-30 w-72 rounded-xl border border-surface-200 bg-white p-3 shadow-lg">
          <p className="px-2 pb-2 text-xs font-semibold text-surface-800">{LABELS.admin.HEADER_NOTIFICATIONS_TITLE}</p>
          {notificationCount ? <div className="space-y-2">
            {pendingPurchases > 0 && <div><p className="px-2 py-1 text-[11px] font-semibold text-surface-500">{LABELS.admin.HEADER_NOTIFICATION_PURCHASE(pendingPurchases)}</p>
              {newPurchaseOrders.map((order) => <LinkCommon key={order.id} to="/admin/orders" onClick={() => setOpenMenu(null)} className="block truncate rounded-lg px-2 py-1.5 text-xs text-surface-700 hover:bg-surface-50">{LABELS.admin.HEADER_NOTIFICATION_ORDER_ITEM(order.id, order.customer_name)}</LinkCommon>)}
              <LinkCommon to="/admin/orders" onClick={() => setOpenMenu(null)} className="block px-2 py-1 text-xs font-semibold text-brand">{LABELS.admin.HEADER_NOTIFICATION_OPEN}</LinkCommon>
            </div>}
            {pendingRentals > 0 && <div><p className="px-2 py-1 text-[11px] font-semibold text-surface-500">{LABELS.admin.HEADER_NOTIFICATION_RENTAL(pendingRentals)}</p>
              {newRentalOrders.map((rental) => <LinkCommon key={rental.id} to="/admin/contracts" onClick={() => setOpenMenu(null)} className="block truncate rounded-lg px-2 py-1.5 text-xs text-surface-700 hover:bg-surface-50">{LABELS.admin.HEADER_NOTIFICATION_ORDER_ITEM(rental.id, rental.customer_name)}</LinkCommon>)}
              <LinkCommon to="/admin/contracts" onClick={() => setOpenMenu(null)} className="block px-2 py-1 text-xs font-semibold text-brand">{LABELS.admin.HEADER_NOTIFICATION_OPEN}</LinkCommon>
            </div>}
          </div> : <p className="px-2 py-3 text-sm text-surface-500">{LABELS.admin.HEADER_NOTIFICATIONS_EMPTY}</p>}
        </div>}
        </div>

        {/* User badge */}
        <div className="relative">
          <ButtonCommon variant="ghost" size="unstyled" className="flex items-center gap-2.5 rounded-lg p-1 text-left" aria-label={LABELS.admin.HEADER_PROFILE} aria-expanded={openMenu === "account"} onClick={() => setOpenMenu(openMenu === "account" ? null : "account")}>
          <div className="w-8 h-8 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shadow-2xs ring-1 ring-brand/20">
            {initials}
          </div>
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-surface-800 leading-tight">
              {user?.full_name || user?.email || LABELS.admin.HEADER_ADMIN_ROLE}
            </p>
            <p className="text-[10px] text-surface-400">
              {LABELS.admin.HEADER_ADMIN_ROLE}
            </p>
          </div>
          </ButtonCommon>
          {openMenu === "account" && <div className="absolute right-0 top-11 z-30 w-48 rounded-xl border border-surface-200 bg-white p-1.5 shadow-lg">
            <LinkCommon to={APP_ROUTES.STAFF_TASKS} onClick={() => setOpenMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-surface-700 hover:bg-surface-50"><ClipboardCheck className="h-4 w-4" />{LABELS.navigation.STAFF_PORTAL}</LinkCommon>
            <LinkCommon to="/profile" onClick={() => setOpenMenu(null)} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-surface-700 hover:bg-surface-50"><UserRound className="h-4 w-4" />{LABELS.admin.HEADER_PROFILE}</LinkCommon>
            <ButtonCommon variant="ghost" size="sm" onClick={logout} className="w-full justify-start gap-2 rounded-lg px-3 py-2 text-sm text-surface-700"><LogOut className="h-4 w-4" />{LABELS.admin.HEADER_LOGOUT}</ButtonCommon>
          </div>}
        </div>
      </div>
    </header>
  );
};

export const AdminLayout: React.FC = () => {
  return (
    <div className="flex min-h-screen bg-surface-50">
      <AdminSidebar />

      <div className="flex-1 flex flex-col min-w-0">
        <AdminHeader />

        <main className="flex-1 p-6 lg:p-8 max-w-[1600px] w-full mx-auto">
          <ErrorBoundary>
            <Outlet />
          </ErrorBoundary>
        </main>

        {/* Footer — Có nút quay về trang chủ góc phải dưới cùng */}
        <footer className="px-6 lg:px-8 py-3 border-t border-surface-200/80 flex items-center justify-between text-[11px] text-surface-400 bg-white">
          <span>
            {LABELS.common.BRAND} · {LABELS.footer.MADE_IN}
          </span>
          <LinkCommon
            to="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-200 text-xs font-medium text-surface-700 hover:bg-surface-100 hover:text-surface-900 transition-colors shadow-2xs"
          >
            <Home className="w-3.5 h-3.5" />
            {LABELS.navigation.HOME}
          </LinkCommon>
        </footer>
      </div>
    </div>
  );
};
