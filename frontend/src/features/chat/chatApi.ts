import { env } from "@/config/env";
import { resolveMediaUrl } from "@/features/catalog/api/responseAdapters";

export interface ChatContext {
  mode?: "buy" | "rent";
  placement?: "desk" | "indoor" | "outdoor";
  light?: "LOW_LIGHT" | "MEDIUM_LIGHT" | "BRIGHT_DIRECT";
  care?: "EASY" | "MODERATE" | "DIFFICULT";
  color?: "red" | "pink" | "purple" | "yellow" | "white" | "orange" | "green" | "blue";
  sort?: "price" | "easy";
  budget?: number;
  budget_exclusive?: boolean;
  product_id?: string;
}

export interface ChatProduct {
  id: string;
  variant_id: string;
  name: string;
  image_url: string;
  price_vnd: number;
  mode: "buy" | "rent";
}

export interface ChatResponse {
  reply: string;
  products: ChatProduct[];
  context: ChatContext;
  sources?: { title: string; publisher: string; url: string }[];
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  text: string;
  products?: { id: string; name: string }[];
}

export class ChatRateLimitError extends Error {}

export async function sendChatMessage(
  message: string,
  context: ChatContext,
  history: ChatHistoryTurn[],
  signal: AbortSignal,
): Promise<ChatResponse> {
  const response = await fetch(env.VITE_API_BASE_URL.replace(/\/$/, "") + "/chat/message/", {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ message, context, history }),
    signal,
  });
  if (response.status === 429) {
    throw new ChatRateLimitError("Bạn đã gửi nhiều tin nhắn. Hãy thử lại sau ít phút.");
  }
  if (!response.ok) {
    throw new Error("Chat HTTP error");
  }
  const data: ChatResponse = await response.json();
  return {
    ...data,
    products: data.products.map((product) => ({
      ...product,
      image_url: resolveMediaUrl(product.image_url, env.VITE_API_BASE_URL) ?? "",
    })),
  };
}
