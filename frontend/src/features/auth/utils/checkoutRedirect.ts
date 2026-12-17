import type { UserRole } from "@/types/user";
import { useLocation } from "react-router-dom";

export function authReturnLink(path: "/login" | "/register", destination: string) {
  return destination === "/" ? path : path + "?" + new URLSearchParams({ next: destination });
}

export function useAuthDestination() {
  const { search } = useLocation();
  const next = new URLSearchParams(search).get("next");
  if (
    next === "/checkout" ||
    next === "/orders" ||
    next?.startsWith("/orders?") ||
    next?.startsWith("/rentals/new?")
  ) {
    return next;
  }
  return "/";
}

const STAFF_HOME: Partial<Record<UserRole, string>> = {
  STAFF: "/staff/tasks",
  DELIVERY: "/staff/tasks",
  WARRANTY: "/staff/tasks",
  ADMIN: "/admin",
};

/** Nhân viên và quản trị vào thẳng trang làm việc, trừ khi đang được đưa về một trang cụ thể. */
export function destinationForRole(destination: string, role?: UserRole) {
  return destination === "/" && role ? STAFF_HOME[role] ?? destination : destination;
}
