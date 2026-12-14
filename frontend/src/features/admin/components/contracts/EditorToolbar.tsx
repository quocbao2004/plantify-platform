import { useState, type ReactNode } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ChevronDown,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Table as TableIcon,
  Underline,
  Undo2,
} from "lucide-react";
import { ButtonCommon } from "@/components/common/ButtonCommon";
import { SelectCommon } from "@/components/common/SelectCommon";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import {
  COLUMN_COUNTS,
  DEFAULT_TEXT_COLOR,
  FONT_SIZES,
  HEADING_LEVELS,
  TEXT_COLORS,
} from "../../constants/contracts";
import { changeIndent, insertColumns } from "./editorExtensions";

const T = LABELS.documentEditor;

const STYLE_OPTIONS = [
  { value: "0", label: T.STYLE_NORMAL },
  ...HEADING_LEVELS.map((level) => ({ value: String(level), label: T.STYLE_HEADING(level) })),
];
const FONT_SIZE_OPTIONS = [
  { value: "", label: T.FONT_SIZE_DEFAULT },
  ...FONT_SIZES.map((size) => ({ value: `${size}pt`, label: T.FONT_SIZE_OPTION(size) })),
];
const COLUMN_OPTIONS = [
  { value: "", label: T.COLUMNS },
  ...COLUMN_COUNTS.map((count) => ({ value: String(count), label: T.COLUMNS_OPTION(count) })),
];

interface ToolButtonProps {
  label: string;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
  children: ReactNode;
}

function ToolButton({ label, onClick, active, disabled, children }: ToolButtonProps) {
  return (
    <ButtonCommon
      variant="unstyled"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      // Giữ vùng đang chọn trong trình soạn thảo khi bấm nút.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 min-w-8 items-center justify-center rounded px-1.5 text-surface-700 transition-colors hover:bg-surface-100 [&_svg]:h-4 [&_svg]:w-4",
        active && "bg-brand/10 text-brand",
      )}
    >
      {children}
    </ButtonCommon>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px bg-surface-200" aria-hidden="true" />;

function ColorMenu({ editor, color }: { editor: Editor; color: string }) {
  const [open, setOpen] = useState(false);

  const choose = (value: string) => {
    const chain = editor.chain().focus();
    (value === DEFAULT_TEXT_COLOR ? chain.unsetColor() : chain.setColor(value)).run();
    setOpen(false);
  };

  return (
    <div className="relative">
      <ToolButton label={T.COLOR} active={open} onClick={() => setOpen((value) => !value)}>
        <Baseline style={{ color }} />
        <ChevronDown className="!h-3 !w-3" />
      </ToolButton>
      {open ? (
        <div className="absolute left-0 top-full z-20 mt-1 flex gap-1.5 rounded-lg border border-surface-200 bg-white p-2 shadow-md">
          {TEXT_COLORS.map((option) => (
            <ButtonCommon
              key={option.value}
              variant="unstyled"
              aria-label={option.label}
              title={option.label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(option.value)}
              style={{ backgroundColor: option.value }}
              className={cn(
                "h-6 w-6 rounded-full border border-surface-200",
                color === option.value && "ring-2 ring-brand ring-offset-1",
              )}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function EditorToolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      heading: HEADING_LEVELS.find((level) => current.isActive("heading", { level })) ?? 0,
      fontSize: String(current.getAttributes("textStyle").fontSize ?? ""),
      color: String(current.getAttributes("textStyle").color ?? DEFAULT_TEXT_COLOR),
      bold: current.isActive("bold"),
      italic: current.isActive("italic"),
      underline: current.isActive("underline"),
      left: current.isActive({ textAlign: "left" }),
      center: current.isActive({ textAlign: "center" }),
      right: current.isActive({ textAlign: "right" }),
      bulletList: current.isActive("bulletList"),
      orderedList: current.isActive("orderedList"),
      inTable: current.isActive("table"),
      canUndo: current.can().undo(),
      canRedo: current.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  const changeStyle = (value: string) => {
    const level = HEADING_LEVELS.find((item) => String(item) === value);
    (level ? chain().setHeading({ level }) : chain().setParagraph()).run();
  };

  return (
    <div className="border-b border-surface-200" role="toolbar" aria-label={T.TOOLBAR}>
      <div className="flex flex-wrap items-center gap-0.5 p-2">
        <SelectCommon
          label={T.STYLE}
          hideLabel
          wrapperClassName="!w-28"
          className="h-8 py-1 text-xs"
          options={STYLE_OPTIONS}
          value={String(state.heading)}
          onChange={(event) => changeStyle(event.target.value)}
        />
        <SelectCommon
          label={T.FONT_SIZE}
          hideLabel
          wrapperClassName="!w-32 ml-1"
          className="h-8 py-1 text-xs"
          options={FONT_SIZE_OPTIONS}
          value={FONT_SIZE_OPTIONS.some(({ value }) => value === state.fontSize) ? state.fontSize : ""}
          onChange={({ target: { value } }) =>
            (value ? chain().setFontSize(value) : chain().unsetFontSize()).run()
          }
        />
        <Divider />
        <ToolButton label={T.BOLD} active={state.bold} onClick={() => chain().toggleBold().run()}>
          <Bold />
        </ToolButton>
        <ToolButton
          label={T.ITALIC}
          active={state.italic}
          onClick={() => chain().toggleItalic().run()}
        >
          <Italic />
        </ToolButton>
        <ToolButton
          label={T.UNDERLINE}
          active={state.underline}
          onClick={() => chain().toggleUnderline().run()}
        >
          <Underline />
        </ToolButton>
        <ColorMenu editor={editor} color={state.color} />
        <Divider />
        <ToolButton
          label={T.ALIGN_LEFT}
          active={state.left}
          onClick={() => chain().setTextAlign("left").run()}
        >
          <AlignLeft />
        </ToolButton>
        <ToolButton
          label={T.ALIGN_CENTER}
          active={state.center}
          onClick={() => chain().setTextAlign("center").run()}
        >
          <AlignCenter />
        </ToolButton>
        <ToolButton
          label={T.ALIGN_RIGHT}
          active={state.right}
          onClick={() => chain().setTextAlign("right").run()}
        >
          <AlignRight />
        </ToolButton>
        <Divider />
        <ToolButton
          label={T.BULLET_LIST}
          active={state.bulletList}
          onClick={() => chain().toggleBulletList().run()}
        >
          <List />
        </ToolButton>
        <ToolButton
          label={T.ORDERED_LIST}
          active={state.orderedList}
          onClick={() => chain().toggleOrderedList().run()}
        >
          <ListOrdered />
        </ToolButton>
        <Divider />
        <ToolButton
          label={T.TABLE}
          disabled={state.inTable}
          onClick={() => chain().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        >
          <TableIcon />
        </ToolButton>
        <ToolButton label={T.OUTDENT} onClick={() => changeIndent(editor, -1)}>
          <IndentDecrease />
        </ToolButton>
        <ToolButton label={T.INDENT} onClick={() => changeIndent(editor, 1)}>
          <IndentIncrease />
        </ToolButton>
        <SelectCommon
          label={T.COLUMNS}
          hideLabel
          wrapperClassName="!w-28 ml-1"
          className="h-8 py-1 text-xs"
          options={COLUMN_OPTIONS}
          value=""
          disabled={state.inTable}
          onChange={(event) => insertColumns(editor, Number(event.target.value))}
        />
        <Divider />
        <ToolButton label={T.UNDO} disabled={!state.canUndo} onClick={() => chain().undo().run()}>
          <Undo2 />
        </ToolButton>
        <ToolButton label={T.REDO} disabled={!state.canRedo} onClick={() => chain().redo().run()}>
          <Redo2 />
        </ToolButton>
      </div>
      {state.inTable ? (
        <div className="flex flex-wrap gap-1 border-t border-surface-100 bg-surface-50 px-2 py-1 text-xs">
          <ToolButton label={T.TABLE_ADD_ROW} onClick={() => chain().addRowAfter().run()}>
            {T.TABLE_ADD_ROW}
          </ToolButton>
          <ToolButton label={T.TABLE_DELETE_ROW} onClick={() => chain().deleteRow().run()}>
            {T.TABLE_DELETE_ROW}
          </ToolButton>
          <ToolButton label={T.TABLE_ADD_COLUMN} onClick={() => chain().addColumnAfter().run()}>
            {T.TABLE_ADD_COLUMN}
          </ToolButton>
          <ToolButton label={T.TABLE_DELETE_COLUMN} onClick={() => chain().deleteColumn().run()}>
            {T.TABLE_DELETE_COLUMN}
          </ToolButton>
          <ToolButton label={T.TABLE_DELETE} onClick={() => chain().deleteTable().run()}>
            {T.TABLE_DELETE}
          </ToolButton>
        </div>
      ) : null}
    </div>
  );
}
