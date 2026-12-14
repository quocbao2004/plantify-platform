// 3 số đầu: mã tỉnh 001-096, hoặc mã quốc gia (không bắt đầu bằng 0) nếu khai sinh ở nước ngoài.
const CITIZEN_ID_PATTERN = /^(?:0(?:0[1-9]|[1-8]\d|9[0-6])|[1-9]\d{2})(\d)(\d{2})\d{6}$/;

/** Kiểm tra cấu trúc số CCCD, khớp với máy chủ. Không xác nhận được số có thật hay không. */
export function isValidCitizenId(value: string, now = new Date()): boolean {
  const match = CITIZEN_ID_PATTERN.exec(value);
  if (!match) return false;
  // Số thứ 4 gộp thế kỷ và giới tính: 0-1 là 19xx, 2-3 là 20xx, ...
  const birthYear = 1900 + Math.floor(Number(match[1]) / 2) * 100 + Number(match[2]);
  return birthYear <= now.getFullYear();
}
