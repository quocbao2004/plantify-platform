import React from "react";
import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { UserRole } from "@/types";

const ALLOWED_STAFF_ROLES: readonly UserRole[] = ["STAFF", "DELIVERY", "WARRANTY", "ADMIN"];

export const StaffGuard: React.FC = () => {
  const { user, isAuthenticated } = useAuthStore();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (!user || !ALLOWED_STAFF_ROLES.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
};
