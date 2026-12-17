import React from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Header } from "./Header";
import { Footer } from "./Footer";
import { ErrorBoundary } from "@/components/common";
import { env } from "@/config/env";
import { ChatWidget } from "@/features/chat/ChatWidget";
import { useAuthStore } from "@/stores/authStore";

const AUTH_PAGES = ["/login", "/register", "/forgot-password", "/reset-password"];

export const MainLayout: React.FC = () => {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const isAuth = AUTH_PAGES.includes(pathname);
  const isAdmin = pathname.startsWith("/admin");
  const userId = useAuthStore((state) => state.user?.id);
  const showChat = env.VITE_CHAT_ENABLED && (isHome || pathname === "/catalog" || pathname.startsWith("/catalog/"));

  // Auth pages: no header/footer
  if (isAuth) {
    return (
      <div className="store-shell min-h-screen">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </div>
    );
  }

  // Admin pages: full-screen layout (admin tự có header/sidebar riêng)
  if (isAdmin) {
    return (
      <div className="store-shell min-h-screen">
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="store-shell min-h-screen flex flex-col">
      <Header />
      <main
        id="main-content"
        className={
          isHome
            ? "flex-1 w-full"
            : "flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8"
        }
      >
        <ErrorBoundary>
          <Outlet />
        </ErrorBoundary>
      </main>
      <Footer />
      {showChat && <ChatWidget key={userId ?? "guest"} />}
    </div>
  );
};
