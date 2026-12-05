import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, MessageCircle, Send, Sprout, X } from "lucide-react";
import { LinkCommon } from "@/components/common/LinkCommon";
import { formatCurrencyVND } from "@/utils";
import {
  ChatRateLimitError, sendChatMessage, type ChatContext, type ChatHistoryTurn, type ChatProduct, type ChatResponse,
} from "./chatApi";
import "./chat.css";

const SUGGESTIONS = ["Cây để bàn ít sáng", "Cây dễ chăm dưới 300k", "Gợi ý cây cho thuê"];
const MAX_MESSAGE_LENGTH = 500;
const HISTORY_TURNS = 6;

interface Turn {
  id: number;
  question: string;
  answer?: ChatResponse;
}

function toHistory(turns: Turn[]): ChatHistoryTurn[] {
  return turns.filter((turn) => turn.answer).slice(-HISTORY_TURNS).flatMap((turn) => [
    { role: "user" as const, text: turn.question },
    {
      role: "assistant" as const,
      text: turn.answer!.reply.slice(0, 2000),
      products: turn.answer!.products.slice(0, 4).map((product) => ({ id: product.id, name: product.name.slice(0, 200) })),
    },
  ]);
}

function ChatProductCard({ product, onOpen }: { product: ChatProduct; onOpen: () => void }) {
  const detailPath = "/catalog/" + encodeURIComponent(product.id)
    + "?variant=" + encodeURIComponent(product.variant_id);
  return (
    <li>
      <LinkCommon className="plant-chat__product" to={detailPath} onClick={onOpen}>
        {product.image_url ? (
          <img src={product.image_url} alt="" width={52} height={52} loading="lazy" referrerPolicy="no-referrer" />
        ) : (
          <span className="plant-chat__product-placeholder"><Sprout size={22} aria-hidden="true" /></span>
        )}
        <span>
          <strong>{product.name}</strong>
          <small>{formatCurrencyVND(product.price_vnd)}{product.mode === "rent" && "/tháng"}</small>
        </span>
        <ArrowUpRight size={16} aria-hidden="true" />
      </LinkCommon>
    </li>
  );
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const context = useRef<ChatContext>({});
  const request = useRef<AbortController | null>(null);
  const nextId = useRef(0);
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();
  const hintId = useId();

  useEffect(() => () => {
    const activeRequest = request.current;
    request.current = null;
    activeRequest?.abort();
  }, []);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [open, turns, error]);

  function close() {
    setOpen(false);
    launcher.current?.focus();
  }

  function reset() {
    const activeRequest = request.current;
    request.current = null;
    activeRequest?.abort();
    context.current = {};
    setTurns([]);
    setDraft("");
    setError("");
    setPending(false);
    input.current?.focus();
  }

  async function send(value: string) {
    const question = value.trim();
    if (!question || question.length > MAX_MESSAGE_LENGTH || request.current) return;

    const controller = new AbortController();
    const id = ++nextId.current;
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    request.current = controller;
    setDraft("");
    setError("");
    setPending(true);
    const history = toHistory(turns);
    setTurns((current) => [...current.slice(-29), { id, question }]);
    try {
      const answer = await sendChatMessage(question, context.current, history, controller.signal);
      if (request.current !== controller) return;
      context.current = answer.context;
      setTurns((current) => [...current.slice(0, -1), { id, question, answer }]);
    } catch (cause) {
      if (request.current !== controller) return;
      setTurns((current) => current.filter((turn) => turn.id !== id));
      setDraft((current) => current || question);
      setError(cause instanceof ChatRateLimitError ? cause.message : "Chưa gửi được tin nhắn. Bạn vui lòng thử lại.");
    } finally {
      window.clearTimeout(timeout);
      if (request.current === controller) {
        request.current = null;
        setPending(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft);
  }

  return (
    <div
      className="plant-chat"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
    >
      {open && (
        <section className="plant-chat__panel" id={panelId} role="dialog" aria-labelledby={titleId}>
          <header className="plant-chat__header">
            <Sprout size={21} aria-hidden="true" />
            <h2 id={titleId}>Tư vấn chọn cây</h2>
            <button type="button" onClick={reset}>Bắt đầu lại</button>
            <button type="button" aria-label="Đóng chat" onClick={close}><X size={21} aria-hidden="true" /></button>
          </header>
          <div className="plant-chat__log" ref={log} role="log" aria-label="Hội thoại" tabIndex={0}>
            <p className="plant-chat__reply">Chào bạn! Mình có thể gợi ý cây phù hợp hoặc tra cách chăm cây.</p>
            {!turns.length && !error && (
              <div className="plant-chat__suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    type="button"
                    key={suggestion}
                    onClick={() => {
                      input.current?.focus();
                      void send(suggestion);
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
            {turns.map((turn) => (
              <div className="plant-chat__turn" key={turn.id}>
                <p className="plant-chat__question">{turn.question}</p>
                {turn.answer && (
                  <>
                    <p className="plant-chat__reply">{turn.answer.reply}</p>
                    {Boolean(turn.answer.sources?.length) && (
                      <ul className="plant-chat__sources" aria-label="Nguồn tham khảo">
                        {turn.answer.sources?.map((source) => (
                          <li key={source.url}>
                            <a href={source.url} target="_blank" rel="noopener noreferrer">
                              {source.title} · {source.publisher}
                            </a>
                          </li>
                        ))}
                      </ul>
                    )}
                    {turn.answer.products.length > 0 && (
                      <ul className="plant-chat__products" aria-label="Sản phẩm gợi ý">
                        {turn.answer.products.map((product) => (
                          <ChatProductCard key={product.id} product={product} onOpen={close} />
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </div>
            ))}
            {pending && <p className="plant-chat__status">Đang trả lời…</p>}
            {error && <p className="plant-chat__error" role="alert">{error}</p>}
          </div>
          <form className="plant-chat__form" onSubmit={submit}>
            <p id={hintId}>Chỉ chia sẻ thông tin về nhu cầu chọn cây.</p>
            <div>
              <input
                ref={input}
                type="text"
                aria-label="Nhập câu hỏi"
                aria-describedby={hintId}
                placeholder="Hỏi về cây bạn đang tìm…"
                autoComplete="off"
                maxLength={MAX_MESSAGE_LENGTH}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
              />
              <button type="submit" disabled={pending || !draft.trim()} aria-label="Gửi tin nhắn">
                <Send size={18} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      )}
      <button
        ref={launcher}
        className="plant-chat__launcher"
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (open) close();
          else setOpen(true);
        }}
      >
        <MessageCircle size={21} aria-hidden="true" />
        <span>Tư vấn cây</span>
      </button>
    </div>
  );
}
