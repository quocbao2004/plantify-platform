import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import type { ReactNode } from "react";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { notificationsApi } from "@/features/notifications/api/notificationsApi";
import { PlantReviews } from "@/features/reviews/components/PlantReviews";
import { reviewsApi } from "@/features/reviews/api/reviewsApi";
import type { PlantReviewPage } from "@/features/reviews/types";
import { useAuthStore } from "@/stores/authStore";
import { LABELS } from "@/constants/labels";

const navigate = vi.fn();
vi.mock("react-router-dom", async (original) => ({
  ...(await original<typeof import("react-router-dom")>()),
  useNavigate: () => navigate,
}));
vi.mock("lucide-react", () => ({ X: () => null, Loader2: () => null, ChevronDown: () => null, Bell: () => null }));
vi.mock("@/services/notifications", () => ({
  notify: { success: vi.fn(), error: vi.fn(), info: vi.fn(), dismiss: vi.fn() },
}));
vi.mock("@/features/notifications/api/notificationsApi", () => ({
  notificationsApi: { list: vi.fn(), read: vi.fn(), readAll: vi.fn() },
}));
vi.mock("@/features/reviews/api/reviewsApi", () => ({
  reviewsApi: { forPlant: vi.fn(), write: vi.fn() },
}));

const N = LABELS.notifications;
const R = LABELS.reviews;

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{node}</MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Chuông thông báo", () => {
  beforeEach(() => {
    vi.mocked(notificationsApi.list).mockResolvedValue({
      unread_count: 1,
      results: [
        {
          id: "n-1",
          kind: "INVOICE_ISSUED",
          title: "Hóa đơn tiền thuê kỳ 2",
          body: "HDT-1",
          link: "/orders?tab=RENTALS",
          read_at: null,
          created_at: "2026-12-18T01:00:00Z",
        },
        {
          id: "n-2",
          kind: "RENTAL_STATUS",
          title: "Đơn thuê RO-1: Đang trong kỳ thuê",
          body: "",
          link: "",
          read_at: "2026-12-17T01:00:00Z",
          created_at: "2026-12-17T01:00:00Z",
        },
      ],
    });
  });

  it("shows the unread count and opens the linked page", async () => {
    wrap(<NotificationBell buttonClassName="" />);
    const bell = await screen.findByRole("button", { name: N.OPEN(1) });
    expect(bell.textContent).toContain("1");
    fireEvent.click(bell);
    fireEvent.click(screen.getByText("Hóa đơn tiền thuê kỳ 2"));
    await waitFor(() => expect(vi.mocked(notificationsApi.read).mock.calls[0][0]).toBe("n-1"));
    expect(navigate).toHaveBeenCalledWith("/orders?tab=RENTALS");
  });

  it("marks everything as read", async () => {
    wrap(<NotificationBell buttonClassName="" />);
    fireEvent.click(await screen.findByRole("button", { name: N.OPEN(1) }));
    fireEvent.click(screen.getByRole("button", { name: N.MARK_ALL }));
    await waitFor(() => expect(notificationsApi.readAll).toHaveBeenCalled());
  });
});

const page = (overrides: Partial<PlantReviewPage> = {}): PlantReviewPage => ({
  average: 4.5,
  count: 2,
  distribution: { "5": 1, "4": 1, "3": 0, "2": 0, "1": 0 },
  results: [
    {
      id: "r-1",
      rating: 5,
      comment: "Cây khỏe",
      source: "RENTAL",
      source_display: "Đã thuê",
      author: "Bình N.",
      created_at: "2026-12-18T00:00:00Z",
      updated_at: "2026-12-18T00:00:00Z",
    },
  ],
  my_review: null,
  can_review: true,
  ...overrides,
});

describe("Đánh giá cây", () => {
  it("lets a customer who received the plant rate it", async () => {
    useAuthStore.setState({ isAuthenticated: true });
    vi.mocked(reviewsApi.forPlant).mockResolvedValue(page());
    vi.mocked(reviewsApi.write).mockResolvedValue(page().results[0]);
    wrap(<PlantReviews plantId="p-1" />);

    expect(await screen.findByText("Cây khỏe")).toBeTruthy();
    expect(screen.getByText(R.COUNT(2))).toBeTruthy();
    const submit = screen.getByRole("button", { name: R.SUBMIT }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "4 sao" }));
    fireEvent.change(screen.getByLabelText(R.COMMENT), { target: { value: " Ổn " } });
    fireEvent.click(submit);
    await waitFor(() =>
      expect(vi.mocked(reviewsApi.write).mock.calls[0][0]).toEqual({ plantId: "p-1", rating: 4, comment: "Ổn" }),
    );
  });

  it("explains who can review", async () => {
    useAuthStore.setState({ isAuthenticated: true });
    vi.mocked(reviewsApi.forPlant).mockResolvedValue(page({ can_review: false, count: 0, average: null, results: [] }));
    wrap(<PlantReviews plantId="p-1" />);
    expect(await screen.findByText(R.ONLY_BUYERS)).toBeTruthy();
    expect(screen.getByText(R.EMPTY)).toBeTruthy();
  });

  it("asks guests to log in", async () => {
    useAuthStore.setState({ isAuthenticated: false });
    vi.mocked(reviewsApi.forPlant).mockResolvedValue(page());
    wrap(<PlantReviews plantId="p-1" />);
    expect(await screen.findByText(R.LOGIN_TO_REVIEW)).toBeTruthy();
  });
});
