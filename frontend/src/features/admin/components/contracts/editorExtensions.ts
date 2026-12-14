import { Extension, Node, ReactNodeViewRenderer, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import { ComponentBlock, VariableChip } from "./editorNodeViews";

/** Khớp với MAX_INDENT và INDENT_STEP_PX ở backend (contract_documents.py). */
const MAX_INDENT = 8;
const INDENT_STEP_PX = 32;
const TEXT_BLOCKS = ["paragraph", "heading"];

const dataAttribute = (name: string, defaultValue: string) => ({
  default: defaultValue,
  parseHTML: (element: HTMLElement) => element.getAttribute(`data-${name}`) ?? defaultValue,
  renderHTML: (attributes: Record<string, unknown>) => ({ [`data-${name}`]: attributes[name] }),
});

/** Trường động: một nhãn liền khối nằm trong dòng chữ. */
const VariableNode = Node.create({
  name: "variable",
  group: "inline",
  inline: true,
  atom: true,
  addAttributes() {
    return {
      key: dataAttribute("key", ""),
      format: dataAttribute("format", "default"),
      condition: dataAttribute("condition", "always"),
    };
  },
  parseHTML() {
    return [{ tag: "span[data-contract-variable]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", { ...HTMLAttributes, "data-contract-variable": "" }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(VariableChip, { as: "span" });
  },
});

/** Khối dựng sẵn ở máy chủ: bảng cây thuê, chữ ký. */
const ComponentNode = Node.create({
  name: "component",
  group: "block",
  atom: true,
  addAttributes() {
    return { key: dataAttribute("key", "") };
  },
  parseHTML() {
    return [{ tag: "div[data-contract-component]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", { ...HTMLAttributes, "data-contract-component": "" }];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ComponentBlock);
  },
});

const Indent = Extension.create({
  name: "indent",
  addGlobalAttributes() {
    return [
      {
        types: TEXT_BLOCKS,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => Number(element.getAttribute("data-indent")) || 0,
            renderHTML: ({ indent }) =>
              indent
                ? { "data-indent": indent, style: `margin-left: ${indent * INDENT_STEP_PX}px` }
                : {},
          },
        },
      },
    ];
  },
});

/** Bảng không viền được dùng để chia cột. */
const LayoutTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      borderless: {
        default: false,
        parseHTML: (element) => element.hasAttribute("data-borderless"),
        renderHTML: ({ borderless }) => (borderless ? { "data-borderless": "" } : {}),
      },
    };
  },
});

export const editorExtensions = [
  StarterKit.configure({
    blockquote: false,
    code: false,
    codeBlock: false,
    link: false,
    strike: false,
    heading: { levels: [1, 2, 3] },
  }),
  TextStyle,
  Color,
  FontSize,
  TextAlign.configure({ types: TEXT_BLOCKS }),
  LayoutTable,
  TableRow,
  TableHeader,
  TableCell,
  Indent,
  VariableNode,
  ComponentNode,
];

/** Trong danh sách: đổi cấp mục. Ngoài danh sách: đổi lề đoạn văn. */
export function changeIndent(editor: Editor, step: 1 | -1) {
  if (editor.isActive("listItem")) {
    const chain = editor.chain().focus();
    (step > 0 ? chain.sinkListItem("listItem") : chain.liftListItem("listItem")).run();
    return;
  }
  editor
    .chain()
    .focus()
    .command(({ tr }) => {
      const { from, to } = tr.selection;
      tr.doc.nodesBetween(from, to, (node, position) => {
        if (!TEXT_BLOCKS.includes(node.type.name)) return;
        const indent = Math.min(MAX_INDENT, Math.max(0, Number(node.attrs.indent) + step));
        tr.setNodeAttribute(position, "indent", indent);
      });
      return true;
    })
    .run();
}

export function insertColumns(editor: Editor, count: number) {
  editor
    .chain()
    .focus()
    .insertContent({
      type: "table",
      attrs: { borderless: true },
      content: [
        {
          type: "tableRow",
          content: Array.from({ length: count }, () => ({
            type: "tableCell",
            content: [{ type: "paragraph" }],
          })),
        },
      ],
    })
    .run();
}
