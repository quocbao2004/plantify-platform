import type { ContractDocument } from "../../types";

/** Kiểu chữ khớp với .contract-document trong styles/common.css. */
const PRINT_STYLES = `
@page { size: A4; margin: 20mm 18mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: "Times New Roman", Times, serif; font-size: 13pt; line-height: 1.35; color: #18181b; }
p { margin: 0 0 6px; }
p, h1, h2, h3 { white-space: pre-wrap; }
h1 { margin: 10px 0; font-size: 16pt; }
h2 { margin: 10px 0 8px; font-size: 14pt; }
h3 { margin: 10px 0 6px; font-size: 13pt; }
h1, h2, h3 { break-after: avoid; }
ul, ol { margin: 0 0 6px; padding-left: 28px; }
hr { margin: 12px 0; border: 0; border-top: 1px solid #a1a1aa; }
table { width: 100%; border-collapse: collapse; }
td, th { vertical-align: top; text-align: left; }
tr { break-inside: avoid; }
.page > * > tr { break-inside: auto; }
.page > * > tr > td { padding: 0; }
.grid, .columns { margin: 8px 0; table-layout: fixed; }
.grid td, .grid th { padding: 4px 6px; border: 1px solid #52525b; }
.grid th { background: #f4f4f5; }
.columns td { padding: 4px 8px; }
.plants { table-layout: auto; font-size: 10pt; }
.center { text-align: center; }
.right { text-align: right; }
.signatures { margin-top: 24px; }
.signatures td { height: 130px; text-align: center; }
.region { font-size: 10pt; color: #52525b; }
.header { padding-bottom: 8px; }
.footer { padding-top: 8px; }
@media screen {
  html { background: #e4e4e7; }
  body { width: 210mm; min-height: 297mm; margin: 16px auto; padding: 20mm 18mm; background: #fff; box-shadow: 0 1px 4px rgb(0 0 0 / 0.2); }
}
`;

const region = (kind: "header" | "footer", html: string) =>
  html ? `<div class="region ${kind}">${html}</div>` : "";

/**
 * Ghép trang in. `thead` và `tfoot` được trình duyệt lặp lại trên mọi trang giấy, nên
 * đầu trang/chân trang cần lặp sẽ nằm ở đó. HTML đã được máy chủ lọc và mã hóa ký tự.
 */
export function buildContractPage(contract: ContractDocument): string {
  const header = region("header", contract.header_html);
  const footer = region("footer", contract.footer_html);
  const repeatHeader = header && contract.repeat_header;
  const repeatFooter = footer && contract.repeat_footer;

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Hợp đồng</title><style>${PRINT_STYLES}</style></head><body>
${repeatHeader ? "" : header}
<table class="page">
${repeatHeader ? `<thead><tr><td>${header}</td></tr></thead>` : ""}
${repeatFooter ? `<tfoot><tr><td>${footer}</td></tr></tfoot>` : ""}
<tbody><tr><td>${contract.body_html}</td></tr></tbody>
</table>
${repeatFooter ? "" : footer}
</body></html>`;
}
