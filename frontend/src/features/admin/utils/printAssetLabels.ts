import { LABELS } from "@/constants/labels";

export interface AssetLabel {
  asset_code: string;
  plant_name: string;
  size?: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/** Link mở khi quét tem; trùng với route công khai `/qr/:assetCode`. */
export const assetQrUrl = (code: string, origin = window.location.origin) =>
  `${origin}/qr/${encodeURIComponent(code)}`;

export const assetQrImage = (code: string, size = 240) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=4&data=${encodeURIComponent(
    assetQrUrl(code),
  )}`;

/** Trang tem in khổ A4: lưới 3 cột, mỗi tem gồm QR, mã cây, tên cây và size. */
export function buildLabelSheet(labels: AssetLabel[]): string {
  const cells = labels
    .map((label) => {
      const name = [label.plant_name, label.size ? `Size ${label.size}` : ""].filter(Boolean).join(" · ");
      return `<div class="label">
  <img src="${assetQrImage(label.asset_code)}" alt="${escapeHtml(label.asset_code)}" />
  <div class="text">
    <div class="code">${escapeHtml(label.asset_code)}</div>
    <div class="name">${escapeHtml(name)}</div>
    <div class="brand">${escapeHtml(LABELS.common.BRAND)}</div>
  </div>
</div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8" />
<title>${escapeHtml(LABELS.adminAssets.PRINT_WINDOW_TITLE)}</title>
<style>
  @page { size: A4; margin: 10mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #1c1917; }
  .sheet { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; }
  .label { display: flex; align-items: center; gap: 3mm; padding: 3mm; height: 36mm;
    border: 0.3mm dashed #a8a29e; border-radius: 2mm; break-inside: avoid; page-break-inside: avoid; }
  .label img { width: 28mm; height: 28mm; flex-shrink: 0; }
  .text { min-width: 0; }
  .code { font-family: ui-monospace, "Cascadia Mono", monospace; font-size: 13pt; font-weight: 700; }
  .name { font-size: 8.5pt; margin-top: 1mm; line-height: 1.25; }
  .brand { font-size: 7pt; margin-top: 1.5mm; color: #2f5d46; font-weight: 600; }
</style></head>
<body><div class="sheet">
${cells}
</div></body></html>`;
}

/**
 * Mở cửa sổ in với các tem; đợi ảnh QR tải xong rồi mới gọi in.
 * Trả về false khi trình duyệt chặn cửa sổ bật lên.
 */
export function printAssetLabels(labels: AssetLabel[]): boolean {
  if (labels.length === 0) return true;
  const win = window.open("", "_blank");
  if (!win) return false;
  win.document.open();
  win.document.write(buildLabelSheet(labels));
  win.document.close();

  const images = Array.from(win.document.images);
  let printed = false;
  const print = () => {
    if (printed) return;
    printed = true;
    win.focus();
    win.print();
  };
  let pending = images.filter((img) => !img.complete).length;
  if (pending === 0) {
    print();
  } else {
    const done = () => {
      pending -= 1;
      if (pending <= 0) print();
    };
    images.forEach((img) => {
      if (!img.complete) {
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      }
    });
    // Mạng chậm thì vẫn in sau một lúc, tem nào chưa có QR sẽ thấy ngay trên bản xem trước.
    win.setTimeout(print, 8000);
  }
  return true;
}
