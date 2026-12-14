import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { LayoutTemplate } from "lucide-react";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { findField, useContractFields } from "./ContractFieldsContext";

export function VariableChip({ node, selected }: ReactNodeViewProps) {
  const registry = useContractFields();
  const label =
    findField(registry, String(node.attrs.key))?.label ?? LABELS.documentEditor.UNKNOWN_FIELD;

  return (
    <NodeViewWrapper
      as="span"
      className={cn(
        "inline-block cursor-pointer select-none rounded-full border px-2 font-sans text-[0.75em] font-medium leading-relaxed",
        selected
          ? "border-brand bg-brand text-white"
          : "border-brand/30 bg-brand/10 text-brand hover:border-brand",
      )}
    >
      {label}
    </NodeViewWrapper>
  );
}

export function ComponentBlock({ node, selected }: ReactNodeViewProps) {
  const { components } = useContractFields();
  const label =
    components.find((item) => item.key === node.attrs.key)?.label ??
    LABELS.documentEditor.UNKNOWN_FIELD;

  return (
    <NodeViewWrapper
      className={cn(
        "my-3 flex cursor-pointer select-none items-center gap-3 rounded-lg border border-dashed bg-brand-light px-4 py-3 font-sans",
        selected ? "border-brand ring-1 ring-brand" : "border-brand/40",
      )}
    >
      <LayoutTemplate className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
      <span>
        <span className="block text-sm font-semibold text-brand">{label}</span>
        <span className="block text-xs text-surface-500">
          {LABELS.documentEditor.COMPONENT_HELP}
        </span>
      </span>
    </NodeViewWrapper>
  );
}
