import { useQuery } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { ButtonCommon, LinkCommon, LoadingOverlay } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { rentalsApi } from "@/features/rentals/api/rentalsApi";
import { useAuthStore } from "@/stores/authStore";
import { formatDateOnly } from "@/utils";
import { PageHeading, RentalRow, StatTile, TodoItem, money } from "../components/AccountParts";
import { useAccountOverview } from "../hooks/useAccount";
import { RENTAL_FILTERS } from "../utils/customerNextStep";
import { ACCOUNT_ROUTES } from "../utils/todoLink";

const T = LABELS.account;
const RECENT = `${RENTAL_FILTERS.PROGRESS},${RENTAL_FILTERS.ACTIVE}`;

export function AccountOverviewPage() {
  const user = useAuthStore((auth) => auth.user);
  const overview = useAccountOverview();
  const rentals = useQuery({
    queryKey: ["user-rentals", user?.id, 1, RECENT],
    queryFn: ({ signal }) => rentalsApi.list(1, signal, RECENT),
    meta: { silentError: true },
  });
  const summary = overview.data?.summary;
  const todos = overview.data?.todos ?? [];

  return (
    <div className="space-y-8">
      <PageHeading title={T.GREETING(user?.full_name || user?.email || "")} description={T.GREETING_HINT} />

      {overview.isError ? (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {T.LOAD_ERROR}
          <ButtonCommon size="sm" onClick={() => void overview.refetch()}>{T.RETRY}</ButtonCommon>
        </div>
      ) : null}
      {overview.isLoading ? <LoadingOverlay /> : null}

      {summary ? (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile
            label={T.TILES.PLANTS}
            value={T.TILES.PLANTS_VALUE(summary.plants_renting, summary.active_rentals)}
            hint={summary.next_care_date ? T.NEXT_CARE(formatDateOnly(summary.next_care_date)) : undefined}
          />
          <StatTile label={T.TILES.DEPOSIT} value={money(summary.deposit_held)} />
          <StatTile label={T.TILES.DUE} value={money(summary.amount_due)} />
          <StatTile label={T.TILES.SPENT} value={money(summary.spent_this_year)} />
        </section>
      ) : null}

      {overview.data ? (
        <section aria-label={T.TODO_TITLE(todos.length)} className="space-y-3">
          <h2 className="text-base font-semibold text-surface-900">{T.TODO_TITLE(todos.length)}</h2>
          {todos.length ? (
            <ul className="space-y-2">
              {todos.map((todo) => (
                <TodoItem key={`${todo.kind}-${todo.target_id ?? todo.order_id}`} todo={todo} />
              ))}
            </ul>
          ) : (
            <p className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {T.TODO_EMPTY}
            </p>
          )}
        </section>
      ) : null}

      {rentals.data?.data.length ? (
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-surface-900">{T.NAV.RENTALS}</h2>
            <LinkCommon to={ACCOUNT_ROUTES.RENTALS} className="text-sm text-brand hover:underline">
              {T.SEE_ALL_RENTALS}
            </LinkCommon>
          </div>
          <ul className="space-y-3">
            {rentals.data.data.slice(0, 4).map((order) => (
              <RentalRow key={order.id} order={order} />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
