import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ChatWidget } from "@/features/chat/ChatWidget";
import { STORAGE_KEYS } from "@/constants";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
});

it("sends guest requests with structured context and renders plain text and product links", async () => {
  const product = {
    id: "fern", variant_id: "small", name: "Dương xỉ",
    image_url: "/media/fern.webp", price_vnd: 190000, mode: "buy",
  };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({
      reply: "<img src=x onerror=alert(1)>", products: [product], context: { light: "LOW_LIGHT" },
    })))
    .mockResolvedValueOnce(new Response(JSON.stringify({
      reply: "Đây là cây dễ chăm nhất.", products: [], context: {},
      sources: [{ title: "Cách chăm cây", publisher: "University Extension", url: "https://extension.example/care" }],
    })));
  vi.stubGlobal("fetch", fetchMock);
  localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, "user-token");
  render(<MemoryRouter><ChatWidget /></MemoryRouter>);

  fireEvent.click(screen.getByRole("button", { name: "Tư vấn cây" }));
  const input = screen.getByRole("textbox", { name: "Nhập câu hỏi" });
  expect(input).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Cây để bàn ít sáng" }));

  const card = await screen.findByRole("link", { name: /Dương xỉ/ });
  expect(card).toHaveAttribute("href", "/catalog/fern?variant=small");
  expect(card.querySelector("img")).toHaveAttribute("src", "http://localhost:8001/media/fern.webp");
  expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
  expect(document.querySelector("img[src=x]")).toBeNull();
  expect(fetchMock.mock.calls[0][1]).toMatchObject({
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
  });
  expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty("Authorization");
  expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ message: "Cây để bàn ít sáng", context: {}, history: [] });

  fireEvent.change(input, { target: { value: "Cây nào dễ chăm nhất?" } });
  fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
  expect(await screen.findByText("Đây là cây dễ chăm nhất.")).toBeInTheDocument();
  const source = screen.getByRole("link", { name: /Cách chăm cây · University Extension/ });
  expect(source).toHaveAttribute("href", "https://extension.example/care");
  expect(source).toHaveAttribute("rel", "noopener noreferrer");
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
    message: "Cây nào dễ chăm nhất?",
    context: { light: "LOW_LIGHT" },
    history: [
      { role: "user", text: "Cây để bàn ít sáng" },
      { role: "assistant", text: "<img src=x onerror=alert(1)>", products: [{ id: "fern", name: "Dương xỉ" }] },
    ],
  });

  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu lại" }));
  expect(screen.queryByRole("link", { name: /Dương xỉ/ })).toBeNull();
  fireEvent.keyDown(input, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByRole("button", { name: "Tư vấn cây" })).toHaveFocus();
});

it("keeps the draft when the server limits requests", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 429 })));
  render(<MemoryRouter><ChatWidget /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Tư vấn cây" }));
  const input = screen.getByRole("textbox", { name: "Nhập câu hỏi" });
  fireEvent.change(input, { target: { value: "Gợi ý cây để bàn" } });
  fireEvent.click(screen.getByRole("button", { name: "Gửi tin nhắn" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/gửi nhiều tin nhắn/);
  expect(input).toHaveValue("Gợi ý cây để bàn");
});
