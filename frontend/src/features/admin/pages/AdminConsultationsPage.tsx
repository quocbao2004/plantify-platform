import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  Eye,
  MessageCircle,
  Phone,
  PhoneCall,
  Search,
  Sprout,
} from "lucide-react";
import {
  BadgeCommon,
  ButtonCommon,
  EmptyState,
  ModalCommon,
  SelectCommon,
  TableCommon,
  TextFieldCommon,
  TextareaCommon,
  type TableColumn,
} from "@/components/common";
import { Card, CardContent } from "@/components/ui";
import { LABELS, MESSAGES, PAGINATION } from "@/constants";
import {
  CONSULTATION_ADMIN_TABS,
  CONSULTATION_STATUS_BADGE,
  CONSULTATION_TOPIC_OPTIONS,
  consultationsApi,
  type AdminConsultationRequestItem,
  type ConsultationStatus,
} from "@/features/consultations";
import { formatDateTime } from "@/utils";

const T = LABELS.consultations;

export const AdminConsultationsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<"" | ConsultationStatus>("");
  const [topicFilter, setTopicFilter] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);

  const [selected, setSelected] = useState<AdminConsultationRequestItem | null>(null);
  const [resultText, setResultText] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [cancelError, setCancelError] = useState("");

  const { data: summary } = useQuery({
    queryKey: ["admin-consultations-summary"],
    queryFn: consultationsApi.adminSummary,
  });

  const { data, isLoading } = useQuery({
    queryKey: ["admin-consultations", { page, status: statusFilter, topic: topicFilter, search }],
    queryFn: () =>
      consultationsApi.adminList({
        page,
        status: statusFilter || undefined,
        topic: topicFilter || undefined,
        search: search.trim() || undefined,
      }),
  });

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-consultations"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-consultations-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-dashboard"] });
  };

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof consultationsApi.adminUpdate>[1];
    }) => consultationsApi.adminUpdate(id, payload),
    onSuccess: (updated) => {
      invalidateAll();
      if (selected && selected.id === updated.id) {
        setSelected(updated);
      }
    },
    meta: {
      successMessage: MESSAGES.CONSULTATION_UPDATED,
      errorMessage: MESSAGES.CONSULTATION_UPDATE_ERROR,
    },
  });

  const openModal = (item: AdminConsultationRequestItem) => {
    setSelected(item);
    setResultText(item.consultation_result ?? "");
    setInternalNote(item.internal_note ?? "");
    setCancelReason(item.cancel_reason ?? "");
    setCancelError("");
  };

  const handleSaveNotes = () => {
    if (!selected) return;
    updateMutation.mutate({
      id: selected.id,
      payload: {
        consultation_result: resultText,
        internal_note: internalNote,
      },
    });
  };

  const handleTransition = (nextStatus: ConsultationStatus) => {
    if (!selected) return;
    if (nextStatus === "CANCELLED" && !cancelReason.trim()) {
      setCancelError(T.ADMIN_CANCEL_REASON_REQUIRED);
      return;
    }
    setCancelError("");
    updateMutation.mutate({
      id: selected.id,
      payload: {
        status: nextStatus,
        consultation_result: resultText,
        internal_note: internalNote,
        cancel_reason: nextStatus === "CANCELLED" ? cancelReason.trim() : undefined,
      },
    });
  };

  const items = data?.data ?? [];
  const totalCount = data?.pagination?.count ?? 0;

  const columns: TableColumn<AdminConsultationRequestItem>[] = [
    {
      key: "request_code",
      header: T.COL_CODE,
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-surface-900">{row.request_code}</p>
          <p className="text-[11px] text-surface-400 mt-0.5">{formatDateTime(row.created_at)}</p>
        </div>
      ),
    },
    {
      key: "customer_name",
      header: T.COL_CUSTOMER,
      render: (row) => (
        <div>
          <p className="text-sm font-semibold text-surface-900">{row.customer_name}</p>
          <div className="flex items-center gap-2 mt-0.5">
            <a
              href={`tel:${row.phone}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <Phone className="w-3 h-3" />
              {row.phone}
            </a>
          </div>
        </div>
      ),
    },
    {
      key: "topic",
      header: T.COL_TOPIC_PLANT,
      render: (row) => (
        <div className="space-y-1 max-w-[240px]">
          <p className="text-xs font-medium text-surface-800">{row.topic_label}</p>
          {row.plant_name && (
            <p className="text-[11px] text-brand-700 flex items-center gap-1 truncate">
              <Sprout className="w-3 h-3 shrink-0" />
              {row.plant_name}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "notes",
      header: T.COL_NOTES,
      render: (row) => (
        <p className="text-xs text-surface-600 line-clamp-2 max-w-[260px]">{row.notes}</p>
      ),
    },
    {
      key: "assigned_to_name",
      header: T.COL_ASSIGNEE,
      render: (row) => (
        <span className="text-xs text-surface-600">{row.assigned_to_name || T.EMPTY_DASH}</span>
      ),
    },
    {
      key: "status",
      header: T.COL_STATUS,
      render: (row) => {
        const badge = CONSULTATION_STATUS_BADGE[row.status];
        return <BadgeCommon variant={badge.variant}>{badge.label}</BadgeCommon>;
      },
    },
    {
      key: "actions",
      header: T.COL_ACTIONS,
      align: "right",
      render: (row) => (
        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
          {row.status === "PENDING" && (
            <ButtonCommon
              size="sm"
              variant="primary"
              isLoading={updateMutation.isPending}
              onClick={() =>
                updateMutation.mutate({
                  id: row.id,
                  payload: { status: "IN_PROGRESS" },
                })
              }
            >
              <PhoneCall className="w-3.5 h-3.5" />
              {T.ACTION_START}
            </ButtonCommon>
          )}
          {row.status === "IN_PROGRESS" && (
            <ButtonCommon
              size="sm"
              variant="primary"
              onClick={() => openModal(row)}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {T.ACTION_COMPLETE}
            </ButtonCommon>
          )}
          <ButtonCommon size="sm" variant="outline" onClick={() => openModal(row)}>
            <Eye className="w-3.5 h-3.5" />
            {T.ACTION_DETAIL}
          </ButtonCommon>
        </div>
      ),
    },
  ];

  const kpiCards = [
    { label: T.STAT_TOTAL, value: summary?.total ?? 0, tone: "text-surface-900" },
    { label: T.STAT_PENDING, value: summary?.pending ?? 0, tone: "text-amber-600" },
    { label: T.STAT_IN_PROGRESS, value: summary?.in_progress ?? 0, tone: "text-blue-600" },
    { label: T.STAT_COMPLETED, value: summary?.completed ?? 0, tone: "text-emerald-600" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-surface-900">{T.ADMIN_TITLE}</h1>
        <p className="text-xs text-surface-500 mt-1">{T.ADMIN_DESC}</p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card) => (
          <Card key={card.label}>
            <CardContent className="p-4">
              <p className="text-xs font-medium text-surface-500">{card.label}</p>
              <p className={`text-2xl font-bold mt-1 ${card.tone}`}>{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CONSULTATION_ADMIN_TABS.map((tab) => (
            <ButtonCommon
              key={tab.value || "all"}
              size="sm"
              variant={statusFilter === tab.value ? "primary" : "outline"}
              onClick={() => {
                setStatusFilter(tab.value);
                setPage(1);
              }}
            >
              {tab.label}
            </ButtonCommon>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="w-48">
            <SelectCommon
              options={[
                { value: "", label: T.TOPIC_FILTER_ALL },
                ...CONSULTATION_TOPIC_OPTIONS,
              ]}
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="w-64 relative">
            <Search className="w-4 h-4 text-surface-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-10" />
            <TextFieldCommon
              placeholder={T.SEARCH_PLACEHOLDER}
              value={search}
              className="pl-9"
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
            />
          </div>
        </div>
      </div>

      {/* Table */}
      {!isLoading && items.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="w-6 h-6 text-surface-400" />}
          title={LABELS.admin.EMPTY_CONSULTS}
          description={T.ADMIN_DESC}
        />
      ) : (
        <div className="space-y-4">
          <TableCommon
            columns={columns}
            data={items}
            rowKey={(row) => row.id}
            isLoading={isLoading}
          />
          {totalCount > PAGINATION.DEFAULT_PAGE_SIZE && (
            <div className="flex items-center justify-between text-xs text-surface-600">
              <span>
                {T.PAGINATION_SUMMARY(
                  page,
                  Math.max(1, Math.ceil(totalCount / PAGINATION.DEFAULT_PAGE_SIZE))
                )}
              </span>
              <div className="flex gap-2">
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {T.PREV_PAGE}
                </ButtonCommon>
                <ButtonCommon
                  size="sm"
                  variant="outline"
                  disabled={page >= Math.ceil(totalCount / PAGINATION.DEFAULT_PAGE_SIZE)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  {T.NEXT_PAGE}
                </ButtonCommon>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Detail & Update Modal */}
      <ModalCommon
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? T.MODAL_TITLE(selected.request_code) : ""}
      >
        {selected && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-surface-50 border border-surface-200">
              <div>
                <p className="text-xs text-surface-500">{T.CUSTOMER_NAME}</p>
                <p className="font-semibold text-surface-900">{selected.customer_name}</p>
              </div>
              <div>
                <p className="text-xs text-surface-500">{T.PHONE}</p>
                <a
                  href={`tel:${selected.phone}`}
                  className="font-semibold text-brand hover:underline"
                >
                  {selected.phone}
                </a>
              </div>
              <div>
                <p className="text-xs text-surface-500">{T.TOPIC}</p>
                <p className="font-medium text-surface-800">{selected.topic_label}</p>
              </div>
              <div>
                <p className="text-xs text-surface-500">{T.COL_STATUS}</p>
                <BadgeCommon variant={CONSULTATION_STATUS_BADGE[selected.status].variant}>
                  {CONSULTATION_STATUS_BADGE[selected.status].label}
                </BadgeCommon>
              </div>
              {selected.plant_name && (
                <div className="col-span-2">
                  <p className="text-xs text-surface-500">{T.PLANT_CONCERN}</p>
                  <p className="font-medium text-brand-700">{selected.plant_name}</p>
                </div>
              )}
              {(selected.space_type_label || selected.light_condition_label) && (
                <div className="col-span-2 flex flex-wrap gap-2 text-xs text-surface-600">
                  {selected.space_type_label && (
                    <span>
                      {T.SPACE_LABEL}: <strong>{selected.space_type_label}</strong>
                    </span>
                  )}
                  {selected.light_condition_label && (
                    <span>
                      • {T.LIGHT_LABEL}: <strong>{selected.light_condition_label}</strong>
                    </span>
                  )}
                  {selected.budget_range && (
                    <span>
                      • {T.BUDGET_LABEL}: <strong>{selected.budget_range}</strong>
                    </span>
                  )}
                  {selected.preferred_contact_time && (
                    <span>
                      • {T.CONTACT_TIME_LABEL}: <strong>{selected.preferred_contact_time}</strong>
                    </span>
                  )}
                </div>
              )}
              <div className="col-span-2 pt-2 border-t border-surface-200">
                <p className="text-xs text-surface-500 mb-1">{T.NOTES}</p>
                <p className="text-surface-800 whitespace-pre-line">{selected.notes}</p>
              </div>
            </div>

            <TextareaCommon
              label={T.RESULT_INPUT_LABEL}
              placeholder={T.RESULT_INPUT_PLACEHOLDER}
              rows={3}
              value={resultText}
              onChange={(e) => setResultText(e.target.value)}
            />

            <TextareaCommon
              label={T.INTERNAL_NOTE_LABEL}
              placeholder={T.INTERNAL_NOTE_PLACEHOLDER}
              rows={2}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
            />

            {(selected.status === "PENDING" || selected.status === "IN_PROGRESS") && (
              <TextareaCommon
                label={T.ADMIN_CANCEL_REASON_LABEL}
                rows={2}
                value={cancelReason}
                error={cancelError}
                onChange={(e) => {
                  setCancelReason(e.target.value);
                  if (cancelError) setCancelError("");
                }}
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-surface-200">
              <div className="flex flex-wrap gap-2">
                {selected.status === "PENDING" && (
                  <ButtonCommon
                    size="sm"
                    variant="outline"
                    isLoading={updateMutation.isPending}
                    onClick={() => handleTransition("IN_PROGRESS")}
                  >
                    {T.MARK_IN_PROGRESS}
                  </ButtonCommon>
                )}
                {(selected.status === "PENDING" || selected.status === "IN_PROGRESS") && (
                  <>
                    <ButtonCommon
                      size="sm"
                      variant="primary"
                      isLoading={updateMutation.isPending}
                      onClick={() => handleTransition("COMPLETED")}
                    >
                      {T.MARK_COMPLETED}
                    </ButtonCommon>
                    <ButtonCommon
                      size="sm"
                      variant="danger"
                      isLoading={updateMutation.isPending}
                      onClick={() => handleTransition("CANCELLED")}
                    >
                      {T.MARK_CANCELLED}
                    </ButtonCommon>
                  </>
                )}
              </div>

              <ButtonCommon
                size="sm"
                variant="outline"
                isLoading={updateMutation.isPending}
                onClick={handleSaveNotes}
              >
                {T.SAVE_UPDATE}
              </ButtonCommon>
            </div>
          </div>
        )}
      </ModalCommon>
    </div>
  );
};
