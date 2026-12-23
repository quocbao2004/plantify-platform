export const STORAGE_KEYS = {
  ACCESS_TOKEN: "plantify_access_token",
  REFRESH_TOKEN: "plantify_refresh_token",
  USER: "plantify_user",
  THEME: "plantify_theme",
  NEWSLETTER_INTEREST: "plantify-newsletter-interest-v1",
  CART: "plantify-purchase-cart-v1",
} as const;

export const APP_ROUTES = {
  STAFF_TASKS: "/staff/tasks",
  CATALOG: "/catalog",
  CHECKOUT: "/checkout",
  CART: "/cart",
  PROFILE: "/profile",
  PAYMENT_HISTORY: "/payments/history",
} as const;

export { LABELS, PRODUCT_LABELS } from "./labels";
export { MESSAGES, VALIDATION_MESSAGES } from "./messages";

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  PAGE_SIZE_OPTIONS: [10, 20, 50, 100],
} as const;

export const CURRENCY = {
  CODE: "VND",
  SYMBOL: "₫",
  LOCALE: "vi-VN",
} as const;

export const API_ENDPOINTS = {
  AUTH: {
    LOGIN: "/accounts/login/",
    REGISTER: "/accounts/register/",
    REFRESH: "/accounts/refresh/",
    ME: "/accounts/me/",
    PHONE_OTP_REQUEST: "/accounts/me/phone-otp/request/",
    PHONE_OTP_VERIFY: "/accounts/me/phone-otp/verify/",
    CHANGE_PASSWORD: "/accounts/me/password/",
    FORGOT_PASSWORD: "/accounts/auth/password/forgot/",
    RESET_PASSWORD: "/accounts/auth/password/reset/",
    SOCIAL_LOGIN: "/accounts/auth/social/",
    SOCIAL_GOOGLE: "/accounts/auth/social/google/",
    SOCIAL_FACEBOOK: "/accounts/auth/social/facebook/",
  },
  CATALOG: {
    PRODUCTS: "/catalog/plants/",
    CATEGORIES: "/catalog/categories/",
    UPLOAD_IMAGE: "/catalog/upload-image/",
    PLANT_ASSETS: "/catalog/plant-assets/",
    PLANT_ASSETS_BATCH: "/catalog/plant-assets/batch-generate/",
    PLANT_ASSETS_SUMMARY: "/catalog/plant-assets/summary/",
    PLANT_ASSET_HISTORY: (id: string) => `/rentals/plant-assets/${id}/history/`,
  },
  INVENTORY: {
    STOCK: "/inventory/stock/",
    PLANT_ASSETS: "/inventory/plant-assets/",
  },
  ORDERS: {
    CART_QUOTE: "/orders/cart/quote/",
    CHECKOUT: "/orders/checkout/",
    ORDERS: "/orders/purchase-orders/",
    CANCEL: (id: string) => `/orders/purchase-orders/${id}/cancel/`,
    RETURNS: "/orders/return-requests/",
    RETURN_DETAIL: (id: string) => `/orders/return-requests/${id}/`,
    RETURN_UPLOAD_PROOF: "/orders/return-requests/upload-proof/",
    SHIPMENTS: "/orders/shipments/",
  },
  RENTALS: {
    ORDERS: "/rentals/orders/",
    OVERVIEW: "/rentals/me/overview/",
    ADMIN_INBOX: "/rentals/admin/inbox/",
    QUOTE: "/rentals/orders/quote/",
    ORDER_PREVIEW: "/rentals/orders/preview/",
    CONTRACTS: "/rentals/contracts/",
    CONTRACT_PREVIEW: "/rentals/contracts/preview/",
    CONTRACT_FIELDS: "/rentals/contract-fields/",
    CONTRACT_TEMPLATES: "/rentals/contract-templates/",
    LESSOR_PROFILE: "/rentals/lessor-profile/",
    MAINTENANCE_TASKS: "/rentals/maintenance-tasks/",
    DAMAGE_REPORTS: "/rentals/damage-reports/",
    SHIP_PLANTS: "/rentals/ship-plants/",
    STAFF_MY_TASKS: "/rentals/staff/my-tasks/",
    STAFF_MY_REPORT: "/rentals/staff/my-report/",
    EXTENSIONS: "/rentals/extensions/",
    CLOSINGS: "/rentals/closings/",
    INVOICES: "/rentals/invoices/",
    BUYOUTS: "/rentals/buyouts/",
    REPORTS: "/rentals/reports/",
    RETURNS: "/rentals/returns/",
    SETTLEMENTS: "/rentals/settlements/",
    INSPECTIONS: "/rentals/inspections/",
  },
  REVIEWS: {
    PLANT: "/reviews/plants/",
    ADMIN: "/reviews/admin/",
  },
  DEMO_CLOCK: "/demo/clock/",
  NOTIFICATIONS: {
    LIST: "/notifications/",
    READ_ALL: "/notifications/read-all/",
  },
  PAYMENTS: {
    VNPAY: "/payments/vnpay/",
    INITIATE: "/payments/initiate/",
    DEPOSITS: "/payments/deposits/",
    HISTORY: "/payments/history/",
  },
  ADMIN: {
    DASHBOARD: "/accounts/admin/dashboard/",
    SIDEBAR_COUNTS: "/accounts/admin/sidebar-counts/",
    USERS: "/accounts/admin/users/",
    STAFF: "/accounts/admin/staff/",
    ORDERS: "/orders/purchase-orders/",
    RETURNS: "/orders/admin/returns/",
    SHIPMENTS: "/orders/admin/shipments/",
    SHIPMENTS_AUTO_ASSIGN: "/orders/admin/shipments/auto-assign/",
    SHIPPERS: "/orders/admin/shippers/",
    MAINTENANCE_TASKS: "/rentals/maintenance-tasks/",
    MAINTENANCE_AUTO_ASSIGN: "/rentals/maintenance-tasks/auto-assign/",
    RENTAL_SCHEDULER_RUN: "/rentals/admin/run-scheduler/",
    PLANTS: "/catalog/plants/",
    CATEGORIES: "/catalog/categories/",
    UPLOAD_IMAGE: "/catalog/upload-image/",
    PLANT_ASSETS: "/catalog/plant-assets/",
    PLANT_ASSETS_BATCH: "/catalog/plant-assets/batch-generate/",
    SETTINGS: "/settings/admin/settings/",
    AUDIT_LOGS: "/settings/admin/audit-logs/",
  },
} as const;
