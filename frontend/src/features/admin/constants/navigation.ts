import {
  CalendarClock,
  ClipboardList,
  FileSignature,
  FolderTree,
  HeartPulse,
  Hourglass,
  PackageCheck,
  LayoutDashboard,
  Leaf,
  MessageCircle,
  RotateCcw,
  Settings,
  ShoppingBag,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { LABELS } from "@/constants/labels";

export const ADMIN_SIDEBAR_GROUPS = [
  { key: "overview", label: LABELS.admin.SIDEBAR_GROUP_OVERVIEW, items: ["overview"] },
  { key: "sales", label: LABELS.admin.SIDEBAR_GROUP_SALES, items: ["orders", "shipping", "returns"] },
  { key: "rentals", label: LABELS.admin.SIDEBAR_GROUP_RENTALS, items: ["rentals", "maintenance", "damage", "extensions", "closings", "contracts"] },
  { key: "catalog", label: LABELS.admin.SIDEBAR_GROUP_CATALOG, items: ["plants", "categories"] },
  { key: "customers", label: LABELS.admin.SIDEBAR_GROUP_CUSTOMERS, items: ["consult", "accounts"] },
  { key: "system", label: LABELS.admin.SIDEBAR_GROUP_SYSTEM, items: ["settings"] },
] as const;

export const ADMIN_SIDEBAR_ITEMS = {
  overview: { label: LABELS.admin.SIDEBAR_OVERVIEW, path: "/admin", match: "/admin", icon: LayoutDashboard, exact: true },
  orders: { label: LABELS.admin.SIDEBAR_ORDERS, path: "/admin/orders", match: "/admin/orders", icon: ShoppingBag },
  shipping: { label: LABELS.admin.SIDEBAR_SHIPPING, path: "/admin/shipping", match: "/admin/shipping", icon: Truck },
  returns: { label: LABELS.admin.SIDEBAR_RETURNS, path: "/admin/returns", match: "/admin/returns", icon: RotateCcw },
  rentals: { label: LABELS.admin.SIDEBAR_RENTALS, path: "/admin/rentals", match: "/admin/rentals", icon: ClipboardList },
  maintenance: { label: LABELS.admin.SIDEBAR_MAINTENANCE, path: "/admin/maintenance", match: "/admin/maintenance", icon: CalendarClock },
  damage: { label: LABELS.admin.SIDEBAR_DAMAGE, path: "/admin/damage", match: "/admin/damage", icon: HeartPulse },
  extensions: { label: LABELS.admin.SIDEBAR_EXTENSIONS, path: "/admin/extensions", match: "/admin/extensions", icon: Hourglass },
  closings: { label: LABELS.admin.SIDEBAR_CLOSINGS, path: "/admin/closings", match: "/admin/closings", icon: PackageCheck },
  contracts: { label: LABELS.admin.SIDEBAR_CONTRACTS, path: "/admin/contracts", match: "/admin/contracts", icon: FileSignature },
  plants: { label: LABELS.admin.SIDEBAR_PLANTS, path: "/admin/plants", match: "/admin/plants", icon: Leaf },
  categories: { label: LABELS.admin.SIDEBAR_CATEGORIES, path: "/admin/categories", match: "/admin/categories", icon: FolderTree },
  consult: { label: LABELS.admin.SIDEBAR_CONSULT, path: "/admin/consults", match: "/admin/consults", icon: MessageCircle },
  accounts: { label: LABELS.admin.SIDEBAR_CUSTOMERS, path: "/admin/accounts", match: "/admin/accounts", icon: Users },
  settings: { label: LABELS.admin.SIDEBAR_SETTINGS, path: "/admin/settings", match: "/admin/settings", icon: Settings },
  help: { label: LABELS.admin.SIDEBAR_HELP, path: "/help", match: "/help", icon: MessageCircle },
} satisfies Record<string, { label: string; path: string; match: string; icon: LucideIcon; exact?: boolean }>;

export type AdminSidebarItemKey = keyof typeof ADMIN_SIDEBAR_ITEMS;
