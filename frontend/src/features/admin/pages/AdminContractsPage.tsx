import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Plus } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND, formatDateOnly, todayInputValue } from "@/utils";
import { ConfirmActionModal } from "../components/contracts/ConfirmActionModal";
import { ContractPreviewModal } from "../components/contracts/ContractPreviewModal";
import { LoadState } from "../components/contracts/LoadState";
import {
  CONTRACT_PAGE_SIZE,
  CONTRACT_STATUS_CONFIG,
  CONTRACT_STATUS_OPTIONS,
} from "../constants/contracts";
import {
  useAdminContracts,
  useChangeContractStatus,
  useContractDocument,
  useDeleteContract,
} from "../hooks/useAdminContracts";
import type { ContractStatus, RentalContractSummary } from "../types";

const T = LABELS.contracts;

type ContractAction = "sign" | "complete" | "terminate" | "delete";

const ACTIONS: Record<
  ContractAction,
  { label: string; title: string; text: (code: string) => string; danger?: boolean; status?: ContractStatus }
> = {
  sign: { label: T.SIGN, title: T.CONFIRM_SIGN_TITLE, text: T.CONFIRM_SIGN_TEXT, status: "ACTIVE" },
  complete: {
    label: T.COMPLETE,
    title: T.CONFIRM_COMPLETE_TITLE,
    text: T.CONFIRM_COMPLETE_TEXT,
    status: "COMPLETED",
  },
  terminate: {
    label: T.TERMINATE,
    title: T.CONFIRM_TERMINATE_TITLE,
    text: T.CONFIRM_TERMINATE_TEXT,
    status: "TERMINATED",
    danger: true,
  },
  delete: {
    label: T.DELETE,
    title: T.CONFIRM_DELETE_TITLE,
    text: T.CONFIRM_DELETE_TEXT,
    danger: true,
  },
};

const ACTIONS_BY_STATUS: Record<ContractStatus, readonly ContractAction[]> = {
  DRAFT: ["sign", "delete"],
  ACTIVE: ["complete", "terminate"],
  SETTLING: [],
  COMPLETED: [],
  TERMINATED: [],
};

export function AdminContractsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [viewingId, setViewingId] = useState<string>();
  const [pending, setPending] = useState<{ action: ContractAction; contract: RentalContractSummary }>();
  const [signDate, setSignDate] = useState(todayInputValue);

  const { data, isLoading, isError, refetch } = useAdminContracts({
    search: search.trim() || undefined,
    status: (status || undefined) as ContractStatus | undefined,
    page,
  });
  const documentQuery = useContractDocument(viewingId);
  const changeStatus = useChangeContractStatus();
  const deleteContract = useDeleteContract();

  const contracts = data?.results ?? [];
  const total = data?.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / CONTRACT_PAGE_SIZE));

  const askFor = (action: ContractAction, contract: RentalContractSummary) => {
    setSignDate(contract.signed_date?.slice(0, 10) ?? todayInputValue());
    setPending({ action, contract });
  };

  const confirm = () => {
    if (!pending) return;
    const { action, contract } = pending;
    const options = { onSuccess: () => setPending(undefined) };
    const nextStatus = ACTIONS[action].status;
    if (!nextStatus) {
      deleteContract.mutate(contract.id, options);
      setPage(1);
      return;
    }
    changeStatus.mutate(
      {
        id: contract.id,
        status: nextStatus,
        ...(action === "sign" && signDate ? { signed_date: signDate } : {}),
      },
      options,
    );
  };

  const columns: TableColumn<RentalContractSummary>[] = [
    {
      key: "code",
      header: T.COL_CODE,
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-surface-900">{row.contract_code}</p>
          <p className="text-xs text-surface-500">{T.ORDER_CODE(row.order_code)}</p>
        </div>
      ),
    },
    {
      key: "customer",
      header: T.COL_CUSTOMER,
      render: (row) => (
        <div>
          <p className="text-sm font-medium text-surface-900">{row.customer_name}</p>
          <p className="text-xs text-surface-500">{row.customer_phone}</p>
        </div>
      ),
    },
    {
      key: "period",
      header: T.COL_PERIOD,
      render: (row) => (
        <span className="whitespace-nowrap text-xs">
          {formatDateOnly(row.start_date)} - {formatDateOnly(row.end_date)}
        </span>
      ),
    },
    {
      key: "value",
      header: T.COL_VALUE,
      render: (row) => (
        <div className="whitespace-nowrap">
          <p className="text-sm font-medium text-surface-900">
            {formatCurrencyVND(Number(row.total_value))}
          </p>
          <p className="text-xs text-surface-500">
            {T.DEPOSIT_VALUE(formatCurrencyVND(Number(row.deposit_amount)))}
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: T.COL_STATUS,
      render: (row) => (
        <BadgeCommon variant={CONTRACT_STATUS_CONFIG[row.status].variant} dot>
          {CONTRACT_STATUS_CONFIG[row.status].label}
        </BadgeCommon>
      ),
    },
    {
      key: "actions",
      header: T.COL_ACTIONS,
      align: "right",
      render: (row) => (
        <div className="flex justify-end gap-1.5">
          <ButtonCommon variant="outline" size="sm" onClick={() => setViewingId(row.id)}>
            {T.VIEW}
          </ButtonCommon>
          {row.status === "DRAFT" ? (
            <ButtonCommon
              variant="outline"
              size="sm"
              onClick={() => navigate(`/admin/contracts/${row.id}`)}
            >
              {T.EDIT}
            </ButtonCommon>
          ) : null}
          {ACTIONS_BY_STATUS[row.status].map((action) => (
            <ButtonCommon
              key={action}
              variant={ACTIONS[action].danger ? "ghost" : "secondary"}
              size="sm"
              className={ACTIONS[action].danger ? "text-red-600" : undefined}
              onClick={() => askFor(action, row)}
            >
              {ACTIONS[action].label}
            </ButtonCommon>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">
            {T.LIST_TITLE}
          </h1>
          <p className="mt-1 text-sm text-surface-500">{T.LIST_DESCRIPTION}</p>
        </div>
        <div className="flex gap-2">
          <ButtonCommon variant="outline" onClick={() => navigate("/admin/contracts/templates")}>
            <FileText className="h-4 w-4" aria-hidden="true" />
            {T.MANAGE_TEMPLATES}
          </ButtonCommon>
          <ButtonCommon onClick={() => navigate("/admin/contracts/new")}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {T.CREATE}
          </ButtonCommon>
        </div>
      </div>

      <div className="grid gap-3 rounded-xl border border-surface-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_220px]">
        <TextFieldCommon
          type="search"
          label={T.SEARCH}
          placeholder={T.SEARCH_PLACEHOLDER}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <SelectCommon
          label={T.FILTER_STATUS}
          options={CONTRACT_STATUS_OPTIONS}
          value={status}
          onChange={(event) => {
            setStatus(event.target.value);
            setPage(1);
          }}
        />
      </div>

      {isError ? (
        <LoadState isError onRetry={() => void refetch()} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-surface-200 bg-white">
          <div className="flex items-center justify-between border-b border-surface-100 px-4 py-3 text-xs text-surface-600">
            <span className="font-semibold">{T.TOTAL(total)}</span>
            {pageCount > 1 ? (
              <span className="flex items-center gap-2">
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {T.PREVIOUS}
                </ButtonCommon>
                {T.PAGE(page, pageCount)}
                <ButtonCommon
                  variant="outline"
                  size="sm"
                  disabled={page >= pageCount}
                  onClick={() => setPage(page + 1)}
                >
                  {T.NEXT}
                </ButtonCommon>
              </span>
            ) : null}
          </div>
          <TableCommon
            columns={columns}
            data={contracts}
            rowKey="id"
            isLoading={isLoading}
            emptyTitle={T.EMPTY_TITLE}
            emptyDescription={T.EMPTY_DESCRIPTION}
          />
        </div>
      )}

      <ContractPreviewModal
        open={Boolean(viewingId)}
        contractDocument={documentQuery.data}
        isError={documentQuery.isError}
        onClose={() => setViewingId(undefined)}
      />
      {pending ? (
        <ConfirmActionModal
          open
          title={ACTIONS[pending.action].title}
          text={ACTIONS[pending.action].text(pending.contract.contract_code)}
          confirmLabel={ACTIONS[pending.action].label}
          danger={ACTIONS[pending.action].danger}
          isLoading={changeStatus.isPending || deleteContract.isPending}
          onConfirm={confirm}
          onClose={() => setPending(undefined)}
        >
          {pending.action === "sign" ? (
            <TextFieldCommon
              type="date"
              label={T.CONFIRM_SIGN_DATE}
              value={signDate}
              onChange={(event) => setSignDate(event.target.value)}
            />
          ) : null}
        </ConfirmActionModal>
      ) : null}
    </div>
  );
}
