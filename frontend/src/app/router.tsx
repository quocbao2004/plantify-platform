import { createBrowserRouter, Navigate } from "react-router-dom";
import { MainLayout } from "@/components/layout";
import { AuthGuard, GuestGuard, AdminGuard, StaffGuard } from "./guards";

// Feature Pages
import { HomePage } from "@/features/catalog/pages/HomePage";
import { ProductListPage, ProductDetailPage, PlantCarePage } from "@/features/catalog";
import { PublicPlantAssetPage } from "@/features/catalog/pages/PublicPlantAssetPage";
import { ForgotPasswordPage, LoginPage, ProfilePage, RegisterPage, ResetPasswordPage } from "@/features/auth";
import { CartPage } from "@/features/cart";
import { CheckoutPage } from "@/features/checkout";
import { OrderListPage } from "@/features/orders";
import { PaymentHistoryPage } from "@/features/payments";
import { RentalListPage, RentalRequestPage } from "@/features/rentals";
import { ConsultRequestPage, MyConsultationsPage } from "@/features/consultations";
import { StaffTasksPage } from "@/features/staff";
import {
  AccountLayout,
  AccountOverviewPage,
  LegacyOrdersRedirect,
  LegacyPaymentsRedirect,
  MyRentalDetailPage,
  MyRentalsPage,
} from "@/features/account";
import {
  AdminLayout,
  AdminDashboardPage,
  AdminConsultationsPage,
  AdminCustomersPage,
  AdminOrdersPage,
  AdminPlantsPage,
  AdminAssetsPage,
  AdminCategoriesPage,
  AdminReturnsPage,
  AdminShippingPage,
  AdminMaintenancePage,
  AdminWorkSchedulePage,
  AdminDamageReportsPage,
  AdminExtensionsPage,
  AdminInvoicesPage,
  AdminBuyoutsPage,
  AdminReviewsPage,
  AdminRentalReportPage,
  AdminClosingsPage,
  AdminContractsPage,
  AdminRentalsPage,
  AdminInboxPage,
} from "@/features/admin";

const loadContractEditor = async () => ({
  Component: (await import("@/features/admin/pages/AdminContractEditorPage"))
    .AdminContractEditorPage,
});
const loadTemplateEditor = async () => ({
  Component: (await import("@/features/admin/pages/AdminContractTemplateEditorPage"))
    .AdminContractTemplateEditorPage,
});

export const router = createBrowserRouter([
  {
    path: "/",
    element: <MainLayout />,
    children: [
      // Public Routes
      { index: true, element: <HomePage /> },
      { path: "catalog", element: <ProductListPage /> },
      { path: "catalog/:idOrSlug", element: <ProductDetailPage /> },
      { path: "rentals", element: <RentalListPage /> },
      { path: "plant-care", element: <PlantCarePage /> },
      { path: "consult", element: <ConsultRequestPage /> },
      { path: "qr/:assetCode", element: <PublicPlantAssetPage /> },
      // Mở từ email: vào được cả khi đang đăng nhập tài khoản khác.
      { path: "reset-password", element: <ResetPasswordPage /> },
      { path: "cart", element: <CartPage /> },

      // Guest Only Routes (Login, Register)
      {
        element: <GuestGuard />,
        children: [
          { path: "login", element: <LoginPage /> },
          { path: "register", element: <RegisterPage /> },
          { path: "forgot-password", element: <ForgotPasswordPage /> },
        ],
      },

      // Authenticated User Routes
      {
        element: <AuthGuard />,
        children: [
          { path: "checkout", element: <CheckoutPage /> },
          { path: "orders", element: <LegacyOrdersRedirect /> },
          { path: "payments/history", element: <LegacyPaymentsRedirect /> },
          { path: "rentals/new", element: <RentalRequestPage /> },
          { path: "consults", element: <MyConsultationsPage /> },
          {
            element: <AccountLayout />,
            children: [
              { path: "account", element: <AccountOverviewPage /> },
              { path: "account/rentals", element: <MyRentalsPage /> },
              { path: "account/rentals/:id", element: <MyRentalDetailPage /> },
              { path: "account/orders", element: <OrderListPage /> },
              { path: "account/transactions", element: <PaymentHistoryPage /> },
              { path: "profile", element: <ProfilePage /> },
            ],
          },
        ],
      },

      // Staff / Delivery / Warranty Operations Routes
      {
        element: <StaffGuard />,
        children: [
          { path: "staff/tasks", element: <StaffTasksPage /> },
        ],
      },

      // Admin Only Routes
      {
        path: "admin",
        element: <AdminGuard />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <AdminDashboardPage /> },
              { path: "consults", element: <AdminConsultationsPage /> },
              { path: "accounts", element: <AdminCustomersPage /> },
              { path: "customers", element: <Navigate to="/admin/accounts" replace /> },
              { path: "orders", element: <AdminOrdersPage /> },
              { path: "plants", element: <AdminPlantsPage /> },
              { path: "assets", element: <AdminAssetsPage /> },
              { path: "categories", element: <AdminCategoriesPage /> },
              { path: "reviews", element: <AdminReviewsPage /> },
              { path: "returns", element: <AdminReturnsPage /> },
              { path: "shipping", element: <AdminShippingPage /> },
              { path: "maintenance", element: <AdminMaintenancePage /> },
              { path: "work-schedule", element: <AdminWorkSchedulePage /> },
              { path: "damage", element: <AdminDamageReportsPage /> },
              { path: "extensions", element: <AdminExtensionsPage /> },
              { path: "invoices", element: <AdminInvoicesPage /> },
              { path: "buyouts", element: <AdminBuyoutsPage /> },
              { path: "rental-report", element: <AdminRentalReportPage /> },
              { path: "closings", element: <AdminClosingsPage /> },
              { path: "inbox", element: <AdminInboxPage /> },
              { path: "rentals", element: <AdminRentalsPage /> },
              { path: "contracts", element: <AdminContractsPage /> },
              // Trình soạn thảo khá nặng nên chỉ tải khi mở các trang này.
              { path: "contracts/new", lazy: loadContractEditor },
              { path: "contracts/:contractId", lazy: loadContractEditor },
              {
                path: "contracts/templates",
                lazy: async () => ({
                  Component: (await import("@/features/admin/pages/AdminContractTemplatesPage"))
                    .AdminContractTemplatesPage,
                }),
              },
              { path: "contracts/templates/new", lazy: loadTemplateEditor },
              { path: "contracts/templates/:templateId", lazy: loadTemplateEditor },
            ],
          },
        ],
      },

      // Fallback 404
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
