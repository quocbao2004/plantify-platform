import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MessageCircle, Plus, Sprout } from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  EmptyState,
  LinkCommon,
  LoadingOverlay,
  ModalCommon,
  TextareaCommon,
} from "@/components/common";
import { Card, CardContent } from "@/components/ui";
import { APP_ROUTES, LABELS, MESSAGES } from "@/constants";
import { formatDateTime } from "@/utils";
import { consultationsApi } from "../api/consultationsApi";
import { CONSULTATION_STATUS_BADGE } from "../constants";
import type { ConsultationRequestItem } from "../types";
import { mediaUrl } from "@/utils/mediaUrl";

const T = LABELS.consultations;

export const MyConsultationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [cancelTarget, setCancelTarget] = useState<ConsultationRequestItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-consultations"],
    queryFn: () => consultationsApi.listMine(),
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      consultationsApi.cancelMine(id, reason),
    onSuccess: () => {
      setCancelTarget(null);
      setCancelReason("");
      void queryClient.invalidateQueries({ queryKey: ["my-consultations"] });
    },
    meta: {
      successMessage: MESSAGES.CONSULTATION_CANCELLED,
      errorMessage: MESSAGES.CONSULTATION_CANCEL_ERROR,
    },
  });

  const items = data?.data ?? [];

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-surface-200 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900">{T.MY_TITLE}</h1>
          <p className="text-xs text-surface-500 mt-1">{T.MY_DESC}</p>
        </div>
        <LinkCommon to={APP_ROUTES.CONSULT} variant="primary" size="sm">
          <Plus className="w-4 h-4" />
          {T.NEW_REQUEST_BTN}
        </LinkCommon>
      </div>

      {isLoading && <LoadingOverlay />}

      {isError && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2 text-sm text-red-700">
          <p>{T.LOAD_ERROR}</p>
          <ButtonCommon size="sm" onClick={() => void refetch()}>
            {LABELS.orders.RETRY}
          </ButtonCommon>
        </div>
      )}

      {!isLoading && !isError && items.length === 0 && (
        <EmptyState
          icon={<MessageCircle className="w-6 h-6 text-surface-400" />}
          title={T.EMPTY_TITLE}
          description={T.EMPTY_DESC}
          action={
            <LinkCommon to={APP_ROUTES.CONSULT} variant="primary" size="sm">
              {T.NEW_REQUEST_BTN}
            </LinkCommon>
          }
        />
      )}

      <div className="space-y-4">
        {items.map((item) => {
          const badge = CONSULTATION_STATUS_BADGE[item.status];
          return (
            <Card key={item.id}>
              <CardContent className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-surface-100">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-surface-500">
                    <span className="font-mono font-semibold text-surface-900">
                      #{item.request_code}
                    </span>
                    <span>•</span>
                    <span>{formatDateTime(item.created_at)}</span>
                  </div>
                  <BadgeCommon variant={badge.variant}>{badge.label}</BadgeCommon>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 justify-between">
                  <div className="space-y-2 flex-1 min-w-0">
                    <p className="text-sm font-semibold text-surface-900">{item.topic_label}</p>
                    <p className="text-sm text-surface-700 whitespace-pre-line">{item.notes}</p>

                    <div className="flex flex-wrap gap-2 pt-1 text-xs text-surface-600">
                      {item.space_type_label && (
                        <span className="px-2.5 py-1 rounded-md bg-surface-100">
                          {T.SPACE_LABEL}: {item.space_type_label}
                        </span>
                      )}
                      {item.light_condition_label && (
                        <span className="px-2.5 py-1 rounded-md bg-surface-100">
                          {T.LIGHT_LABEL}: {item.light_condition_label}
                        </span>
                      )}
                      {item.budget_range && (
                        <span className="px-2.5 py-1 rounded-md bg-surface-100">
                          {T.BUDGET_LABEL}: {item.budget_range}
                        </span>
                      )}
                      {item.preferred_contact_time && (
                        <span className="px-2.5 py-1 rounded-md bg-surface-100">
                          {T.CONTACT_TIME_LABEL}: {item.preferred_contact_time}
                        </span>
                      )}
                    </div>
                  </div>

                  {item.plant_name && (
                    <LinkCommon
                      to={`${APP_ROUTES.CATALOG}/${item.plant_slug}`}
                      className="flex items-center gap-2.5 p-2.5 rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 shrink-0 self-start"
                    >
                      <div className="w-10 h-10 rounded-lg overflow-hidden bg-white border border-surface-200 flex items-center justify-center">
                        {item.plant_image ? (
                          <img
                            src={mediaUrl(item.plant_image)}
                            alt={item.plant_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Sprout className="w-4 h-4 text-surface-400" />
                        )}
                      </div>
                      <div className="text-left">
                        <p className="text-[11px] text-surface-500">{T.PLANT_CONCERN}</p>
                        <p className="text-xs font-semibold text-surface-900">{item.plant_name}</p>
                      </div>
                    </LinkCommon>
                  )}
                </div>

                {item.consultation_result && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-sm space-y-1">
                    <p className="text-xs font-semibold text-emerald-800">{T.RESULT_LABEL}</p>
                    <p className="text-surface-800 whitespace-pre-line">
                      {item.consultation_result}
                    </p>
                  </div>
                )}

                {item.status === "CANCELLED" && item.cancel_reason && (
                  <p className="text-xs text-red-600">{item.cancel_reason}</p>
                )}

                {item.status === "PENDING" && (
                  <div className="flex justify-end pt-2 border-t border-surface-100">
                    <ButtonCommon
                      variant="outline"
                      size="sm"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => setCancelTarget(item)}
                    >
                      {T.CANCEL_BTN}
                    </ButtonCommon>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <ModalCommon
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={T.CANCEL_MODAL_TITLE}
      >
        <div className="space-y-4">
          <p className="text-sm text-surface-600">
            {cancelTarget ? T.CANCEL_MODAL_DESC(cancelTarget.request_code) : ""}
          </p>
          <TextareaCommon
            label={T.CANCEL_REASON_LABEL}
            placeholder={T.CANCEL_REASON_PLACEHOLDER}
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <ButtonCommon variant="outline" size="sm" onClick={() => setCancelTarget(null)}>
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              variant="danger"
              size="sm"
              isLoading={cancelMutation.isPending}
              onClick={() =>
                cancelTarget &&
                cancelMutation.mutate({ id: cancelTarget.id, reason: cancelReason })
              }
            >
              {T.CANCEL_CONFIRM}
            </ButtonCommon>
          </div>
        </div>
      </ModalCommon>
    </div>
  );
};
