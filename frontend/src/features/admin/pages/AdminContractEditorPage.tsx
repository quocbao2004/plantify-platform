import { useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { MESSAGES } from "@/constants/messages";
import { notify } from "@/services/notifications";
import { formatNumberWithDots, parseNumberFromDots } from "@/utils";
import { ConfirmActionModal } from "../components/contracts/ConfirmActionModal";
import { ContractPreviewModal } from "../components/contracts/ContractPreviewModal";
import { DocumentEditor } from "../components/contracts/DocumentEditor";
import { LoadState } from "../components/contracts/LoadState";
import { PageRegionCards } from "../components/contracts/PageRegionCards";
import { EMPTY_DOCUMENT, EMPTY_LESSEE, LESSEE_FIELDS } from "../constants/contracts";
import {
  contractTemplateQuery,
  useAdminContract,
  useContractableOrders,
  useContractFieldRegistry,
  useContractTemplates,
  usePreviewContract,
  useSaveContract,
} from "../hooks/useAdminContracts";
import type {
  ContractFieldRegistry,
  ContractTemplate,
  LesseeInfo,
  PageRegions,
  RentalContract,
} from "../types";

const T = LABELS.contracts;
const FORM_ID = "contract-form";

interface ContractFormValues extends PageRegions {
  rental_order: string;
  contract_code: string;
  signed_date: string;
  start_date: string;
  end_date: string;
  total_value: string;
  deposit_amount: string;
  lessee_info: LesseeInfo;
}

/** API trả "3600000.00"; ô nhập dùng "3.600.000". */
const toMoneyInput = (value: string) => formatNumberWithDots(Math.round(Number(value) || 0));
const toMoneyPayload = (value: string) => String(parseNumberFromDots(value));

const pickRegions = (source?: PageRegions): PageRegions => ({
  header: source?.header ?? null,
  footer: source?.footer ?? null,
  repeat_header: source?.repeat_header ?? true,
  repeat_footer: source?.repeat_footer ?? true,
});

function toFormValues(contract?: RentalContract, template?: ContractTemplate): ContractFormValues {
  return {
    ...pickRegions(contract ?? template),
    rental_order: contract?.rental_order ?? "",
    contract_code: contract?.contract_code ?? "",
    signed_date: contract?.signed_date ?? "",
    start_date: contract?.start_date ?? "",
    end_date: contract?.end_date ?? "",
    total_value: contract ? toMoneyInput(contract.total_value) : "",
    deposit_amount: contract ? toMoneyInput(contract.deposit_amount) : "",
    lessee_info: { ...EMPTY_LESSEE, ...contract?.lessee_info },
  };
}

interface ContractFormProps {
  contract?: RentalContract;
  template?: ContractTemplate;
  registry: ContractFieldRegistry;
}

function ContractForm({ contract, template, registry }: ContractFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [values, setValues] = useState(() => toFormValues(contract, template));
  // Nội dung đang soạn nằm ngoài state để cả trang không vẽ lại theo từng phím gõ.
  const contentRef = useRef<JSONContent>(contract?.content ?? template?.content ?? EMPTY_DOCUMENT);
  const isContentEdited = useRef(Boolean(contract));
  const [editorKey, setEditorKey] = useState(0);
  const [templateId, setTemplateId] = useState(template?.id ?? "");
  const [replacementId, setReplacementId] = useState<string>();

  const { data: orders = [], isSuccess: ordersLoaded } = useContractableOrders(!contract);
  const { data: templates = [] } = useContractTemplates("CONTRACT");
  const saveContract = useSaveContract(contract?.id);
  const preview = usePreviewContract();

  const update = (changes: Partial<ContractFormValues>) =>
    setValues((current) => ({ ...current, ...changes }));

  const selectOrder = (orderId: string) => {
    const order = orders.find(({ id }) => id === orderId);
    update({
      rental_order: orderId,
      ...(order && {
        start_date: order.start_date,
        end_date: order.end_date,
        total_value: toMoneyInput(order.total_rental_amount),
        deposit_amount: toMoneyInput(order.deposit_amount),
        lessee_info: {
          ...EMPTY_LESSEE,
          name: order.recipient_name,
          phone: order.recipient_phone,
          email: order.user_email,
          address: order.delivery_address,
          ...order.lessee_info,
        },
      }),
    });
  };

  const applyTemplate = async (id: string) => {
    setReplacementId(undefined);
    try {
      const next = await queryClient.fetchQuery(contractTemplateQuery(id));
      contentRef.current = next.content;
      isContentEdited.current = false;
      setTemplateId(id);
      setEditorKey((key) => key + 1);
      update(pickRegions(next));
    } catch {
      notify.error(MESSAGES.CONTRACT_TEMPLATE_LOAD_ERROR);
    }
  };

  const selectTemplate = (id: string) => {
    if (!id) return;
    if (isContentEdited.current) setReplacementId(id);
    else void applyTemplate(id);
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveContract.mutate(
      {
        ...values,
        contract_code: values.contract_code.trim(),
        signed_date: values.signed_date || null,
        total_value: toMoneyPayload(values.total_value),
        deposit_amount: toMoneyPayload(values.deposit_amount),
        content: contentRef.current,
      },
      { onSuccess: () => navigate("/admin/contracts") },
    );
  };

  const showPreview = () =>
    preview.mutate({
      ...values,
      rental_order: values.rental_order || null,
      signed_date: values.signed_date || null,
      start_date: values.start_date || null,
      end_date: values.end_date || null,
      total_value: values.total_value ? toMoneyPayload(values.total_value) : null,
      deposit_amount: values.deposit_amount ? toMoneyPayload(values.deposit_amount) : null,
      content: contentRef.current,
    });

  const orderOptions = contract
    ? [
        {
          value: contract.rental_order,
          label: T.ORDER_OPTION(contract.order_code, contract.customer_name),
        },
      ]
    : [
        { value: "", label: T.ORDER_PLACEHOLDER },
        ...orders.map((order) => ({
          value: order.id,
          label: T.ORDER_OPTION(order.order_code, order.recipient_name),
        })),
      ];
  const orderHelp = contract
    ? undefined
    : ordersLoaded && orders.length === 0
      ? T.ORDER_EMPTY
      : T.ORDER_HELP;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ButtonCommon
            variant="ghost"
            className="px-2"
            aria-label={T.BACK}
            title={T.BACK}
            onClick={() => navigate("/admin/contracts")}
          >
            <ArrowLeft className="h-4 w-4" />
          </ButtonCommon>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">
            {contract ? T.EDIT_TITLE(contract.contract_code) : T.CREATE_TITLE}
          </h1>
        </div>
        <div className="flex gap-2">
          <ButtonCommon variant="outline" isLoading={preview.isPending} onClick={showPreview}>
            <Eye className="h-4 w-4" aria-hidden="true" />
            {T.PREVIEW}
          </ButtonCommon>
          <ButtonCommon type="submit" form={FORM_ID} isLoading={saveContract.isPending}>
            {T.SAVE}
          </ButtonCommon>
        </div>
      </div>

      <form
        id={FORM_ID}
        onSubmit={save}
        className="space-y-4 rounded-xl border border-surface-200 bg-white p-4"
      >
        <h2 className="text-sm font-semibold text-surface-900">{T.INFO_TITLE}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <SelectCommon
            label={T.ORDER}
            required
            disabled={Boolean(contract)}
            options={orderOptions}
            value={values.rental_order}
            onChange={(event) => selectOrder(event.target.value)}
            helperText={orderHelp}
          />
          <SelectCommon
            label={T.TEMPLATE}
            options={[
              { value: "", label: T.TEMPLATE_PLACEHOLDER },
              ...templates.map(({ id, name }) => ({ value: id, label: name })),
            ]}
            value={templateId}
            onChange={(event) => selectTemplate(event.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextFieldCommon
            label={T.CODE}
            placeholder={T.CODE_PLACEHOLDER}
            maxLength={50}
            value={values.contract_code}
            onChange={(event) => update({ contract_code: event.target.value })}
          />
          <TextFieldCommon
            type="date"
            label={T.START_DATE}
            required
            value={values.start_date}
            onChange={(event) => update({ start_date: event.target.value })}
          />
          <TextFieldCommon
            type="date"
            label={T.END_DATE}
            required
            min={values.start_date || undefined}
            value={values.end_date}
            onChange={(event) => update({ end_date: event.target.value })}
          />
          <TextFieldCommon
            type="date"
            label={T.SIGN_DATE}
            value={values.signed_date}
            onChange={(event) => update({ signed_date: event.target.value })}
          />
          <TextFieldCommon
            label={T.TOTAL_VALUE}
            required
            inputMode="numeric"
            value={values.total_value}
            onChange={(event) => update({ total_value: formatNumberWithDots(event.target.value) })}
          />
          <TextFieldCommon
            label={T.DEPOSIT}
            required
            inputMode="numeric"
            value={values.deposit_amount}
            onChange={(event) =>
              update({ deposit_amount: formatNumberWithDots(event.target.value) })
            }
          />
        </div>
        <h3 className="border-t border-surface-100 pt-4 text-sm font-semibold text-surface-900">
          {T.LESSEE_TITLE}
        </h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {LESSEE_FIELDS.map(({ name, label, maxLength }) => (
            <TextFieldCommon
              key={name}
              label={label}
              maxLength={maxLength}
              wrapperClassName={name === "address" ? "sm:col-span-2" : undefined}
              value={values.lessee_info[name]}
              onChange={(event) =>
                update({ lessee_info: { ...values.lessee_info, [name]: event.target.value } })
              }
            />
          ))}
        </div>
      </form>

      <DocumentEditor
        key={editorKey}
        initialContent={contentRef.current}
        registry={registry}
        onChange={(content) => {
          contentRef.current = content;
          isContentEdited.current = true;
        }}
      />
      <PageRegionCards value={values} onChange={update} />

      <ContractPreviewModal
        open={Boolean(preview.data)}
        contractDocument={preview.data}
        onClose={preview.reset}
      />
      {replacementId ? (
        <ConfirmActionModal
          open
          title={T.REPLACE_TITLE}
          text={T.REPLACE_TEXT}
          confirmLabel={T.REPLACE_CONFIRM}
          onConfirm={() => void applyTemplate(replacementId)}
          onClose={() => setReplacementId(undefined)}
        />
      ) : null}
    </div>
  );
}

export function AdminContractEditorPage() {
  const { contractId } = useParams();
  const navigate = useNavigate();
  const registryQuery = useContractFieldRegistry();
  const contractQuery = useAdminContract(contractId);
  const templatesQuery = useContractTemplates("CONTRACT");
  const defaultTemplateId = contractId
    ? undefined
    : templatesQuery.data?.find(({ is_default }) => is_default)?.id;
  const defaultTemplateQuery = useQuery(contractTemplateQuery(defaultTemplateId));

  const neededQueries = [
    registryQuery,
    contractId ? contractQuery : templatesQuery,
    ...(defaultTemplateId ? [defaultTemplateQuery] : []),
  ];
  if (!registryQuery.data || neededQueries.some(({ data }) => !data)) {
    return (
      <LoadState
        isError={neededQueries.some(({ isError }) => isError)}
        onRetry={() =>
          neededQueries.filter(({ isError }) => isError).forEach(({ refetch }) => void refetch())
        }
      />
    );
  }
  if (contractQuery.data && contractQuery.data.status !== "DRAFT") {
    return (
      <div className="space-y-4 rounded-xl border border-surface-200 bg-white p-12 text-center">
        <p className="text-sm text-surface-600">{T.LOCKED}</p>
        <ButtonCommon variant="outline" onClick={() => navigate("/admin/contracts")}>
          {T.BACK}
        </ButtonCommon>
      </div>
    );
  }
  return (
    <ContractForm
      key={contractId ?? "new"}
      contract={contractQuery.data}
      template={defaultTemplateQuery.data}
      registry={registryQuery.data}
    />
  );
}
