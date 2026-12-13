import React, { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ButtonCommon, type ButtonVariant, type ButtonSize } from "./ButtonCommon";

export interface DropdownCommonProps {
  /** The clickable element or node that triggers the dropdown */
  trigger: ReactNode;
  /** Dropdown content or menu items */
  children: ReactNode;
  /** Alignment of dropdown relative to trigger (default: "right") */
  align?: "left" | "right";
  /** Optional container class name */
  className?: string;
  /** Optional menu wrapper class name */
  menuClassName?: string;
  /** Controlled open state */
  isOpen?: boolean;
  /** Callback when open state changes */
  onOpenChange?: (open: boolean) => void;
  /** Whether to close the dropdown when an action item (a or button) is clicked (default: true) */
  closeOnItemClick?: boolean;
  /** Variant của trigger button (default: "unstyled") */
  triggerVariant?: ButtonVariant;
  /** Size của trigger button (default: "unstyled") */
  triggerSize?: ButtonSize;
  /** Class name bổ sung cho trigger button */
  triggerClassName?: string;
  /** Accessible label cho trigger button */
  triggerAriaLabel?: string;
  /** Title cho trigger button */
  triggerTitle?: string;
  /** Render menu via portal so overflow-hidden tables do not clip it */
  usePortal?: boolean;
}

export const DropdownCommon: React.FC<DropdownCommonProps> = ({
  trigger,
  children,
  align = "right",
  className = "",
  menuClassName = "",
  isOpen: controlledOpen,
  onOpenChange,
  closeOnItemClick = true,
  triggerVariant = "unstyled",
  triggerSize = "unstyled",
  triggerClassName = "",
  triggerAriaLabel,
  triggerTitle,
  usePortal = false,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const [portalStyle, setPortalStyle] = useState<React.CSSProperties>({});
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const containerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const setOpen = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const updatePortalPosition = useCallback(() => {
    if (!usePortal || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const openUpward = window.innerHeight - rect.bottom < 180 && rect.top > 180;
    const nextStyle: React.CSSProperties = {
      position: "fixed",
      zIndex: 60,
      ...(openUpward
        ? { bottom: window.innerHeight - rect.top + 6 }
        : { top: rect.bottom + 6 }),
      ...(align === "right"
        ? { right: Math.max(8, window.innerWidth - rect.right) }
        : { left: Math.max(8, rect.left) }),
    };
    setPortalStyle(nextStyle);
  }, [align, usePortal]);

  useEffect(() => {
    if (!open) return;
    updatePortalPosition();

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (
        containerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    if (usePortal) {
      window.addEventListener("scroll", updatePortalPosition, true);
      window.addEventListener("resize", updatePortalPosition);
    }

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      if (usePortal) {
        window.removeEventListener("scroll", updatePortalPosition, true);
        window.removeEventListener("resize", updatePortalPosition);
      }
    };
  }, [open, setOpen, updatePortalPosition, usePortal]);

  const menuElement = open ? (
    <div
      ref={menuRef}
      role="menu"
      aria-orientation="vertical"
      style={usePortal ? portalStyle : undefined}
      onClick={(e) => {
        if (
          closeOnItemClick &&
          (e.target as HTMLElement).closest("a, button")
        ) {
          setOpen(false);
        }
      }}
      className={`${
        usePortal
          ? ""
          : `absolute ${align === "right" ? "right-0" : "left-0"} top-full mt-2 z-50`
      } min-w-[190px] rounded-xl bg-white shadow-xl ring-1 ring-black/5 border border-surface-200/80 py-1.5 animate-in fade-in duration-150 ${menuClassName}`}
    >
      {children}
    </div>
  ) : null;

  return (
    <div ref={containerRef} className={`relative inline-block ${className}`}>
      <ButtonCommon
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={triggerAriaLabel}
        title={triggerTitle}
        className={triggerClassName}
      >
        {trigger}
      </ButtonCommon>

      {usePortal && typeof document !== "undefined" && menuElement
        ? createPortal(menuElement, document.body)
        : menuElement}
    </div>
  );
};
