import { env } from "@/config/env";

/**
 * API lưu ảnh upload dạng "/media/..." để dữ liệu không phụ thuộc host của môi trường.
 * Khi hiển thị thì ghép với host backend; các đường dẫn khác giữ nguyên.
 */
export function mediaUrl<T extends string | null | undefined>(path: T): T | string {
  return path?.startsWith("/media/") ? new URL(path, env.VITE_API_BASE_URL).href : path;
}
