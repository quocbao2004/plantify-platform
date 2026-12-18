import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon, TextFieldCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { reviewsApi } from "@/features/reviews/api/reviewsApi";
import { StarRating } from "@/features/reviews/components/StarRating";
import { formatDateOnly } from "@/utils";
import { LoadState } from "../components/contracts/LoadState";

const T = LABELS.adminReviews;
const QUERY_KEY = ["admin-reviews"];

export function AdminReviewsPage() {
  const queryClient = useQueryClient();
  const [rating, setRating] = useState("");
  const [hiddenOnly, setHiddenOnly] = useState(false);
  const [search, setSearch] = useState("");
  const reviews = useQuery({
    queryKey: [...QUERY_KEY, rating, hiddenOnly, search],
    queryFn: () => reviewsApi.adminList({ rating, hidden: hiddenOnly, search: search.trim() }),
  });
  const toggle = useMutation({
    mutationFn: reviewsApi.setHidden,
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">{T.TITLE}</h1>
        <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-56">
          <TextFieldCommon label={T.SEARCH} value={search} onChange={(event) => setSearch(event.target.value)} />
        </div>
        <div className="w-44">
          <SelectCommon
            label={T.ALL_RATINGS}
            value={rating}
            onChange={(event) => setRating(event.target.value)}
            options={[
              { value: "", label: T.ALL_RATINGS },
              ...[5, 4, 3, 2, 1].map((star) => ({ value: String(star), label: `${star} sao` })),
            ]}
          />
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm text-surface-700">
          <input type="checkbox" checked={hiddenOnly} onChange={(event) => setHiddenOnly(event.target.checked)} />
          {T.HIDDEN_ONLY}
        </label>
      </div>

      {reviews.isError || reviews.isLoading ? (
        <LoadState isError={reviews.isError} onRetry={() => void reviews.refetch()} />
      ) : reviews.data?.length === 0 ? (
        <p className="rounded-xl border border-surface-200 bg-white p-12 text-center text-sm text-surface-500">{T.EMPTY}</p>
      ) : (
        <ul className="space-y-3">
          {reviews.data?.map((review) => (
            <li
              key={review.id}
              className={`space-y-1 rounded-xl border bg-white p-4 text-sm ${review.is_hidden ? "border-dashed border-surface-300 opacity-70" : "border-surface-200"}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-surface-900">{review.plant_name}</span>
                  <StarRating value={review.rating} label={`${review.rating} sao`} size="text-sm" />
                  <span className="text-xs text-surface-500">
                    {review.customer_email} · {review.source_display} · {formatDateOnly(review.created_at)}
                  </span>
                  {review.is_hidden ? (
                    <BadgeCommon variant="default" size="sm">
                      {T.HIDDEN}
                    </BadgeCommon>
                  ) : null}
                </p>
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  isLoading={toggle.isPending && toggle.variables?.id === review.id}
                  onClick={() => toggle.mutate({ id: review.id, hidden: !review.is_hidden })}
                >
                  {review.is_hidden ? T.SHOW : T.HIDE}
                </ButtonCommon>
              </div>
              {review.comment ? <p className="whitespace-pre-line text-surface-700">{review.comment}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
