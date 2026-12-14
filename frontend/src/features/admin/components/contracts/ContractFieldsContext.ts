import { createContext, useContext } from "react";
import { LABELS } from "@/constants/labels";
import type { ContractField, ContractFieldRegistry } from "../../types";

const EMPTY_REGISTRY: ContractFieldRegistry = { groups: [], components: [] };

export const ContractFieldsContext = createContext<ContractFieldRegistry>(EMPTY_REGISTRY);

export const useContractFields = () => useContext(ContractFieldsContext);

export function findField(
  registry: ContractFieldRegistry,
  key: string,
): { field: ContractField; label: string } | undefined {
  for (const group of registry.groups) {
    const field = group.fields.find((item) => item.key === key);
    if (field)
      return { field, label: LABELS.documentEditor.FIELD_LABEL(group.label, field.label) };
  }
  return undefined;
}
