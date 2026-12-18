import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ButtonCommon, TextareaCommon } from "@/components/common";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { useAuthStore } from "@/stores/authStore";
import { formatDateOnly } from "@/utils";
import { getApiErrorMessage } from "@/utils/apiError";
import { reviewsApi } from "../api/reviewsApi";
import type { PlantReviewPage } from "../types";
import { StarRating } from "./StarRating";

const T = LABELS.reviews;

/** Đánh giá của khách đã mua hoặc thuê loại cây này. */
export function PlantReviews({ plantId }: { plantId: string }) {
  const queryKey = ["plant-reviews", plantId];
  const reviews = useQuery({ queryKey, queryFn: () => reviewsApi.forPlant(plantId), meta: { silentError: true } });
  const data = reviews.data;
  if (!data) return null;

  return (
    <section aria-label={T.TITLE} className="space-y-5 rounded-2xl border border-surface-200 bg-white p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl font-bold text-surface-900">{T.TITLE}</h2>
          {data.count ? (
            <p className="mt-1 flex items-center gap-2 text-sm text-surface-600">
              <StarRating value={data.average ?? 0} label={T.AVERAGE(data.average ?? 0)} />
              <span className="font-semibold text-surface-900">{data.average?.toFixed(1)}</span>
              <span>{T.COUNT(data.count)}</span>
            </p>
          ) : (
            <p className="mt-1 text-sm text-surface-500">{T.EMPTY}</p>
          )}
        </div>
        {data.count ? <Distribution data={data} /> : null}
      </div>

      <ReviewForm plantId={plantId} data={data} />

      <ul className="divide-y divide-surface-100">
        {data.results.map((review) => (
          <li key={review.id} className="space-y-1 py-3">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <StarRating value={review.rating} label={T.AVERAGE(review.rating)} size="text-sm" />
              <span className="font-medium text-surface-900">{review.author}</span>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-700">
                {review.source_display}
              </span>
              <span className="text-xs text-surface-400">{formatDateOnly(review.created_at)}</span>
            </p>
            {review.comment ? <p className="whitespace-pre-line text-sm text-surface-700">{review.comment}</p> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Distribution({ data }: { data: PlantReviewPage }) {
  return (
    <dl className="w-48 space-y-0.5 text-xs text-surface-500">
      {Object.entries(data.distribution)
        .sort(([a], [b]) => Number(b) - Number(a))
        .map(([star, count]) => (
          <div key={star} className="flex items-center gap-2">
            <dt className="w-6">{star}★</dt>
            <dd className="h-1.5 flex-1 overflow-hidden rounded bg-surface-100">
              <span
                className="block h-full rounded bg-amber-400"
                style={{ width: `${data.count ? (count / data.count) * 100 : 0}%` }}
              />
            </dd>
            <dd className="w-5 text-right">{count}</dd>
          </div>
        ))}
    </dl>
  );
}

function ReviewForm({ plantId, data }: { plantId: string; data: PlantReviewPage }) {
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const [rating, setRating] = useState(data.my_review?.rating ?? 0);
  const [comment, setComment] = useState(data.my_review?.comment ?? "");
  const [editing, setEditing] = useState(false);
  const save = useMutation({
    mutationFn: reviewsApi.write,
    onSuccess: () => {
      setEditing(false);
      void queryClient.invalidateQueries({ queryKey: ["plant-reviews", plantId] });
    },
    meta: { silentError: true, successMessage: MESSAGES.REVIEW_SAVED },
  });

  if (!isAuthenticated) return <p className="text-sm text-surface-500">{T.LOGIN_TO_REVIEW}</p>;
  if (!data.can_review) return <p className="text-sm text-surface-500">{T.ONLY_BUYERS}</p>;
  if (data.my_review && !editing) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-50 p-3 text-sm">
        <span className="text-surface-600">{T.YOURS(data.my_review.rating)}</span>
        <ButtonCommon size="sm" variant="outline" onClick={() => setEditing(true)}>
          {T.EDIT}
        </ButtonCommon>
      </div>
    );
  }
  return (
    <div className="space-y-3 rounded-xl bg-surface-50 p-4">
      <p className="text-sm font-medium text-surface-900">{T.WRITE_TITLE}</p>
      <StarRating value={rating} onChange={setRating} label={T.PICK_STARS} size="text-2xl" />
      <TextareaCommon
        label={T.COMMENT}
        rows={3}
        maxLength={2000}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />
      {save.isError ? (
        <p role="alert" className="text-xs text-rose-600">
          {getApiErrorMessage(save.error)}
        </p>
      ) : null}
      <div className="flex justify-end">
        <ButtonCommon
          size="sm"
          disabled={rating === 0}
          isLoading={save.isPending}
          onClick={() => save.mutate({ plantId, rating, comment: comment.trim() })}
        >
          {T.SUBMIT}
        </ButtonCommon>
      </div>
    </div>
  );
}
