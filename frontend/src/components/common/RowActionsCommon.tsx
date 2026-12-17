import React, { Fragment } from "react";
import { MoreHorizontal, type LucideIcon } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { DropdownCommon } from "./DropdownCommon";

export interface RowAction {
  key: string;
  label: string;
  onClick: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Ẩn hẳn mục này (ví dụ thao tác không áp dụng cho trạng thái hiện tại) */
  hidden?: boolean;
  /** danger: thao tác xóa/hủy, tách riêng ở cuối menu */
  tone?: "default" | "danger";
}

export interface RowActionsCommonProps {
  actions: RowAction[];
  /** Nhãn cho nút ba chấm (đọc màn hình + tooltip) */
  label?: string;
}

const ITEM_CLASS =
  "w-full flex items-center gap-2.5 px-3.5 py-2 text-xs text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent";

/**
 * Cột "Thao tác" của bảng: gom mọi thao tác của một dòng vào một nút ba chấm.
 * Bấm vào thì sổ menu; menu render qua portal nên không bị bảng cắt mất.
 */
export const RowActionsCommon: React.FC<RowActionsCommonProps> = ({
  actions,
  label = LABELS.common.ROW_ACTIONS,
}) => {
  const visible = actions.filter((action) => !action.hidden);
  if (visible.length === 0) return null;

  return (
    <div
      className="flex items-center justify-end"
      onClick={(event) => event.stopPropagation()}
    >
      <DropdownCommon
        usePortal
        align="right"
        triggerVariant="ghost"
        triggerSize="sm"
        triggerAriaLabel={label}
        triggerTitle={label}
        triggerClassName="w-8 h-8 p-0 rounded-lg text-surface-500 hover:text-surface-900 hover:bg-surface-100"
        trigger={<MoreHorizontal className="w-4 h-4" />}
      >
        {visible.map((action, index) => {
          const Icon = action.icon;
          const danger = action.tone === "danger";
          const firstDanger =
            danger && index > 0 && visible[index - 1].tone !== "danger";
          return (
            <Fragment key={action.key}>
              {firstDanger ? (
                <div role="separator" className="my-1 border-t border-surface-100" />
              ) : null}
              <button
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={() => {
                  if (!action.disabled) action.onClick();
                }}
                className={cn(
                  ITEM_CLASS,
                  danger
                    ? "text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                    : "text-surface-700 hover:bg-surface-50 hover:text-surface-900",
                )}
              >
                {Icon ? (
                  <Icon
                    className={cn("w-3.5 h-3.5", danger ? "text-rose-500" : "text-surface-500")}
                  />
                ) : null}
                <span>{action.label}</span>
              </button>
            </Fragment>
          );
        })}
      </DropdownCommon>
    </div>
  );
};
