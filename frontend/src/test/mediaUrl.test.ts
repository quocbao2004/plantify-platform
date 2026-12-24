import { expect, it } from "vitest";
import { mediaUrl } from "@/utils/mediaUrl";

it("ghép host backend cho ảnh upload và giữ nguyên các đường dẫn khác", () => {
  expect(mediaUrl("/media/plants/a.jpg")).toBe("http://localhost:8001/media/plants/a.jpg");
  for (const path of ["/images/home/a.webp", "https://cdn.example/media/a.jpg", "blob:x", "", null, undefined]) {
    expect(mediaUrl(path)).toBe(path);
  }
});
