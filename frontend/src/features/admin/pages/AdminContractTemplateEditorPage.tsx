import { useRef, useState, type FormEvent } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { CheckboxCommon } from "@/components/common/CheckboxCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { DocumentEditor } from "../components/contracts/DocumentEditor";
import { LoadState } from "../components/contracts/LoadState";
import { PageRegionCards } from "../components/contracts/PageRegionCards";
import { EMPTY_DOCUMENT, isTemplateKind, TEMPLATE_KIND_LABELS } from "../constants/contracts";
import {
  contractTemplateQuery,
  useContractFieldRegistry,
  useSaveContractTemplate,
} from "../hooks/useAdminContracts";
import type {
  ContractFieldRegistry,
  ContractTemplate,
  ContractTemplateKind,
  PageRegions,
} from "../types";

const T = LABELS.contractTemplates;
const FORM_ID = "contract-template-form";

interface TemplateFormProps {
  template?: ContractTemplate;
  kind: ContractTemplateKind;
  registry: ContractFieldRegistry;
}

function TemplateForm({ template, kind, registry }: TemplateFormProps) {
  const navigate = useNavigate();
  const [name, setName] = useState(template?.name ?? "");
  const [isDefault, setIsDefault] = useState(template?.is_default ?? false);
  const [regions, setRegions] = useState<PageRegions>({
    header: template?.header ?? null,
    footer: template?.footer ?? null,
    repeat_header: template?.repeat_header ?? true,
    repeat_footer: template?.repeat_footer ?? true,
  });
  const contentRef = useRef<JSONContent>(template?.content ?? EMPTY_DOCUMENT);
  const saveTemplate = useSaveContractTemplate(template?.id);
  const kindLabel = TEMPLATE_KIND_LABELS[kind];
  const listPath = `/admin/contracts/templates?kind=${kind}`;

  const save = (event: FormEvent) => {
    event.preventDefault();
    saveTemplate.mutate(
      { ...regions, name: name.trim(), kind, is_default: isDefault, content: contentRef.current },
      { onSuccess: () => navigate(listPath) },
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ButtonCommon
            variant="ghost"
            className="px-2"
            aria-label={T.BACK_TO_LIST}
            title={T.BACK_TO_LIST}
            onClick={() => navigate(listPath)}
          >
            <ArrowLeft className="h-4 w-4" />
          </ButtonCommon>
          <h1 className="font-serif text-2xl font-bold tracking-tight text-surface-900">
            {template ? T.EDIT_TITLE(kindLabel) : T.CREATE_TITLE(kindLabel)}
          </h1>
        </div>
        <ButtonCommon type="submit" form={FORM_ID} isLoading={saveTemplate.isPending}>
          {T.SAVE}
        </ButtonCommon>
      </div>

      <form
        id={FORM_ID}
        onSubmit={save}
        className="space-y-3 rounded-xl border border-surface-200 bg-white p-4"
      >
        <TextFieldCommon
          label={T.NAME}
          required
          pattern=".*\S.*"
          maxLength={255}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <CheckboxCommon
          label={T.SET_DEFAULT}
          checked={isDefault}
          // Luôn phải có một mẫu mặc định: muốn đổi thì chọn mẫu khác.
          disabled={template?.is_default}
          onChange={(event) => setIsDefault(event.target.checked)}
        />
      </form>

      <DocumentEditor
        initialContent={contentRef.current}
        registry={registry}
        onChange={(content) => {
          contentRef.current = content;
        }}
      />
      {kind === "CONTRACT" ? (
        <PageRegionCards
          value={regions}
          onChange={(changes) => setRegions((current) => ({ ...current, ...changes }))}
        />
      ) : null}
    </div>
  );
}

export function AdminContractTemplateEditorPage() {
  const { templateId } = useParams();
  const [searchParams] = useSearchParams();
  const kindParam = searchParams.get("kind");
  const registryQuery = useContractFieldRegistry();
  const templateQuery = useQuery(contractTemplateQuery(templateId));

  const neededQueries = templateId ? [registryQuery, templateQuery] : [registryQuery];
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
  return (
    <TemplateForm
      key={templateId ?? "new"}
      template={templateQuery.data}
      kind={templateQuery.data?.kind ?? (isTemplateKind(kindParam) ? kindParam : "CONTRACT")}
      registry={registryQuery.data}
    />
  );
}
