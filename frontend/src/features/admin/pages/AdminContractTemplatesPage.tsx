import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft, Plus, Store } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { formatDateOnly } from "@/utils";
import { ConfirmActionModal } from "../components/contracts/ConfirmActionModal";
import { LessorProfileModal } from "../components/contracts/LessorProfileModal";
import { LoadState } from "../components/contracts/LoadState";
import { isTemplateKind, TEMPLATE_KIND_LABELS, TEMPLATE_KINDS } from "../constants/contracts";
import { useContractTemplates, useDeleteContractTemplate } from "../hooks/useAdminContracts";
import type { ContractTemplateSummary } from "../types";

const T = LABELS.contractTemplates;

export function AdminContractTemplatesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const kindParam = searchParams.get("kind");
  const kind = isTemplateKind(kindParam) ? kindParam : "CONTRACT";
  const [isStoreOpen, setIsStoreOpen] = useState(false);
  const [deleting, setDeleting] = useState<ContractTemplateSummary>();
  const { data: templates = [], isLoading, isError, refetch } = useContractTemplates(kind);
  const deleteTemplate = useDeleteContractTemplate();

  const columns: TableColumn<ContractTemplateSummary>[] = [
    {
      key: "name",
      header: T.COL_NAME,
      render: (row) => (
        <span className="flex items-center gap-2 text-sm font-medium text-surface-900">
          {row.name}
          {row.is_default ? <BadgeCommon variant="success">{T.DEFAULT}</BadgeCommon> : null}
        </span>
      ),
    },
    {
      key: "updated_at",
      header: T.COL_UPDATED,
      render: (row) => <span className="text-xs">{formatDateOnly(row.updated_at)}</span>,
    },
    {
      key: "actions",
      header: LABELS.contracts.COL_ACTIONS,
      align: "right",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => navigate(`/admin/contracts/templates/${row.id}`)}
          >
            {LABELS.contracts.EDIT}
          </ButtonCommon>
          {row.is_default ? null : (
            <ButtonCommon
              variant="ghost"
              size="sm"
              className="text-red-600"
              onClick={() => setDeleting(row)}
            >
              {LABELS.contracts.DELETE}
            </ButtonCommon>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <ButtonCommon
            variant="ghost"
            className="px-2"
            aria-label={T.BACK}
            title={T.BACK}
            onClick={() => navigate("/admin/contracts")}
          >
            <ArrowLeft className="h-4 w-4" />
          </ButtonCommon>
          <div>
            <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">
              {T.TITLE}
            </h1>
            <p className="mt-1 text-sm text-surface-500">{T.DESCRIPTION}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <ButtonCommon variant="outline" onClick={() => setIsStoreOpen(true)}>
            <Store className="h-4 w-4" aria-hidden="true" />
            {T.STORE_INFO}
          </ButtonCommon>
          <ButtonCommon onClick={() => navigate(`/admin/contracts/templates/new?kind=${kind}`)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {T.CREATE}
          </ButtonCommon>
        </div>
      </div>

      <div className="flex gap-1 border-b border-surface-200" role="tablist">
        {TEMPLATE_KINDS.map((item) => (
          <ButtonCommon
            key={item}
            variant="unstyled"
            role="tab"
            aria-selected={item === kind}
            onClick={() => setSearchParams({ kind: item }, { replace: true })}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              item === kind
                ? "border-brand text-brand"
                : "border-transparent text-surface-500 hover:text-surface-800",
            )}
          >
            {TEMPLATE_KIND_LABELS[item]}
          </ButtonCommon>
        ))}
      </div>

      {isError ? (
        <LoadState isError onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-200 bg-white">
          <TableCommon
            columns={columns}
            data={templates}
            rowKey="id"
            isLoading={isLoading}
            emptyTitle={T.EMPTY_TITLE}
            emptyDescription={T.EMPTY_DESCRIPTION}
          />
        </div>
      )}

      <LessorProfileModal open={isStoreOpen} onClose={() => setIsStoreOpen(false)} />
      {deleting ? (
        <ConfirmActionModal
          open
          danger
          title={T.CONFIRM_DELETE_TITLE}
          text={T.CONFIRM_DELETE_TEXT(deleting.name)}
          confirmLabel={LABELS.contracts.DELETE}
          isLoading={deleteTemplate.isPending}
          onConfirm={() =>
            deleteTemplate.mutate(deleting.id, { onSuccess: () => setDeleting(undefined) })
          }
          onClose={() => setDeleting(undefined)}
        />
      ) : null}
    </div>
  );
}
