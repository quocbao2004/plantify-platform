import { useState } from "react";
import { EditorContent, useEditor, type JSONContent } from "@tiptap/react";
import { Ruler } from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import type { ContractFieldRegistry } from "../../types";
import { ContractFieldsContext } from "./ContractFieldsContext";
import { DynamicFieldsPanel } from "./DynamicFieldsPanel";
import { EditorToolbar } from "./EditorToolbar";
import { editorExtensions } from "./editorExtensions";

const T = LABELS.documentEditor;

interface DocumentEditorProps {
  /** Nội dung lúc mở. Đổi `key` để nạp nội dung khác. */
  initialContent: JSONContent;
  registry: ContractFieldRegistry;
  onChange: (content: JSONContent) => void;
}

export function DocumentEditor({ initialContent, registry, onChange }: DocumentEditorProps) {
  const [showMargins, setShowMargins] = useState(false);
  const editor = useEditor({
    extensions: editorExtensions,
    content: initialContent,
    editorProps: {
      attributes: {
        class: "contract-document",
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": T.CONTENT,
      },
    },
    onUpdate: ({ editor: current }) => onChange(current.getJSON()),
  });

  return (
    <ContractFieldsContext.Provider value={registry}>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_344px]">
        <section className="rounded-xl border border-surface-200 bg-white p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-surface-900">
              {T.CONTENT}{" "}
              <span className="text-red-600" aria-hidden="true">
                *
              </span>
            </h2>
            <ButtonCommon
              variant="outline"
              size="sm"
              aria-pressed={showMargins}
              className={cn(showMargins && "border-brand bg-brand/10 text-brand")}
              onClick={() => setShowMargins((value) => !value)}
            >
              <Ruler className="h-3.5 w-3.5" aria-hidden="true" />
              {T.A4_MARGINS}
            </ButtonCommon>
          </div>
          <div className="rounded-lg border border-brand/60 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
            <EditorToolbar editor={editor} />
            <div className={cn("contract-editor-area", showMargins && "contract-editor-a4")}>
              <EditorContent editor={editor} />
            </div>
          </div>
          <p className="mt-2 text-xs text-surface-500">{T.HELP}</p>
        </section>
        <DynamicFieldsPanel editor={editor} />
      </div>
    </ContractFieldsContext.Provider>
  );
}
