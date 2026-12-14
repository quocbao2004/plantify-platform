import React from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingBag,
  Truck,
  FileSignature,
  CalendarClock,
  RotateCcw,
  Leaf,
  FolderTree,
  Sprout,
  MessageCircle,
  Users,
  Settings,
  HelpCircle,
  Bell,
  Home,
  FileText,
  LogOut,
  UserRound,
  ChevronDown,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { LinkCommon } from "@/components/common/LinkCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { DropdownCommon } from "@/components/common/DropdownCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { useLogout } from "@/features/auth/hooks/useAuth";
import { useAuthStore } from "@/stores/authStore";
import { useAdminDashboard } from "../hooks/useAdminDashboard";

const NavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  badge?: number;
  to: string;
}> = ({ icon, label, active, badge, to }) => (
  <LinkCommon
    to={to}
    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      active
        ? "bg-brand text-white shadow-xs"
        : "text-surface-600 hover:bg-surface-100 hover:text-surface-900"
    }`}
  >
    <span className="w-4 h-4 shrink-0">{icon}</span>
    <span className="flex-1">{label}</span>
    {badge ? (
      <span className="ml-auto bg-orange-500 text-white text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">
        {badge}
      </span>
    ) : null}
  </LinkCommon>
);

const AdminSidebar: React.FC = () => {
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const isSuperAdmin = Boolean(
    (user as { is_superuser?: boolean; role?: string } | null)?.is_superuser ||
      user?.role === "ADMIN"
  );

  const isOverview = pathname === "/admin" || pathname === "/admin/";
  const isAccounts = pathname.startsWith("/admin/accounts");
  const isOrders = pathname.startsWith("/admin/orders");
  const isShipping = pathname.startsWith("/admin/shipping");
  const isMaintenance = pathname.startsWith("/admin/maintenance");
  const isContracts = pathname.startsWith("/admin/contracts");
  const isReturns = pathname.startsWith("/admin/returns");
  const isPlants = pathname.startsWith("/admin/plants");
  const isCategories = pathname.startsWith("/admin/categories");
  const isConsults = pathname.startsWith("/admin/consults");
  const isSettings = pathname.startsWith("/admin/settings");

  return (
    <aside className="w-56 shrink-0 flex flex-col bg-white border-r border-surface-200 min-h-screen sticky top-0">
      {/* Brand Header — lấy icon Sprout giống logo trang chủ */}
      <div className="px-5 py-4 border-b border-surface-100 flex items-center">
        <LinkCommon
          to="/"
          className="inline-flex items-center gap-2 text-surface-900 hover:opacity-85 transition-opacity"
          aria-label={LABELS.navigation.BRAND_HOME}
          title={LABELS.navigation.BRAND_HOME}
        >
          <Sprout className="w-6 h-6 text-brand stroke-[1.5]" aria-hidden="true" />
          <span className="font-serif text-lg font-bold tracking-tight text-surface-900">
            {LABELS.common.BRAND}
          </span>
          <span className="text-[9px] text-brand -ml-1 -mt-2 font-semibold" aria-hidden="true">
            {LABELS.common.REGISTERED}
          </span>
        </LinkCommon>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4">
        {/* Nhóm 1: TỔNG QUAN */}
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mb-2">
          {LABELS.admin.SIDEBAR_GROUP_OVERVIEW}
        </p>
        <NavItem
          icon={<LayoutDashboard />}
          label={LABELS.admin.SIDEBAR_OVERVIEW}
          active={isOverview}
          to="/admin"
        />
        <NavItem
          icon={<ShoppingBag />}
          label={LABELS.admin.SIDEBAR_ORDERS}
          active={isOrders}
          to="/admin/orders"
        />
        <NavItem
          icon={<Truck />}
          label={LABELS.admin.SIDEBAR_SHIPPING}
          active={isShipping}
          to="/admin/shipping"
        />
        <NavItem
          icon={<CalendarClock />}
          label={LABELS.admin.SIDEBAR_MAINTENANCE}
          active={isMaintenance}
          to="/admin/maintenance"
        />
        <NavItem
          icon={<FileSignature />}
          label={LABELS.admin.SIDEBAR_CONTRACTS}
          active={isContracts}
          to="/admin/contracts"
        />
        <NavItem
          icon={<RotateCcw />}
          label={LABELS.admin.SIDEBAR_RETURNS}
          active={isReturns}
          to="/admin/returns"
        />
        <NavItem
          icon={<Leaf />}
          label={LABELS.admin.SIDEBAR_PLANTS}
          active={isPlants}
          to="/admin/plants"
        />
        <NavItem
          icon={<FolderTree />}
          label={LABELS.admin.SIDEBAR_CATEGORIES}
          active={isCategories}
          to="/admin/categories"
        />
        <NavItem
          icon={<MessageCircle />}
          label={LABELS.admin.SIDEBAR_CONSULT}
          active={isConsults}
          to="/admin/consults"
        />
        <NavItem
          icon={<Users />}
          label={LABELS.admin.SIDEBAR_CUSTOMERS}
          active={isAccounts}
          to="/admin/accounts"
        />
        <NavItem
          icon={<Settings />}
          label={LABELS.admin.SIDEBAR_SETTINGS}
          active={isSettings}
          to="/admin/settings"
        />
        <div className="space-y-1">
          <NavItem
            icon={<LayoutDashboard />}
            label={LABELS.admin.SIDEBAR_OVERVIEW}
            active={isOverview}
            to="/admin"
          />
        </div>

        {/* Nhóm 2: BÁN HÀNG & CHO THUÊ */}
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mt-5 mb-2">
          {LABELS.admin.SIDEBAR_GROUP_SALES_RENTALS}
        </p>
        <div className="space-y-1">
          <NavItem
            icon={<ShoppingBag />}
            label={LABELS.admin.SIDEBAR_ORDERS}
            active={isOrders}
            to="/admin/orders"
          />
          <NavItem
            icon={<FileText />}
            label={LABELS.admin.NAV_CONTRACTS}
            active={isContracts}
            to="/admin/contracts"
          />
          <NavItem
            icon={<Truck />}
            label={LABELS.admin.SIDEBAR_SHIPPING}
            active={isShipping}
            to="/admin/shipping"
          />
          <NavItem
            icon={<RotateCcw />}
            label={LABELS.admin.SIDEBAR_RETURNS}
            active={isReturns}
            to="/admin/returns"
          />
        </div>

        {/* Nhóm 3: SẢN PHẨM & KHÁCH HÀNG */}
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mt-5 mb-2">
          {LABELS.admin.SIDEBAR_GROUP_PRODUCTS_CUSTOMERS}
        </p>
        <div className="space-y-1">
          <NavItem
            icon={<Leaf />}
            label={LABELS.admin.SIDEBAR_PLANTS}
            active={isPlants}
            to="/admin/plants"
          />
          <NavItem
            icon={<FolderTree />}
            label={LABELS.admin.SIDEBAR_CATEGORIES}
            active={isCategories}
            to="/admin/categories"
          />
          <NavItem
            icon={<MessageCircle />}
            label={LABELS.admin.SIDEBAR_CONSULT}
            active={isConsults}
            to="/admin/consults"
          />
        </div>

        {/* Nhóm 4: HỆ THỐNG */}
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 mt-5 mb-2">
          {LABELS.admin.SIDEBAR_GROUP_SYSTEM}
        </p>
        <div className="space-y-1">
          {isSuperAdmin && (
            <NavItem
              icon={<Users />}
              label={LABELS.admin.SIDEBAR_CUSTOMERS}
              active={isCustomers}
              to="/admin/customers"
            />
          )}
          <NavItem
            icon={<Settings />}
            label={LABELS.admin.SIDEBAR_SETTINGS}
            active={isSettings}
            to="/admin/settings"
          />
        </div>
      </nav>

      {/* Promo banner */}
      <div className="mx-3 mb-3 rounded-xl bg-brand/5 p-3 border border-brand/10">
        <div className="w-full h-16 rounded-lg bg-brand/10 mb-2 flex items-center justify-center">
          <Leaf className="w-7 h-7 text-brand/40" />
        </div>
        <p className="text-xs font-semibold text-brand leading-snug">
          {LABELS.admin.SIDEBAR_PROMO_TITLE}
        </p>
        <p className="text-[11px] text-surface-500 mt-0.5 leading-snug">
          {LABELS.admin.SIDEBAR_PROMO_DESC}
        </p>
      </div>

      {/* Help link */}
      <div className="px-3 py-3 border-t border-surface-100">
        <NavItem
          icon={<HelpCircle />}
          label={LABELS.admin.SIDEBAR_HELP}
          to="/help"
        />
      </div>
    </aside>
  );
};

const AdminHeader: React.FC = () => {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const logout = useLogout();
  const { data: summary } = useAdminDashboard();

  const pendingOrders = summary?.stats?.pending_orders ?? 0;
  const pendingContracts = summary?.stats?.pending_contracts ?? 0;
  const cancelPendingContracts =
    summary?.stats?.cancellation_pending_contracts ?? 0;

  const notificationItems = [
    ...(pendingOrders > 0
      ? [
          {
            key: "orders",
            label: LABELS.admin.HEADER_NOTIF_PENDING_ORDERS(pendingOrders),
            to: "/admin/orders",
            icon: <ShoppingBag className="w-3.5 h-3.5 text-amber-600" />,
          },
        ]
      : []),
    ...(pendingContracts > 0
      ? [
          {
            key: "contracts",
            label: LABELS.admin.HEADER_NOTIF_PENDING_CONTRACTS(pendingContracts),
            to: "/admin/contracts",
            icon: <FileText className="w-3.5 h-3.5 text-brand" />,
          },
        ]
      : []),
    ...(cancelPendingContracts > 0
      ? [
          {
            key: "cancel-contracts",
            label: LABELS.admin.HEADER_NOTIF_CANCEL_CONTRACTS(
              cancelPendingContracts
            ),
            to: "/admin/contracts",
            icon: <RotateCcw className="w-3.5 h-3.5 text-rose-600" />,
          },
        ]
      : []),
  ];

  const hasNotifications = notificationItems.length > 0;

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
        {/* Notifications Dropdown */}
        <DropdownCommon
          align="right"
          triggerVariant="ghost"
          triggerSize="unstyled"
          triggerClassName="relative w-9 h-9 rounded-lg hover:bg-surface-100 flex items-center justify-center transition-colors p-0"
          menuClassName="min-w-[260px]"
          trigger={
            <>
              <Bell
                className="w-4 h-4 text-surface-600"
                aria-label={LABELS.admin.HEADER_NOTIFICATION}
              />
              {hasNotifications && (
                <span
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-orange-500 ring-2 ring-white"
                  aria-hidden="true"
                />
              )}
            </>
          }
        >
          <div className="px-3.5 py-2 border-b border-surface-100">
            <p className="text-xs font-semibold text-surface-800">
              {LABELS.admin.HEADER_NOTIFICATION}
            </p>
          </div>
          {notificationItems.length === 0 ? (
            <p className="px-3.5 py-4 text-xs text-surface-400 text-center">
              {LABELS.admin.HEADER_NOTIF_EMPTY}
            </p>
          ) : (
            <div className="py-1">
              {notificationItems.map((item) => (
                <ButtonCommon
                  key={item.key}
                  type="button"
                  variant="unstyled"
                  size="unstyled"
                  onClick={() => navigate(item.to)}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-surface-700 hover:bg-surface-50 transition-colors text-left"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </ButtonCommon>
              ))}
            </div>
          )}
        </DropdownCommon>

        {/* Admin Account Dropdown */}
        <DropdownCommon
          align="right"
          triggerVariant="unstyled"
          triggerSize="unstyled"
          triggerClassName="flex items-center gap-2.5 px-2 py-1 rounded-xl hover:bg-surface-100 transition-colors"
          menuClassName="min-w-[220px]"
          trigger={
            <>
              <div className="w-8 h-8 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center shadow-2xs ring-1 ring-brand/20">
                {initials}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-xs font-semibold text-surface-800 leading-tight">
                  {user?.full_name || user?.email || LABELS.admin.HEADER_ADMIN_ROLE}
                </p>
                <p className="text-[10px] text-surface-400">
                  {LABELS.admin.HEADER_ADMIN_ROLE}
                </p>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-surface-400 hidden sm:block" />
            </>
          }
        >
          <div className="py-1">
            <LinkCommon
              to="/"
              className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-surface-700 hover:bg-surface-50 transition-colors w-full"
            >
              <Home className="w-3.5 h-3.5 text-surface-500" />
              <span>{LABELS.admin.HEADER_MENU_STORE}</span>
            </LinkCommon>
            <LinkCommon
              to="/profile"
              className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-surface-700 hover:bg-surface-50 transition-colors w-full"
            >
              <UserRound className="w-3.5 h-3.5 text-surface-500" />
              <span>{LABELS.admin.HEADER_MENU_PROFILE}</span>
            </LinkCommon>
            <LinkCommon
              to="/admin/settings"
              className="flex items-center gap-2.5 px-3.5 py-2 text-xs text-surface-700 hover:bg-surface-50 transition-colors w-full"
            >
              <Settings className="w-3.5 h-3.5 text-surface-500" />
              <span>{LABELS.admin.HEADER_MENU_SETTINGS}</span>
            </LinkCommon>
          </div>
          <div className="pt-1 border-t border-surface-100">
            <ButtonCommon
              type="button"
              variant="unstyled"
              size="unstyled"
              onClick={logout}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-rose-600 hover:bg-rose-50 transition-colors text-left font-medium"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-500" />
              <span>{LABELS.admin.HEADER_MENU_LOGOUT}</span>
            </ButtonCommon>
          </div>
        </DropdownCommon>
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
