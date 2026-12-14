import { useState } from "react";
import { NodeSelection } from "@tiptap/pm/state";
import { useEditorState, type Editor } from "@tiptap/react";
import { CirclePlus, Search, Trash2 } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { TextFieldCommon } from "@/components/common/TextFieldCommon";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { FIELD_CONDITION_OPTIONS, FIELD_FORMAT_OPTIONS } from "../../constants/contracts";
import { findField, useContractFields } from "./ContractFieldsContext";

const T = LABELS.documentEditor;
const COMPONENTS_TAB = "components";

interface InsertOption {
  key: string;
  label: string;
  nodeType: "variable" | "component";
}

/** So khớp không phân biệt dấu và chữ hoa: "tien coc" tìm ra "Tiền cọc". */
const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/gi, "d")
    .toLowerCase();

function SelectedFieldSettings({ editor }: { editor: Editor }) {
  const registry = useContractFields();
  const selected = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      const { selection } = current.state;
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== "variable")
        return null;
      const { key, format, condition } = selection.node.attrs;
      return { key: String(key), format: String(format), condition: String(condition) };
    },
  });
  const match = selected ? findField(registry, selected.key) : undefined;
  if (!selected || !match) return null;

  // Chọn lại trường sau khi đổi để bảng cấu hình không bị đóng.
  const update = (attributes: Record<string, string>) => {
    const { from } = editor.state.selection;
    editor.chain().updateAttributes("variable", attributes).setNodeSelection(from).run();
  };

  return (
    <section
      aria-label={T.FIELD_SELECTED}
      className="space-y-3 rounded-lg border border-brand/30 bg-brand-light p-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs text-surface-500">{T.FIELD_SELECTED}</p>
          <p className="text-sm font-semibold text-brand">{match.label}</p>
        </div>
        <ButtonCommon
          variant="ghost"
          size="sm"
          className="h-7 px-1.5 text-red-600"
          aria-label={T.FIELD_REMOVE}
          title={T.FIELD_REMOVE}
          onClick={() => editor.chain().focus().deleteSelection().run()}
        >
          <Trash2 className="h-4 w-4" />
        </ButtonCommon>
      </div>
      <SelectCommon
        label={T.FIELD_FORMAT}
        options={FIELD_FORMAT_OPTIONS[match.field.type]}
        value={selected.format}
        onChange={(event) => update({ format: event.target.value })}
      />
      <SelectCommon
        label={T.FIELD_CONDITION}
        options={FIELD_CONDITION_OPTIONS}
        value={selected.condition}
        onChange={(event) => update({ condition: event.target.value })}
      />
    </section>
  );
}

export function DynamicFieldsPanel({ editor }: { editor: Editor }) {
  const { groups, components } = useContractFields();
  const [activeTab, setActiveTab] = useState("");
  const [search, setSearch] = useState("");

  const tabs: { key: string; label: string; options: InsertOption[] }[] = [
    ...groups.map((group) => ({
      key: group.key,
      label: group.label,
      options: group.fields.map(({ key, label }) => ({
        key,
        label,
        nodeType: "variable" as const,
      })),
    })),
    {
      key: COMPONENTS_TAB,
      label: T.COMPONENTS_TAB,
      options: components.map(({ key, label }) => ({
        key,
        label,
        nodeType: "component" as const,
      })),
    },
  ];
  const currentTab = tabs.find(({ key }) => key === activeTab) ?? tabs[0];
  const query = normalize(search.trim());
  // Khi tìm kiếm, tìm trong mọi nhóm và ghi rõ nhóm của từng trường.
  const options = query
    ? tabs.flatMap((tab) =>
        tab.options
          .map((option) => ({ ...option, label: T.FIELD_LABEL(tab.label, option.label) }))
          .filter((option) => normalize(option.label).includes(query)),
      )
    : currentTab.options;

  // Đang chọn một trường thì chèn ngay sau nó, không ghi đè.
  const insert = ({ key, nodeType }: InsertOption) =>
    editor
      .chain()
      .focus()
      .insertContentAt(editor.state.selection.to, { type: nodeType, attrs: { key } })
      .run();

  return (
    <aside
      aria-label={T.FIELDS_TITLE}
      className="space-y-4 rounded-xl border border-surface-200 bg-white p-4 xl:sticky xl:top-20"
    >
      <div>
        <h2 className="text-sm font-semibold text-surface-900">{T.FIELDS_TITLE}</h2>
        <p className="mt-1 text-xs text-surface-500">{T.FIELDS_HELP}</p>
      </div>
      <SelectedFieldSettings editor={editor} />
      <div className="flex flex-wrap border-b border-surface-200" role="tablist">
        {tabs.map((tab) => (
          <ButtonCommon
            key={tab.key}
            variant="unstyled"
            role="tab"
            aria-selected={tab.key === currentTab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setSearch("");
            }}
            className={cn(
              "-mb-px border-b-2 px-1.5 py-1.5 text-xs font-medium",
              tab.key === currentTab.key && !query
                ? "border-brand text-brand"
                : "border-transparent text-surface-500 hover:text-surface-800",
            )}
          >
            {tab.label}
          </ButtonCommon>
        ))}
      </div>
      <TextFieldCommon
        type="search"
        label={T.FIELDS_SEARCH}
        hideLabel
        placeholder={T.FIELDS_SEARCH}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        rightElement={<Search className="h-4 w-4 text-surface-400" aria-hidden="true" />}
      />
      {options.length ? (
        <ul className="max-h-96 space-y-1 overflow-y-auto">
          {options.map((option) => (
            <li key={option.key}>
              <ButtonCommon
                variant="unstyled"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => insert(option)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-surface-200 px-3 py-2 text-left text-sm text-surface-800 transition-colors hover:border-brand hover:bg-brand-light"
              >
                {option.label}
                <CirclePlus className="h-4 w-4 shrink-0 text-brand" aria-hidden="true" />
              </ButtonCommon>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-center text-xs text-surface-500">{T.FIELDS_EMPTY}</p>
      )}
    </aside>
  );
}
