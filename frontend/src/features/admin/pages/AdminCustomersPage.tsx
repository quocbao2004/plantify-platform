import React, { useEffect, useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  UserCheck,
  UserX,
  Eye,
  Pencil,
  Shield,
  User as UserIcon,
  Phone,
  Mail,
  Calendar,
  RefreshCw,
  Truck,
  Wrench,
  SlidersHorizontal,
  UserPlus,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { ACCOUNT_TABS } from "../constants/navigation";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { SelectCommon, type SelectOption } from "@/components/common/SelectCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { MESSAGES, VALIDATION_MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { useAdminUsers, useCreateAdminUser, useUpdateAdminUser } from "../hooks/useAdminUsers";
import { useAdminStaffList, useUpdateAdminStaff } from "../hooks/useAdminStaff";
import { AdminStaffConfigModal } from "../components/AdminStaffConfigModal";
import { AdminCreateUserModal } from "../components/AdminCreateUserModal";
import { AdminStaffProfile, AdminUser } from "../types";

type AccountTab = "CUSTOMERS" | "STAFF";

export const AdminCustomersPage: React.FC = () => {
  // Tab lấy từ URL (?tab=customers|staff) để sidebar trỏ thẳng vào từng tab.
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: AccountTab = searchParams.get("tab") === ACCOUNT_TABS.STAFF ? "STAFF" : "CUSTOMERS";
  const setActiveTab = (tab: AccountTab) =>
    setSearchParams({ tab: tab === "STAFF" ? ACCOUNT_TABS.STAFF : ACCOUNT_TABS.CUSTOMERS }, { replace: true });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [staffRoleFilter, setStaffRoleFilter] = useState<string>("ALL");

  // Đổi tab (kể cả từ sidebar) thì bỏ bộ lọc của tab cũ.
  useEffect(() => {
    setSearchTerm("");
    setStatusFilter("ALL");
    setStaffRoleFilter("ALL");
  }, [activeTab]);

  // Selected user for Edit Modal
  const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
  const [editFormData, setEditFormData] = useState<{
    full_name: string;
    phone: string;
    role: string;
    is_active: boolean;
  }>({
    full_name: "",
    phone: "",
    role: "CUSTOMER",
    is_active: true,
  });
  const [editErrors, setEditErrors] = useState<{
    full_name?: string;
    phone?: string;
  }>({});

  // Selected user for Detail Modal
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);

  // Selected user for Lock/Unlock Confirm Modal
  const [targetToggleUser, setTargetToggleUser] = useState<AdminUser | null>(null);
  const [configStaff, setConfigStaff] = useState<AdminStaffProfile | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  const { data: staffProfiles = [] } = useAdminStaffList();
  const { mutate: updateStaffConfig, isPending: isUpdatingStaffConfig } = useUpdateAdminStaff();
  const { mutate: createUser, isPending: isCreatingUser } = useCreateAdminUser();

  // Determine role query:
  // Tab Khách hàng: full role CUSTOMER
  // Tab Nhân viên: full role STAFF (hoặc lọc theo staffRoleFilter nếu admin chọn)
  const queryRole =
    activeTab === "CUSTOMERS"
      ? "CUSTOMER"
      : staffRoleFilter !== "ALL"
      ? staffRoleFilter
      : "STAFF_GROUP";

  // Fetch real user data from backend
  const { data, isLoading, isFetching, refetch } = useAdminUsers({
    search: searchTerm.trim() || undefined,
    role: queryRole,
    is_active:
      statusFilter === "ACTIVE"
        ? true
        : statusFilter === "BLOCKED"
        ? false
        : undefined,
  });

  const { mutate: updateUser, isPending: isUpdating } = useUpdateAdminUser();

  const users = data?.results ?? [];
  const totalCount = data?.count ?? users.length;

  const handleOpenEdit = (user: AdminUser) => {
    setEditingUser(user);
    setEditFormData({
      full_name: user.full_name || "",
      phone: user.phone || "",
      role: user.role || (activeTab === "CUSTOMERS" ? "CUSTOMER" : "STAFF"),
      is_active: user.is_active,
    });
    setEditErrors({});
  };

  const handleSubmitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    const errors: { full_name?: string; phone?: string } = {};
    if (!editFormData.full_name.trim()) {
      errors.full_name = VALIDATION_MESSAGES.NAME_MIN;
    }
    if (editFormData.phone.trim()) {
      if (
        !/^(?:0[35789]\d{8}|\+?84[35789]\d{8})$/.test(editFormData.phone.trim())
      ) {
        errors.phone = VALIDATION_MESSAGES.PHONE_INVALID;
      }
    }

    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    updateUser(
      {
        id: editingUser.id,
        payload: {
          full_name: editFormData.full_name.trim(),
          phone: editFormData.phone.trim(),
          role: editFormData.role,
          is_active: editFormData.is_active,
        },
      },
      {
        onSuccess: () => {
          setEditingUser(null);
          notify.success(MESSAGES.USER_UPDATED);
        },
        onError: (err: any) => {
          const detailMsg =
            err?.response?.data?.error?.details?.phone?.[0] ||
            err?.response?.data?.error?.details?.full_name?.[0] ||
            err?.response?.data?.message ||
            MESSAGES.USER_UPDATE_ERROR;
          notify.error(detailMsg);
        },
      }
    );
  };

  const handleConfirmToggle = () => {
    if (!targetToggleUser) return;
    updateUser(
      {
        id: targetToggleUser.id,
        payload: { is_active: !targetToggleUser.is_active },
      },
      {
        onSettled: () => setTargetToggleUser(null),
      }
    );
  };

  const getInitials = (name?: string, email?: string) => {
    if (name && name.trim()) {
      return name
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(-2)
        .map((w) => w[0])
        .join("")
        .toUpperCase();
    }
    return email ? email.substring(0, 2).toUpperCase() : "TK";
  };

  const formatDate = (isoString?: string) => {
    if (!isoString) return "—";
    try {
      return new Date(isoString).toLocaleDateString("vi-VN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  const statusOptions: readonly SelectOption[] = [
    { value: "ALL", label: LABELS.admin.CUSTOMERS_FILTER_ALL },
    { value: "ACTIVE", label: LABELS.admin.CUSTOMERS_FILTER_ACTIVE },
    { value: "BLOCKED", label: LABELS.admin.CUSTOMERS_FILTER_BLOCKED },
  ];

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "ADMIN":
        return {
          label: LABELS.admin.CUSTOMERS_ROLE_ADMIN,
          color: "bg-purple-50 text-purple-700 border-purple-200/70",
          icon: <Shield className="w-3 h-3 text-purple-600" />,
        };
      case "DELIVERY":
        return {
          label: LABELS.admin.CUSTOMERS_ROLE_DELIVERY,
          color: "bg-amber-50 text-amber-700 border-amber-200/70",
          icon: <Truck className="w-3 h-3 text-amber-600" />,
        };
      case "WARRANTY":
        return {
          label: LABELS.admin.CUSTOMERS_ROLE_WARRANTY,
          color: "bg-teal-50 text-teal-700 border-teal-200/70",
          icon: <Wrench className="w-3 h-3 text-teal-600" />,
        };
      case "STAFF":
        return {
          label: LABELS.admin.CUSTOMERS_ROLE_STAFF,
          color: "bg-blue-50 text-blue-700 border-blue-200/70",
          icon: <Shield className="w-3 h-3 text-blue-600" />,
        };
      case "CUSTOMER":
      default:
        return {
          label: LABELS.admin.CUSTOMERS_ROLE_CUSTOMER,
          color: "bg-surface-100 text-surface-700 border-surface-200/80",
          icon: <UserIcon className="w-3 h-3 text-surface-500" />,
        };
    }
  };

  const staffRoleFilterOptions: readonly SelectOption[] = [
    { value: "ALL", label: LABELS.admin.CUSTOMERS_ROLE_ALL },
    { value: "STAFF", label: LABELS.admin.CUSTOMERS_ROLE_STAFF },
    { value: "DELIVERY", label: LABELS.admin.CUSTOMERS_ROLE_DELIVERY },
    { value: "WARRANTY", label: LABELS.admin.CUSTOMERS_ROLE_WARRANTY },
    { value: "ADMIN", label: LABELS.admin.CUSTOMERS_ROLE_ADMIN },
  ];

  const roleEditOptions: readonly SelectOption[] = [
    { value: "CUSTOMER", label: LABELS.admin.CUSTOMERS_ROLE_CUSTOMER },
    { value: "STAFF", label: LABELS.admin.CUSTOMERS_ROLE_STAFF },
    { value: "DELIVERY", label: LABELS.admin.CUSTOMERS_ROLE_DELIVERY },
    { value: "WARRANTY", label: LABELS.admin.CUSTOMERS_ROLE_WARRANTY },
    { value: "ADMIN", label: LABELS.admin.CUSTOMERS_ROLE_ADMIN },
  ];

  // Định nghĩa các cột cho TableCommon dựa theo activeTab
  const columns: TableColumn<AdminUser>[] = useMemo(
    () => [
      {
        key: "user",
        header:
          activeTab === "CUSTOMERS"
            ? LABELS.admin.CUSTOMERS_COL_USER
            : LABELS.admin.CUSTOMERS_COL_STAFF,
        render: (user) => {
          const initials = getInitials(user.full_name, user.email);
          return (
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-brand/10 text-brand font-bold text-xs flex items-center justify-center shrink-0 ring-2 ring-brand/10">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-surface-900 truncate">
                  {user.full_name?.trim() ||
                    user.email ||
                    LABELS.profile.NOT_PROVIDED}
                </p>
                <p className="text-xs text-surface-400 truncate mt-0.5">{user.email}</p>
              </div>
            </div>
          );
        },
      },
      {
        key: "phone",
        header: LABELS.admin.CUSTOMERS_COL_CONTACT,
        render: (user) =>
          user.phone ? (
            <div className="flex items-center gap-1.5 text-xs text-surface-700 font-medium">
              <Phone className="w-3.5 h-3.5 text-surface-400 shrink-0" />
              <span>{user.phone}</span>
            </div>
          ) : (
            <span className="text-xs text-surface-400 italic">
              {LABELS.profile.NOT_PROVIDED}
            </span>
          ),
      },
      {
        key: "role",
        header: LABELS.admin.CUSTOMERS_COL_ROLE,
        render: (user) => {
          const badge = getRoleBadge(user.role);
          return (
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-2xs ${badge.color}`}
            >
              {badge.icon}
              <span>{badge.label}</span>
            </span>
          );
        },
      },
      {
        key: "is_active",
        header: LABELS.admin.CUSTOMERS_COL_STATUS,
        render: (user) => (
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-2xs ${
              user.is_active
                ? "bg-emerald-50 text-emerald-700 border-emerald-200/70"
                : "bg-rose-50 text-rose-700 border-rose-200/70"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                user.is_active ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
            <span>
              {user.is_active
                ? LABELS.admin.CUSTOMERS_STATUS_ACTIVE
                : LABELS.admin.CUSTOMERS_STATUS_BLOCKED}
            </span>
          </span>
        ),
      },
      {
        key: "date_joined",
        header: LABELS.admin.CUSTOMERS_COL_JOINED,
        render: (user) => (
          <span className="text-xs font-medium text-surface-500">
            {formatDate(user.date_joined || user.created_at)}
          </span>
        ),
      },
      {
        key: "actions",
        header: LABELS.admin.CUSTOMERS_COL_ACTIONS,
        align: "right",
        render: (user) => (
          <div className="flex items-center justify-end gap-1">
            {/* View detail button */}
            <ButtonCommon
              variant="ghost"
              size="sm"
              onClick={() => setSelectedUser(user)}
              className="w-8 h-8 p-0 rounded-lg text-surface-500 hover:text-brand hover:bg-brand/10 transition-colors"
              title={LABELS.admin.CUSTOMERS_ACTION_VIEW}
              aria-label={LABELS.admin.CUSTOMERS_ACTION_VIEW}
            >
              <Eye className="w-4 h-4" />
            </ButtonCommon>

            {/* Staff workload/area config button on STAFF tab */}
            {activeTab === "STAFF" && (() => {
              const matchedStaff = staffProfiles.find((s) => s.user.id === user.id);
              if (!matchedStaff) return null;
              return (
                <ButtonCommon
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfigStaff(matchedStaff)}
                  className="w-8 h-8 p-0 rounded-lg text-surface-500 hover:text-brand hover:bg-brand/10 transition-colors"
                  title={LABELS.admin.STAFF_CONFIG_BTN}
                  aria-label={LABELS.admin.STAFF_CONFIG_BTN}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                </ButtonCommon>
              );
            })()}

            {/* Edit button */}
            <ButtonCommon
              variant="ghost"
              size="sm"
              onClick={() => handleOpenEdit(user)}
              className="w-8 h-8 p-0 rounded-lg text-surface-500 hover:text-brand hover:bg-brand/10 transition-colors"
              title={LABELS.admin.CUSTOMERS_ACTION_EDIT}
              aria-label={LABELS.admin.CUSTOMERS_ACTION_EDIT}
            >
              <Pencil className="w-4 h-4" />
            </ButtonCommon>

            {/* Toggle lock/unlock account */}
            <ButtonCommon
              variant="ghost"
              size="sm"
              onClick={() => setTargetToggleUser(user)}
              className={`w-8 h-8 p-0 rounded-lg transition-colors ${
                user.is_active
                  ? "text-surface-400 hover:text-rose-600 hover:bg-rose-50"
                  : "text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50"
              }`}
              title={
                user.is_active
                  ? LABELS.admin.CUSTOMERS_ACTION_LOCK
                  : LABELS.admin.CUSTOMERS_ACTION_UNLOCK
              }
              aria-label={
                user.is_active
                  ? LABELS.admin.CUSTOMERS_ACTION_LOCK
                  : LABELS.admin.CUSTOMERS_ACTION_UNLOCK
              }
            >
              {user.is_active ? (
                <UserX className="w-4 h-4" />
              ) : (
                <UserCheck className="w-4 h-4" />
              )}
            </ButtonCommon>
          </div>
        ),
      },
    ],
    [activeTab]
  );

  return (
    <div className="space-y-6 relative">
      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl font-bold text-surface-900 tracking-tight font-sans">
            {LABELS.admin.ACCOUNTS_TITLE}
          </h1>
          <p className="text-xs sm:text-sm text-surface-500 mt-1">
            {LABELS.admin.ACCOUNTS_DESCRIPTION}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-brand/10 text-brand border border-brand/20 shadow-2xs">
            {activeTab === "CUSTOMERS"
              ? LABELS.admin.ACCOUNTS_TOTAL_CUSTOMERS(totalCount)
              : LABELS.admin.ACCOUNTS_TOTAL_STAFF(totalCount)}
          </span>

          <ButtonCommon
            variant="brand"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            className="gap-1.5 h-9 px-3.5 text-xs font-semibold rounded-lg shadow-2xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{LABELS.admin.ACCOUNTS_ACTION_CREATE}</span>
          </ButtonCommon>

          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
            className="gap-1.5 h-9 px-3.5 text-xs font-medium rounded-lg border-surface-200 bg-white hover:bg-surface-50 shadow-2xs"
            aria-label={LABELS.common.RELOAD}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">{LABELS.common.RELOAD}</span>
          </ButtonCommon>
        </div>
      </div>

      {/* Tabs Selector: Quản lý khách hàng | Quản lý nhân viên */}
      <div className="flex items-center gap-1.5 p-1 bg-surface-100/90 rounded-2xl border border-surface-200/80 w-fit">
        <ButtonCommon
          variant={activeTab === "CUSTOMERS" ? "brand" : "ghost"}
          size="sm"
          onClick={() => {
            setActiveTab("CUSTOMERS");
            setSearchTerm("");
            setStatusFilter("ALL");
          }}
          className={`gap-2 text-xs font-semibold rounded-xl px-4 py-2 transition-all ${
            activeTab === "CUSTOMERS"
              ? "shadow-xs"
              : "text-surface-600 hover:text-surface-900 hover:bg-surface-200/60"
          }`}
        >
          <UserIcon className="w-4 h-4" />
          <span>{LABELS.admin.ACCOUNTS_TAB_CUSTOMERS}</span>
        </ButtonCommon>

        <ButtonCommon
          variant={activeTab === "STAFF" ? "brand" : "ghost"}
          size="sm"
          onClick={() => {
            setActiveTab("STAFF");
            setStaffRoleFilter("ALL");
            setSearchTerm("");
            setStatusFilter("ALL");
          }}
          className={`gap-2 text-xs font-semibold rounded-xl px-4 py-2 transition-all ${
            activeTab === "STAFF"
              ? "shadow-xs"
              : "text-surface-600 hover:text-surface-900 hover:bg-surface-200/60"
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>{LABELS.admin.ACCOUNTS_TAB_STAFF}</span>
        </ButtonCommon>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white rounded-2xl border border-surface-200/80 shadow-xs p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Search Input using TextFieldCommon */}
          <div className="flex-1">
            <TextFieldCommon
              type="search"
              label={LABELS.admin.CUSTOMERS_SEARCH_PLACEHOLDER}
              hideLabel
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={LABELS.admin.CUSTOMERS_SEARCH_PLACEHOLDER}
              className="text-xs h-10 bg-surface-50/50 border-surface-200 rounded-lg focus:bg-white"
            />
          </div>

          {/* Filter by Status & Role */}
          <div className="flex items-center gap-3">
            <SelectCommon
              label={LABELS.admin.CUSTOMERS_FILTER_STATUS}
              hideLabel
              options={statusOptions}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs h-10 min-w-[150px] bg-surface-50/50 border-surface-200 rounded-lg"
            />

            {/* Chỉ hiện lọc vai trò khi ở Tab Nhân viên (STAFF/ADMIN) */}
            {activeTab === "STAFF" && (
              <SelectCommon
                label={LABELS.admin.CUSTOMERS_FILTER_ROLE}
                hideLabel
                options={staffRoleFilterOptions}
                value={staffRoleFilter}
                onChange={(e) => setStaffRoleFilter(e.target.value)}
                className="text-xs h-10 min-w-[140px] bg-surface-50/50 border-surface-200 rounded-lg"
              />
            )}
          </div>
        </div>
      </div>

      {/* Users Data Table using TableCommon */}
      <div className="bg-white rounded-2xl border border-surface-200/80 shadow-xs overflow-hidden">
        <TableCommon
          columns={columns}
          data={users}
          rowKey="id"
          isLoading={isLoading}
          emptyTitle={
            activeTab === "CUSTOMERS"
              ? LABELS.admin.ACCOUNTS_EMPTY_CUSTOMERS_TITLE
              : LABELS.admin.ACCOUNTS_EMPTY_STAFF_TITLE
          }
          emptyDescription={
            activeTab === "CUSTOMERS"
              ? LABELS.admin.ACCOUNTS_EMPTY_CUSTOMERS_DESC
              : LABELS.admin.ACCOUNTS_EMPTY_STAFF_DESC
          }
        />
      </div>

      {/* Modal: User Details */}
      <ModalCommon
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={LABELS.admin.CUSTOMERS_MODAL_TITLE}
      >
        {selectedUser && (
          <div className="space-y-4 text-xs">
            {/* Header profile preview */}
            <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-surface-50 border border-surface-100">
              <div className="w-12 h-12 rounded-full bg-brand/10 text-brand text-base font-bold flex items-center justify-center shrink-0 ring-2 ring-brand/10">
                {getInitials(selectedUser.full_name, selectedUser.email)}
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold text-surface-900 truncate">
                  {selectedUser.full_name?.trim() ||
                    selectedUser.email ||
                    LABELS.profile.NOT_PROVIDED}
                </p>
                <p className="text-xs text-surface-500 truncate mt-0.5">
                  {selectedUser.email}
                </p>
              </div>
            </div>

            {/* Field rows */}
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-xl bg-surface-50/70 border border-surface-100">
                <span className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Mail className="w-3.5 h-3.5 text-surface-400" />
                  {LABELS.auth.EMAIL}
                </span>
                <p className="font-semibold text-xs text-surface-900 break-all">
                  {selectedUser.email}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50/70 border border-surface-100">
                <span className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Phone className="w-3.5 h-3.5 text-surface-400" />
                  {LABELS.auth.PHONE_OPTIONAL}
                </span>
                <p className="font-semibold text-xs text-surface-900">
                  {selectedUser.phone || LABELS.profile.NOT_PROVIDED}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50/70 border border-surface-100">
                <span className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Shield className="w-3.5 h-3.5 text-surface-400" />
                  {LABELS.profile.ROLE}
                </span>
                <p className="font-semibold text-xs text-surface-900">
                  {getRoleBadge(selectedUser.role).label}
                </p>
              </div>

              <div className="p-3 rounded-xl bg-surface-50/70 border border-surface-100">
                <span className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
                  <Calendar className="w-3.5 h-3.5 text-surface-400" />
                  {LABELS.admin.CUSTOMERS_COL_JOINED}
                </span>
                <p className="font-semibold text-xs text-surface-900">
                  {formatDate(
                    selectedUser.date_joined || selectedUser.created_at
                  )}
                </p>
              </div>
            </div>

            {/* Account Status Box */}
            <div className="p-3.5 rounded-xl border border-surface-200/80 bg-white flex items-center justify-between shadow-2xs">
              <div>
                <p className="font-semibold text-xs text-surface-900">
                  {LABELS.profile.STATUS}
                </p>
                <p className="text-[11px] text-surface-400 mt-0.5">
                  {selectedUser.is_active
                    ? LABELS.admin.CUSTOMERS_STATUS_ACTIVE
                    : LABELS.admin.CUSTOMERS_STATUS_BLOCKED}
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold border ${
                  selectedUser.is_active
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200/80"
                    : "bg-rose-50 text-rose-700 border-rose-200/80"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    selectedUser.is_active ? "bg-emerald-500" : "bg-rose-500"
                  }`}
                />
                {selectedUser.is_active
                  ? LABELS.admin.CUSTOMERS_STATUS_ACTIVE
                  : LABELS.admin.CUSTOMERS_STATUS_BLOCKED}
              </span>
            </div>

            {/* Modal actions */}
            <div className="pt-3 border-t border-surface-100 flex justify-end gap-2">
              <ButtonCommon
                variant="outline"
                size="sm"
                onClick={() => setSelectedUser(null)}
                className="rounded-lg text-xs"
              >
                {LABELS.common.CLOSE}
              </ButtonCommon>
            </div>
          </div>
        )}
      </ModalCommon>

      {/* Modal: Confirm Lock / Unlock */}
      <ModalCommon
        open={Boolean(targetToggleUser)}
        onClose={() => setTargetToggleUser(null)}
        title={
          targetToggleUser?.is_active
            ? LABELS.admin.CUSTOMERS_ACTION_LOCK
            : LABELS.admin.CUSTOMERS_ACTION_UNLOCK
        }
      >
        {targetToggleUser && (
          <div className="space-y-4 text-xs">
            <p className="text-surface-600 text-sm leading-relaxed">
              {targetToggleUser.is_active
                ? LABELS.admin.CUSTOMERS_CONFIRM_LOCK(
                    targetToggleUser.full_name || targetToggleUser.email
                  )
                : LABELS.admin.CUSTOMERS_CONFIRM_UNLOCK(
                    targetToggleUser.full_name || targetToggleUser.email
                  )}
            </p>

            <div className="pt-3 border-t border-surface-100 flex items-center justify-end gap-2">
              <ButtonCommon
                variant="outline"
                size="sm"
                onClick={() => setTargetToggleUser(null)}
                disabled={isUpdating}
                className="rounded-lg text-xs"
              >
                {LABELS.common.CLOSE}
              </ButtonCommon>

              <ButtonCommon
                variant={targetToggleUser.is_active ? "danger" : "brand"}
                size="sm"
                onClick={handleConfirmToggle}
                isLoading={isUpdating}
                className="rounded-lg text-xs"
              >
                {targetToggleUser.is_active
                  ? LABELS.admin.CUSTOMERS_ACTION_LOCK
                  : LABELS.admin.CUSTOMERS_ACTION_UNLOCK}
              </ButtonCommon>
            </div>
          </div>
        )}
      </ModalCommon>

      {/* Modal: Edit User Details */}
      <ModalCommon
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={LABELS.admin.CUSTOMERS_MODAL_EDIT_TITLE}
      >
        {editingUser && (
          <FormCommon
            onSubmit={handleSubmitEdit}
            isSubmitting={isUpdating}
            className="space-y-4"
          >
            {/* Read-only email */}
            <div className="p-3 rounded-xl bg-surface-50/70 border border-surface-100">
              <span className="text-[11px] font-semibold text-surface-400 uppercase tracking-wider block mb-1">
                {LABELS.auth.EMAIL}
              </span>
              <p className="font-semibold text-xs text-surface-700">{editingUser.email}</p>
            </div>

            {/* Full Name */}
            <TextFieldCommon
              label={LABELS.admin.CUSTOMERS_EDIT_FULL_NAME}
              value={editFormData.full_name}
              onChange={(e) => {
                setEditFormData((prev) => ({ ...prev, full_name: e.target.value }));
                if (editErrors.full_name) {
                  setEditErrors((prev) => ({ ...prev, full_name: undefined }));
                }
              }}
              error={editErrors.full_name}
              placeholder={LABELS.auth.NAME_PLACEHOLDER}
              required
            />

            {/* Phone */}
            <TextFieldCommon
              label={LABELS.admin.CUSTOMERS_EDIT_PHONE}
              value={editFormData.phone}
              onChange={(e) => {
                setEditFormData((prev) => ({ ...prev, phone: e.target.value }));
                if (editErrors.phone) {
                  setEditErrors((prev) => ({ ...prev, phone: undefined }));
                }
              }}
              error={editErrors.phone}
              placeholder={LABELS.auth.PHONE_PLACEHOLDER}
              required
            />

            {/* Role & Active Status */}
            <div className="space-y-3">
              <SelectCommon
                label={LABELS.admin.CUSTOMERS_EDIT_ROLE}
                options={roleEditOptions}
                value={editFormData.role}
                onChange={(e) =>
                  setEditFormData((prev) => ({ ...prev, role: e.target.value }))
                }
              />

              <div className="pt-1">
                <CheckboxCommon
                  id="edit-user-is-active"
                  label={LABELS.admin.CUSTOMERS_FILTER_ACTIVE}
                  checked={editFormData.is_active}
                  onChange={(e) =>
                    setEditFormData((prev) => ({
                      ...prev,
                      is_active: e.target.checked,
                    }))
                  }
                  labelClassName="text-xs font-medium text-surface-700"
                />
              </div>
            </div>

            {/* Modal actions */}
            <div className="pt-3 border-t border-surface-100 flex items-center justify-end gap-2">
              <ButtonCommon
                variant="outline"
                size="sm"
                type="button"
                onClick={() => setEditingUser(null)}
                disabled={isUpdating}
                className="rounded-lg text-xs"
              >
                {LABELS.admin.CUSTOMERS_EDIT_CANCEL}
              </ButtonCommon>

              <ButtonCommon
                variant="brand"
                size="sm"
                type="submit"
                isLoading={isUpdating}
                className="rounded-lg text-xs"
              >
                {LABELS.admin.CUSTOMERS_EDIT_SAVE}
              </ButtonCommon>
            </div>
          </FormCommon>
        )}
      </ModalCommon>

      <AdminStaffConfigModal
        staff={configStaff}
        open={Boolean(configStaff)}
        isLoading={isUpdatingStaffConfig}
        onClose={() => setConfigStaff(null)}
        onSubmit={(id, payload) => {
          updateStaffConfig(
            { id, payload },
            { onSuccess: () => setConfigStaff(null) }
          );
        }}
      />

      <AdminCreateUserModal
        open={isCreateModalOpen}
        defaultRole={activeTab === "STAFF" ? "STAFF" : "CUSTOMER"}
        isLoading={isCreatingUser}
        roleOptions={roleEditOptions}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={(payload) => {
          createUser(payload, {
            onSuccess: () => setIsCreateModalOpen(false),
          });
        }}
      />
    </div>
  );
};
