import {
  BadgeCheck,
  Boxes,
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FileSignature,
  FileStack,
  FolderTree,
  HandCoins,
  HeartPulse,
  Inbox,
  Hourglass,
  LayoutDashboard,
  Leaf,
  MessageCircle,
  PackageCheck,
  BarChart3,
  Star,
  ReceiptText,
  RotateCcw,
  Settings,
  ShoppingBag,
  Sprout,
  Truck,
  UserCog,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { LABELS } from "@/constants/labels";

/** Tab của trang tài khoản; sidebar tách thành hai mục Khách hàng / Nhân viên. */
export const ACCOUNT_TABS = { CUSTOMERS: "customers", STAFF: "staff" } as const;
export type AccountTabParam = (typeof ACCOUNT_TABS)[keyof typeof ACCOUNT_TABS];

/**
 * Nhóm có `items` một phần tử và `flat: true` hiện như mục thường (không gập).
 * Thứ tự trong nhóm Cho thuê theo vòng đời một hợp đồng: duyệt → ký → chăm sóc → hư hỏng → hóa đơn tháng → gia hạn → thu hồi.
 */
export const ADMIN_SIDEBAR_GROUPS = [
  { key: "overview", label: LABELS.admin.SIDEBAR_GROUP_OVERVIEW, icon: LayoutDashboard, flat: true, items: ["overview"] },
  { key: "sales", label: LABELS.admin.SIDEBAR_GROUP_SALES, icon: ShoppingBag, items: ["orders", "shipping", "returns"] },
  {
    key: "rentals",
    label: LABELS.admin.SIDEBAR_GROUP_RENTALS,
    icon: Sprout,
    items: ["inbox", "rentals", "contracts", "maintenance", "damage", "invoices", "extensions", "buyouts", "closings", "rentalReport"],
  },
  { key: "catalog", label: LABELS.admin.SIDEBAR_GROUP_CATALOG, icon: Leaf, items: ["plants", "assets", "categories", "reviews"] },
  { key: "customers", label: LABELS.admin.SIDEBAR_GROUP_CUSTOMERS, icon: Users, items: ["accounts", "consult"] },
  { key: "staff", label: LABELS.admin.SIDEBAR_GROUP_STAFF, icon: BadgeCheck, items: ["staff", "workSchedule"] },
  { key: "system", label: LABELS.admin.SIDEBAR_GROUP_SYSTEM, icon: Wrench, items: ["contractTemplates", "settings"] },
] as const;

interface SidebarItem {
  label: string;
  path: string;
  /** Đường dẫn để tô sáng mục; trang con (…/match/…) cũng tính. Mục khớp dài nhất thắng. */
  match: string;
  icon: LucideIcon;
  exact?: boolean;
  /** Chỉ sáng khi `?tab=` trùng (dùng cho trang tài khoản). */
  tab?: AccountTabParam;
}

export const ADMIN_SIDEBAR_ITEMS = {
  overview: { label: LABELS.admin.SIDEBAR_OVERVIEW, path: "/admin", match: "/admin", icon: LayoutDashboard, exact: true },
  orders: { label: LABELS.admin.SIDEBAR_ORDERS, path: "/admin/orders", match: "/admin/orders", icon: ShoppingBag },
  shipping: { label: LABELS.admin.SIDEBAR_SHIPPING, path: "/admin/shipping", match: "/admin/shipping", icon: Truck },
  returns: { label: LABELS.admin.SIDEBAR_RETURNS, path: "/admin/returns", match: "/admin/returns", icon: RotateCcw },
  inbox: { label: LABELS.admin.SIDEBAR_INBOX, path: "/admin/inbox", match: "/admin/inbox", icon: Inbox },
  rentals: { label: LABELS.admin.SIDEBAR_RENTALS, path: "/admin/rentals", match: "/admin/rentals", icon: ClipboardList },
  contracts: { label: LABELS.admin.SIDEBAR_CONTRACTS, path: "/admin/contracts", match: "/admin/contracts", icon: FileSignature },
  maintenance: { label: LABELS.admin.SIDEBAR_MAINTENANCE, path: "/admin/maintenance", match: "/admin/maintenance", icon: CalendarClock },
  damage: { label: LABELS.admin.SIDEBAR_DAMAGE, path: "/admin/damage", match: "/admin/damage", icon: HeartPulse },
  rentalReport: {
    label: LABELS.admin.SIDEBAR_RENTAL_REPORT,
    path: "/admin/rental-report",
    match: "/admin/rental-report",
    icon: BarChart3,
  },
  invoices: { label: LABELS.admin.SIDEBAR_INVOICES, path: "/admin/invoices", match: "/admin/invoices", icon: ReceiptText },
  extensions: { label: LABELS.admin.SIDEBAR_EXTENSIONS, path: "/admin/extensions", match: "/admin/extensions", icon: Hourglass },
  buyouts: { label: LABELS.admin.SIDEBAR_BUYOUTS, path: "/admin/buyouts", match: "/admin/buyouts", icon: HandCoins },
  closings: { label: LABELS.admin.SIDEBAR_CLOSINGS, path: "/admin/closings", match: "/admin/closings", icon: PackageCheck },
  plants: { label: LABELS.admin.SIDEBAR_PLANTS, path: "/admin/plants", match: "/admin/plants", icon: Leaf },
  assets: { label: LABELS.admin.SIDEBAR_ASSETS, path: "/admin/assets", match: "/admin/assets", icon: Boxes },
  reviews: { label: LABELS.admin.SIDEBAR_REVIEWS, path: "/admin/reviews", match: "/admin/reviews", icon: Star },
  categories: { label: LABELS.admin.SIDEBAR_CATEGORIES, path: "/admin/categories", match: "/admin/categories", icon: FolderTree },
  accounts: {
    label: LABELS.admin.SIDEBAR_CUSTOMERS,
    path: `/admin/accounts?tab=${ACCOUNT_TABS.CUSTOMERS}`,
    match: "/admin/accounts",
    icon: Users,
    tab: ACCOUNT_TABS.CUSTOMERS,
  },
  consult: { label: LABELS.admin.SIDEBAR_CONSULT, path: "/admin/consults", match: "/admin/consults", icon: MessageCircle },
  staff: {
    label: LABELS.admin.SIDEBAR_STAFF,
    path: `/admin/accounts?tab=${ACCOUNT_TABS.STAFF}`,
    match: "/admin/accounts",
    icon: UserCog,
    tab: ACCOUNT_TABS.STAFF,
  },
  workSchedule: {
    label: LABELS.admin.SIDEBAR_WORK_SCHEDULE,
    path: "/admin/work-schedule",
    match: "/admin/work-schedule",
    icon: CalendarDays,
  },
  contractTemplates: {
    label: LABELS.admin.SIDEBAR_CONTRACT_TEMPLATES,
    path: "/admin/contracts/templates",
    match: "/admin/contracts/templates",
    icon: FileStack,
  },
  settings: { label: LABELS.admin.SIDEBAR_SETTINGS, path: "/admin/settings", match: "/admin/settings", icon: Settings },
  help: { label: LABELS.admin.SIDEBAR_HELP, path: "/help", match: "/help", icon: MessageCircle },
} satisfies Record<string, SidebarItem>;

export type AdminSidebarItemKey = keyof typeof ADMIN_SIDEBAR_ITEMS;

/** Khóa nào có số việc chờ (trùng với API `admin/sidebar-counts/`). */
export type AdminSidebarCounts = Partial<Record<AdminSidebarItemKey, number>>;

/** Mục đang xem: khớp đường dẫn dài nhất, rồi tới tab (mặc định tab đầu). */
export function findActiveSidebarItem(pathname: string, search: string): AdminSidebarItemKey | null {
  const tab = new URLSearchParams(search).get("tab") ?? ACCOUNT_TABS.CUSTOMERS;
  let best: AdminSidebarItemKey | null = null;
  let bestLength = -1;
  for (const [key, item] of Object.entries(ADMIN_SIDEBAR_ITEMS) as [AdminSidebarItemKey, SidebarItem][]) {
    const hit = item.exact
      ? pathname === item.match || pathname === `${item.match}/`
      : pathname === item.match || pathname.startsWith(`${item.match}/`);
    if (!hit || (item.tab && item.tab !== tab)) continue;
    if (item.match.length > bestLength) {
      best = key;
      bestLength = item.match.length;
    }
  }
  return best;
}
