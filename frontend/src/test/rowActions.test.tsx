import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { RowActionsCommon } from "@/components/common/RowActionsCommon";

afterEach(cleanup);

describe("RowActionsCommon", () => {
  it("keeps actions behind one button until it is opened", () => {
    const onView = vi.fn();
    const onDelete = vi.fn();
    const onRowClick = vi.fn();
    render(
      <div onClick={onRowClick}>
        <RowActionsCommon
          label="Thao tác"
          actions={[
            { key: "view", label: "Xem chi tiết", onClick: onView },
            { key: "edit", label: "Sửa", onClick: vi.fn(), hidden: true },
            { key: "lock", label: "Khóa", onClick: vi.fn(), disabled: true },
            { key: "delete", label: "Xóa", tone: "danger", onClick: onDelete },
          ]}
        />
      </div>,
    );

    expect(screen.queryByRole("menuitem")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Thao tác" }));

    expect(screen.queryByRole("menuitem", { name: "Sửa" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Khóa" }).hasAttribute("disabled")).toBe(true);
    expect(screen.getByRole("separator")).toBeDefined();

    fireEvent.click(screen.getByRole("menuitem", { name: "Xóa" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onView).not.toHaveBeenCalled();
    expect(onRowClick).not.toHaveBeenCalled();
    expect(screen.queryByRole("menuitem")).toBeNull();
  });

  it("renders nothing when every action is hidden", () => {
    const { container } = render(
      <RowActionsCommon actions={[{ key: "x", label: "X", onClick: vi.fn(), hidden: true }]} />,
    );
    expect(container.innerHTML).toBe("");
  });
});
