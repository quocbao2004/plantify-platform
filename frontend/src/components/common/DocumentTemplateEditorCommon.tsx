import React, { useMemo, useRef, useState } from "react";
import {
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Plus,
  Search,
  Eye,
  Code2,
  Table,
  Save,
} from "lucide-react";
import { LABELS } from "@/constants/labels";
import { cn } from "@/utils/cn";
import { ButtonCommon } from "./ButtonCommon";
import { CheckboxCommon } from "./CheckboxCommon";
import { TextFieldCommon } from "./TextFieldCommon";
import { TextareaCommon } from "./TextareaCommon";

export interface DynamicFieldItem {
  key: string;
  label: string;
  group: string;
}

export interface DynamicFieldGroup {
  key: string;
  label: string;
}

export interface DocumentTemplateEditorCommonProps {
  contentHtml: string;
  headerText: string;
  footerText: string;
  repeatHeaderFooter: boolean;
  onContentChange: (value: string) => void;
  onHeaderChange: (value: string) => void;
  onFooterChange: (value: string) => void;
  onRepeatChange: (value: boolean) => void;
  onSave?: () => void;
  isSaving?: boolean;
  groups: readonly DynamicFieldGroup[];
  fields: readonly DynamicFieldItem[];
}

export const DocumentTemplateEditorCommon: React.FC<
  DocumentTemplateEditorCommonProps
> = ({
  contentHtml,
  headerText,
  footerText,
  repeatHeaderFooter,
  onContentChange,
  onHeaderChange,
  onFooterChange,
  onRepeatChange,
  onSave,
  isSaving = false,
  groups,
  fields,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [activeGroup, setActiveGroup] = useState<string>(groups[0]?.key ?? "");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isPreviewMode, setIsPreviewMode] = useState<boolean>(false);

  const filteredFields = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return fields.filter((field) => {
      const matchGroup = !activeGroup || field.group === activeGroup;
      const matchQuery =
        !q ||
        field.label.toLowerCase().includes(q) ||
        field.key.toLowerCase().includes(q);
      return matchGroup && matchQuery;
    });
  }, [fields, activeGroup, searchQuery]);

  const insertAtCursor = (snippet: string) => {
    if (isPreviewMode) {
      onContentChange(`${contentHtml}\n${snippet}`);
      return;
    }
    const el = textareaRef.current;
    if (!el) {
      onContentChange(`${contentHtml}${snippet}`);
      return;
    }
    const start = el.selectionStart ?? contentHtml.length;
    const end = el.selectionEnd ?? contentHtml.length;
    const nextValue =
      contentHtml.slice(0, start) + snippet + contentHtml.slice(end);
    onContentChange(nextValue);

    requestAnimationFrame(() => {
      el.focus();
      const nextPos = start + snippet.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  };

  const wrapSelection = (openTag: string, closeTag: string) => {
    const el = textareaRef.current;
    if (!el || isPreviewMode) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    const selected = contentHtml.slice(start, end);
    const wrapped = `${openTag}${selected}${closeTag}`;
    const nextValue =
      contentHtml.slice(0, start) + wrapped + contentHtml.slice(end);
    onContentChange(nextValue);
  };

  const previewHtmlWithBadges = useMemo(() => {
    const labelMap = new Map(fields.map((f) => [f.key, f.label]));
    return contentHtml.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
      const label = labelMap.get(key) ?? key;
      return `<span style="display:inline-block;padding:1px 8px;margin:0 2px;border-radius:9999px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:12px;font-family:sans-serif;">${label}</span>`;
    });
  }, [contentHtml, fields]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left Column: Document Content Editor */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-surface-200/80 shadow-2xs p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-surface-800">
              {LABELS.admin.DOC_EDITOR_CONTENT_LABEL}
            </span>

            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg border border-surface-200 bg-surface-50 text-[11px] font-medium text-surface-600">
                {LABELS.admin.DOC_EDITOR_A4_BADGE}
              </span>
              <ButtonCommon
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2.5 text-xs"
                onClick={() => setIsPreviewMode((prev) => !prev)}
              >
                {isPreviewMode ? (
                  <>
                    <Code2 className="w-3.5 h-3.5" />
                    {LABELS.admin.DOC_EDITOR_EDIT_MODE}
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    {LABELS.admin.DOC_EDITOR_PREVIEW_MODE}
                  </>
                )}
              </ButtonCommon>
            </div>
          </div>

          {/* Formatting Toolbar */}
          <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-xl border border-surface-200 bg-surface-50/70">
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => wrapSelection("<strong>", "</strong>")}
            >
              <Bold className="w-3.5 h-3.5" />
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => wrapSelection("<em>", "</em>")}
            >
              <Italic className="w-3.5 h-3.5" />
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => wrapSelection("<u>", "</u>")}
            >
              <Underline className="w-3.5 h-3.5" />
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => insertAtCursor("\n<ul>\n  <li></li>\n</ul>")}
            >
              <List className="w-3.5 h-3.5" />
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => insertAtCursor("\n<ol>\n  <li></li>\n</ol>")}
            >
              <ListOrdered className="w-3.5 h-3.5" />
            </ButtonCommon>
            <ButtonCommon
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              disabled={isPreviewMode}
              onClick={() => insertAtCursor("{{plant_items_table}}")}
            >
              <Table className="w-3.5 h-3.5" />
            </ButtonCommon>
          </div>

          {isPreviewMode ? (
            <div
              className="min-h-[420px] max-h-[560px] overflow-y-auto rounded-xl border border-surface-200 bg-white p-6 text-sm shadow-inner"
              dangerouslySetInnerHTML={{ __html: previewHtmlWithBadges }}
            />
          ) : (
            <TextareaCommon
              ref={textareaRef}
              value={contentHtml}
              onChange={(e) => onContentChange(e.target.value)}
              rows={18}
              className="font-mono text-xs leading-relaxed min-h-[420px]"
            />
          )}

          <p className="text-[11px] text-surface-400">
            {LABELS.admin.DOC_EDITOR_HELPER}
          </p>
        </div>

        {/* Right Column: Dynamic Fields Panel */}
        <div className="bg-white rounded-2xl border border-surface-200/80 shadow-2xs p-4 space-y-3">
          <div>
            <h3 className="text-sm font-bold text-surface-900">
              {LABELS.admin.DOC_EDITOR_DYNAMIC_TITLE}
            </h3>
            <p className="text-[11px] text-surface-500 mt-0.5">
              {LABELS.admin.DOC_EDITOR_DYNAMIC_DESC}
            </p>
          </div>

          {/* Group Tabs */}
          <div className="flex flex-wrap gap-1 border-b border-surface-100 pb-2">
            {groups.map((group) => {
              const isActive = activeGroup === group.key;
              return (
                <ButtonCommon
                  key={group.key}
                  type="button"
                  variant="unstyled"
                  size="unstyled"
                  onClick={() => setActiveGroup(group.key)}
                  className={cn(
                    "px-2.5 py-1 text-xs rounded-lg transition-colors",
                    isActive
                      ? "bg-brand/10 text-brand font-semibold"
                      : "text-surface-600 hover:bg-surface-100"
                  )}
                >
                  {group.label}
                </ButtonCommon>
              );
            })}
          </div>

          {/* Search */}
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-surface-400">
              <Search className="w-3.5 h-3.5" />
            </div>
            <TextFieldCommon
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={LABELS.admin.DOC_EDITOR_SEARCH_PLACEHOLDER}
              className="pl-8 h-8 text-xs"
            />
          </div>

          {/* Field Chips */}
          <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
            {filteredFields.map((field) => (
              <ButtonCommon
                key={field.key}
                type="button"
                variant="unstyled"
                size="unstyled"
                onClick={() => insertAtCursor(`{{${field.key}}}`)}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left text-xs text-surface-800 hover:bg-emerald-50/70 hover:text-brand-dark border border-transparent hover:border-emerald-200/70 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Plus className="w-3.5 h-3.5 text-surface-400 shrink-0" />
                  <span className="truncate font-medium">{field.label}</span>
                </span>
                <span className="text-[10px] font-mono text-surface-400 shrink-0">
                  {`{{${field.key}}}`}
                </span>
              </ButtonCommon>
            ))}
          </div>
        </div>
      </div>

      {/* Header & Footer Settings */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-surface-200/80 shadow-2xs p-4 space-y-3">
          <TextFieldCommon
            label={LABELS.admin.DOC_EDITOR_HEADER_LABEL}
            value={headerText}
            onChange={(e) => onHeaderChange(e.target.value)}
            className="text-xs"
          />
          <CheckboxCommon
            label={LABELS.admin.DOC_EDITOR_REPEAT_LABEL}
            checked={repeatHeaderFooter}
            onChange={(e) => onRepeatChange(e.target.checked)}
            className="text-xs text-surface-600"
          />
        </div>

        <div className="bg-white rounded-2xl border border-surface-200/80 shadow-2xs p-4 space-y-3">
          <TextFieldCommon
            label={LABELS.admin.DOC_EDITOR_FOOTER_LABEL}
            value={footerText}
            onChange={(e) => onFooterChange(e.target.value)}
            className="text-xs"
          />
          <div className="flex items-center justify-between gap-3">
            <CheckboxCommon
              label={LABELS.admin.DOC_EDITOR_REPEAT_LABEL}
              checked={repeatHeaderFooter}
              onChange={(e) => onRepeatChange(e.target.checked)}
              className="text-xs text-surface-600"
            />
            {onSave && (
              <ButtonCommon
                type="button"
                variant="primary"
                size="sm"
                isLoading={isSaving}
                onClick={onSave}
              >
                <Save className="w-3.5 h-3.5" />
                {LABELS.admin.DOC_EDITOR_SAVE_TEMPLATE}
              </ButtonCommon>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
