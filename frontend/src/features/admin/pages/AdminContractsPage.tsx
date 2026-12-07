import React, { useEffect, useMemo, useState } from "react";
import { Eye, FileText, Plus, RefreshCw } from "lucide-react";
import { BadgeCommon } from "@/components/common/BadgeCommon";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { DocumentTemplateEditorCommon } from "@/components/common/DocumentTemplateEditorCommon";
import { FormCommon } from "@/components/common/FormCommon";
import { ModalCommon } from "@/components/common/ModalCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TableCommon, type TableColumn } from "@/components/common/TableCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { formatCurrencyVND } from "@/utils";
import { adminContractsApi } from "../api/adminContractsApi";
import { ContractPreviewPrintModal } from "../components/ContractPreviewPrintModal";
import {
  ADMIN_CONTRACT_PAGE_TABS,
  ADMIN_CONTRACT_STATUS,
  ADMIN_CONTRACT_STATUS_CONFIG,
  ADMIN_CONTRACT_STATUS_OPTIONS,
  CONTRACT_DYNAMIC_FIELDS,
  CONTRACT_DYNAMIC_FIELD_GROUPS,
  DEFAULT_RENTAL_DEPOSIT_PERCENT,
  DEFAULT_CONTRACT_CARE_FREQ,
  DEFAULT_CONTRACT_CARE_DAYS,
  DEFAULT_CONTRACT_PAYMENT_CYCLE,
  DEFAULT_CONTRACT_CODE_SUFFIX,
  type AdminContractPageTabKey,
  type AdminContractStatus,
} from "../constants/contracts";
import {
  useAdminContractTemplates,
  useAdminContracts,
  useAdminRentalOrders,
  useCreateAdminContract,
  useUpdateAdminContractStatus,
  useUpdateContractTemplate,
} from "../hooks/useAdminContracts";
import type { AdminRentalContract } from "../types";

export const AdminContractsPage: React.FC = () => {
  const [activeTab, setActiveTab] =
    useState<AdminContractPageTabKey>("contracts");
  const [previewContract, setPreviewContract] =
    useState<AdminRentalContract | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Template editor state
  const { data: templates = [], isLoading: isLoadingTemplates } =
    useAdminContractTemplates();
  const activeTemplate = templates[0] ?? null;
  const [tplContent, setTplContent] = useState("");
  const [tplHeader, setTplHeader] = useState("");
  const [tplFooter, setTplFooter] = useState("");
  const [tplRepeat, setTplRepeat] = useState(true);

  useEffect(() => {
    if (activeTemplate) {
      setTplContent(activeTemplate.content_html);
      setTplHeader(activeTemplate.header_text);
      setTplFooter(activeTemplate.footer_text);
      setTplRepeat(activeTemplate.repeat_header_footer);
    }
  }, [activeTemplate]);

  const {
    data: contracts = [],
    isLoading: isLoadingContracts,
    isFetching,
    refetch,
  } = useAdminContracts();
  const { data: rentalOrders = [] } = useAdminRentalOrders();
  const { mutate: saveTemplate, isPending: isSavingTemplate } =
    useUpdateContractTemplate();
  const { mutate: createContract, isPending: isCreating } =
    useCreateAdminContract();
  const { mutate: updateContractStatus } = useUpdateAdminContractStatus();

  // Create contract Split-View form state
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [contractCode, setContractCode] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [totalValue, setTotalValue] = useState("0");
  const [depositAmount, setDepositAmount] = useState("0");
  const [lesseeName, setLesseeName] = useState("");
  const [lesseeAddress, setLesseeAddress] = useState("");
  const [lesseeIdOrTax, setLesseeIdOrTax] = useState("");
  const [lesseeRep, setLesseeRep] = useState("");
  const [lesseePos, setLesseePos] = useState("");
  const [lesseePhone, setLesseePhone] = useState("");
  const [lesseeEmail, setLesseeEmail] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [careFreq, setCareFreq] = useState(DEFAULT_CONTRACT_CARE_FREQ);
  const [careDays, setCareDays] = useState(DEFAULT_CONTRACT_CARE_DAYS);
  const [paymentCycle, setPaymentCycle] = useState(
    DEFAULT_CONTRACT_PAYMENT_CYCLE
  );
  const [livePreviewHtml, setLivePreviewHtml] = useState("");

  const availableOrders = useMemo(
    () =>
      rentalOrders.filter(
        (order) => !contracts.some((c) => c.rental_order === order.id)
      ),
    [rentalOrders, contracts]
  );

  const openCreateModal = () => {
    const firstOrder = availableOrders[0];
    const codeSuffix = String(contracts.length + 1).padStart(3, "0");
    const year = new Date().getFullYear();
    setContractCode(`${codeSuffix}/${year}/${DEFAULT_CONTRACT_CODE_SUFFIX}`);
    if (firstOrder) {
      applyOrderDefaults(firstOrder.id);
    } else {
      setSelectedOrderId("");
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate(new Date().toISOString().slice(0, 10));
      setTotalValue("0");
      setDepositAmount("0");
    }
    setIsCreateOpen(true);
  };

  const applyOrderDefaults = (orderId: string) => {
    setSelectedOrderId(orderId);
    const order = rentalOrders.find((o) => o.id === orderId);
    if (!order) return;

    setStartDate(order.start_date);
    setEndDate(order.end_date);
    setTotalValue(String(Math.round(Number(order.total_rental_amount || 0))));

    // Auto-calculate 20% deposit from plant sale_price * quantity if order deposit is 0
    const orderDeposit = Number(order.deposit_amount || 0);
    if (orderDeposit > 0) {
      setDepositAmount(String(Math.round(orderDeposit)));
    } else {
      const retailSum = (order.details ?? []).reduce((sum, item) => {
        const salePrice = Number(item.plant_detail_info?.sale_price ?? 0);
        return sum + salePrice * item.quantity;
      }, 0);
      const computed = Math.round(
        (retailSum * DEFAULT_RENTAL_DEPOSIT_PERCENT) / 100
      );
      setDepositAmount(String(computed));
    }

    setLesseeName(order.recipient_name || "");
    setLesseePhone(order.recipient_phone || "");
    setLesseeEmail(order.user_email || "");
    setLesseeAddress(order.delivery_address || "");
    setDeliveryAddress(order.delivery_address || "");
  };

  // Live merge preview when form fields change
  useEffect(() => {
    if (!isCreateOpen || !activeTemplate) return;
    const timer = setTimeout(async () => {
      try {
        const res = await adminContractsApi.renderPreview({
          template_id: activeTemplate.id,
          rental_order_id: selectedOrderId || undefined,
          contract_code: contractCode,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          total_value: Number(totalValue) || 0,
          deposit_amount: Number(depositAmount) || 0,
          contract_data: {
            lessee_name: lesseeName,
            lessee_address: lesseeAddress,
            lessee_id_or_tax: lesseeIdOrTax,
            lessee_representative: lesseeRep,
            lessee_position: lesseePos,
            lessee_phone: lesseePhone,
            lessee_email: lesseeEmail,
            delivery_address: deliveryAddress,
            care_frequency_per_week: careFreq,
            care_weekdays: careDays,
            payment_cycle_months: paymentCycle,
            deposit_percent: DEFAULT_RENTAL_DEPOSIT_PERCENT,
          },
        });
        setLivePreviewHtml(res.rendered_html);
      } catch {
        // Ignore preview transient errors while typing
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [
    isCreateOpen,
    activeTemplate,
    selectedOrderId,
    contractCode,
    startDate,
    endDate,
    totalValue,
    depositAmount,
    lesseeName,
    lesseeAddress,
    lesseeIdOrTax,
    lesseeRep,
    lesseePos,
    lesseePhone,
    lesseeEmail,
    deliveryAddress,
    careFreq,
    careDays,
    paymentCycle,
  ]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId) return;
    createContract(
      {
        rental_order: selectedOrderId,
        template: activeTemplate?.id,
        contract_code: contractCode.trim(),
        start_date: startDate,
        end_date: endDate,
        total_value: Number(totalValue) || 0,
        deposit_amount: Number(depositAmount) || 0,
        status: ADMIN_CONTRACT_STATUS.DRAFT,
        contract_data: {
          lessee_name: lesseeName.trim(),
          lessee_address: lesseeAddress.trim(),
          lessee_id_or_tax: lesseeIdOrTax.trim(),
          lessee_representative: lesseeRep.trim(),
          lessee_position: lesseePos.trim(),
          lessee_phone: lesseePhone.trim(),
          lessee_email: lesseeEmail.trim(),
          delivery_address: deliveryAddress.trim(),
          care_frequency_per_week: careFreq.trim(),
          care_weekdays: careDays.trim(),
          payment_cycle_months: paymentCycle.trim(),
          deposit_percent: DEFAULT_RENTAL_DEPOSIT_PERCENT,
        },
        terms_and_conditions: livePreviewHtml || undefined,
      },
      {
        onSuccess: () => setIsCreateOpen(false),
      }
    );
  };

  const columns: TableColumn<AdminRentalContract>[] = useMemo(
    () => [
      {
        key: "contract_code",
        header: LABELS.admin.CONTRACTS_COL_CODE,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <div className="space-y-0.5">
            <span className="font-mono text-xs font-bold text-brand block">
              {row.contract_code}
            </span>
            {row.order_code && (
              <span className="text-[11px] text-surface-400 font-mono">
                {row.order_code}
              </span>
            )}
          </div>
        ),
      },
      {
        key: "customer_name",
        header: LABELS.admin.CONTRACTS_COL_CUSTOMER,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <div className="space-y-0.5">
            <p className="font-semibold text-surface-900 text-xs">
              {String(row.contract_data?.lessee_name || row.customer_name || "")}
            </p>
            <p className="text-[11px] text-surface-500 font-mono">
              {String(row.contract_data?.lessee_phone || row.customer_phone || "")}
            </p>
          </div>
        ),
      },
      {
        key: "period",
        header: LABELS.admin.CONTRACTS_COL_PERIOD,
        headerClassName: "whitespace-nowrap",
        render: (row) => (
          <span className="text-xs text-surface-700 whitespace-nowrap">
            {row.start_date} → {row.end_date}
          </span>
        ),
      },
      {
        key: "value",
        header: LABELS.admin.CONTRACTS_COL_VALUE,
        headerClassName: "whitespace-nowrap",
        align: "right",
        render: (row) => (
          <div className="space-y-0.5 text-right">
            <p className="font-bold text-surface-900 text-xs">
              {formatCurrencyVND(Number(row.total_value || 0))}
            </p>
            <p className="text-[11px] text-emerald-700">
              {formatCurrencyVND(Number(row.deposit_amount || 0))}
            </p>
          </div>
        ),
      },
      {
        key: "status",
        header: LABELS.admin.CONTRACTS_COL_STATUS,
        headerClassName: "whitespace-nowrap",
        align: "center",
        render: (row) => {
          const cfg =
            ADMIN_CONTRACT_STATUS_CONFIG[row.status as AdminContractStatus] ?? {
              label: row.status_display || row.status,
              variant: "default" as const,
              dotColor: "bg-surface-400",
            };
          return (
            <div className="flex items-center justify-center gap-2">
              <BadgeCommon
                variant={cfg.variant}
                size="sm"
                dot
                dotColor={cfg.dotColor}
              >
                {cfg.label}
              </BadgeCommon>
            </div>
          );
        },
      },
      {
        key: "actions",
        header: LABELS.admin.CONTRACTS_COL_ACTIONS,
        headerClassName: "whitespace-nowrap",
        align: "right",
        render: (row) => (
          <div className="flex items-center justify-end gap-2">
            <div className="w-32" onClick={(e) => e.stopPropagation()}>
              <SelectCommon
                options={ADMIN_CONTRACT_STATUS_OPTIONS}
                value={row.status}
                onChange={(e) =>
                  updateContractStatus({ id: row.id, status: e.target.value })
                }
                className="h-7 text-[11px]"
              />
            </div>
            <ButtonCommon
              variant="outline"
              size="sm"
              className="h-7 px-2.5 text-xs"
              onClick={(e) => {
                e.stopPropagation();
                setPreviewContract(row);
              }}
            >
              <Eye className="w-3.5 h-3.5" />
              {LABELS.admin.CONTRACTS_ACTION_PREVIEW_PDF}
            </ButtonCommon>
          </div>
        ),
      },
    ],
    [updateContractStatus]
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-surface-900 font-serif flex items-center gap-2">
            <FileText className="w-6 h-6 text-brand" />
            {LABELS.admin.CONTRACTS_MGMT_TITLE}
          </h1>
          <p className="text-xs text-surface-500 mt-1">
            {LABELS.admin.CONTRACTS_MGMT_DESCRIPTION}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <ButtonCommon
            variant="outline"
            size="sm"
            onClick={() => refetch()}
            disabled={isFetching}
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`}
            />
            {LABELS.admin.CONTRACTS_ACTION_REFRESH}
          </ButtonCommon>
          <ButtonCommon
            variant="primary"
            size="sm"
            onClick={openCreateModal}
            disabled={availableOrders.length === 0}
          >
            <Plus className="w-3.5 h-3.5" />
            {LABELS.admin.CONTRACTS_ACTION_CREATE}
          </ButtonCommon>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-surface-100/80">
        {ADMIN_CONTRACT_PAGE_TABS.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <ButtonCommon
              key={tab.key}
              type="button"
              variant="unstyled"
              size="unstyled"
              onClick={() => setActiveTab(tab.key)}
              className={`px-3.5 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap ${
                isActive
                  ? "bg-white text-surface-900 font-semibold shadow-xs"
                  : "text-surface-600 font-medium hover:text-surface-900"
              }`}
            >
              {tab.label}
            </ButtonCommon>
          );
        })}
      </div>

      {/* Tab 1: Contracts List */}
      {activeTab === "contracts" && (
        <div className="bg-white rounded-2xl border border-surface-200/80 shadow-2xs overflow-hidden">
          <TableCommon
            columns={columns}
            data={contracts}
            rowKey="id"
            isLoading={isLoadingContracts}
            emptyTitle={LABELS.admin.CONTRACTS_EMPTY_TITLE}
            emptyDescription={LABELS.admin.CONTRACTS_EMPTY_DESC}
            onRowClick={(row) => setPreviewContract(row)}
          />
        </div>
      )}

      {/* Tab 2: Document Template Editor */}
      {activeTab === "templates" && !isLoadingTemplates && (
        <DocumentTemplateEditorCommon
          contentHtml={tplContent}
          headerText={tplHeader}
          footerText={tplFooter}
          repeatHeaderFooter={tplRepeat}
          onContentChange={setTplContent}
          onHeaderChange={setTplHeader}
          onFooterChange={setTplFooter}
          onRepeatChange={setTplRepeat}
          isSaving={isSavingTemplate}
          groups={CONTRACT_DYNAMIC_FIELD_GROUPS}
          fields={CONTRACT_DYNAMIC_FIELDS}
          onSave={() => {
            if (!activeTemplate) return;
            saveTemplate({
              id: activeTemplate.id,
              payload: {
                content_html: tplContent,
                header_text: tplHeader,
                footer_text: tplFooter,
                repeat_header_footer: tplRepeat,
              },
            });
          }}
        />
      )}

      {/* Create Contract Split-View Modal */}
      <ModalCommon
        open={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        title={LABELS.admin.CONTRACTS_MODAL_CREATE_TITLE}
        className="max-w-6xl w-full"
      >
        <FormCommon
          onSubmit={handleCreateSubmit}
          className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2"
        >
          {/* Left: Dynamic Attributes Form */}
          <div className="space-y-3 max-h-[68vh] overflow-y-auto pr-1">
            <SelectCommon
              label={LABELS.admin.CONTRACTS_FORM_ORDER}
              options={availableOrders.map((o) => ({
                value: o.id,
                label: `${o.order_code} — ${o.recipient_name}`,
              }))}
              value={selectedOrderId}
              onChange={(e) => applyOrderDefaults(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_CODE}
                value={contractCode}
                onChange={(e) => setContractCode(e.target.value)}
                required
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_LESSEE_ID}
                value={lesseeIdOrTax}
                onChange={(e) => setLesseeIdOrTax(e.target.value)}
              />
            </div>

            <TextFieldCommon
              label={LABELS.admin.CONTRACTS_FORM_LESSEE_NAME}
              value={lesseeName}
              onChange={(e) => setLesseeName(e.target.value)}
              required
            />
            <TextFieldCommon
              label={LABELS.admin.CONTRACTS_FORM_LESSEE_ADDRESS}
              value={lesseeAddress}
              onChange={(e) => setLesseeAddress(e.target.value)}
            />
            <TextFieldCommon
              label={LABELS.admin.CONTRACTS_FORM_DELIVERY_ADDR}
              value={deliveryAddress}
              onChange={(e) => setDeliveryAddress(e.target.value)}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_LESSEE_REP}
                value={lesseeRep}
                onChange={(e) => setLesseeRep(e.target.value)}
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_LESSEE_POS}
                value={lesseePos}
                onChange={(e) => setLesseePos(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_LESSEE_PHONE}
                value={lesseePhone}
                onChange={(e) => setLesseePhone(e.target.value)}
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_LESSEE_EMAIL}
                value={lesseeEmail}
                onChange={(e) => setLesseeEmail(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_START_DATE}
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_END_DATE}
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_TOTAL_VALUE}
                type="number"
                value={totalValue}
                onChange={(e) => setTotalValue(e.target.value)}
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_DEPOSIT}
                helperText={LABELS.admin.CONTRACTS_DEPOSIT_NOTE(
                  DEFAULT_RENTAL_DEPOSIT_PERCENT
                )}
                type="number"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_PAYMENT_CYCLE}
                value={paymentCycle}
                onChange={(e) => setPaymentCycle(e.target.value)}
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_CARE_FREQ}
                value={careFreq}
                onChange={(e) => setCareFreq(e.target.value)}
              />
              <TextFieldCommon
                label={LABELS.admin.CONTRACTS_FORM_CARE_DAYS}
                value={careDays}
                onChange={(e) => setCareDays(e.target.value)}
              />
            </div>
          </div>

          {/* Right: Live Contract Preview */}
          <div className="flex flex-col border border-surface-200 rounded-xl bg-surface-50 overflow-hidden max-h-[68vh]">
            <div className="px-4 py-2.5 border-b border-surface-200 bg-white text-xs font-semibold text-surface-800">
              {LABELS.admin.CONTRACTS_LIVE_PREVIEW_TITLE}
            </div>
            <div className="p-5 overflow-y-auto flex-1 bg-white">
              <div
                className="text-xs leading-relaxed"
                dangerouslySetInnerHTML={{ __html: livePreviewHtml }}
              />
            </div>
          </div>

          <div className="lg:col-span-2 flex items-center justify-end gap-2 pt-3 border-t border-surface-100">
            <ButtonCommon
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateOpen(false)}
              disabled={isCreating}
            >
              {LABELS.common.CLOSE}
            </ButtonCommon>
            <ButtonCommon
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isCreating}
              disabled={!selectedOrderId}
            >
              {LABELS.admin.CONTRACTS_ACTION_SAVE}
            </ButtonCommon>
          </div>
        </FormCommon>
      </ModalCommon>

      {/* Print / PDF Preview Modal */}
      <ContractPreviewPrintModal
        contract={previewContract}
        template={activeTemplate}
        open={Boolean(previewContract)}
        onClose={() => setPreviewContract(null)}
      />
    </div>
  );
};
