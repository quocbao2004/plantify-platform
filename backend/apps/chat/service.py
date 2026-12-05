from .catalog import product_card
from .constants import RESULT_LIMIT
from .fallback import fallback_answer
from .gemini import GeminiUnavailable, generate_answer
from .privacy import redact_for_gemini
from .text import normalize
from .tools import ToolSession


def describe_history(history):
    turns = []
    for turn in history:
        text = redact_for_gemini(turn["text"])[:1000]
        if turn["role"] == "assistant" and turn.get("products"):
            shown = "; ".join(
                f"{redact_for_gemini(product['name'])[:120]} (id {product['id']})"
                for product in turn["products"][:RESULT_LIMIT]
            )
            text = f"{text}\n(Thẻ sản phẩm đã hiển thị: {shown})"
        if text:
            turns.append({"role": turn["role"], "text": text})
    return turns


def answer_chat(message, previous_context, history=()):
    session = ToolSession(previous_context)
    try:
        reply, product_ids = generate_answer(redact_for_gemini(message), describe_history(history), session)
    except GeminiUnavailable:
        return fallback_answer(message, dict(previous_context))

    chosen = [session.products[product_id] for product_id in product_ids]
    # A product named in the reply should always come with its card.
    spoken = f" {normalize(reply)} "
    for product in session.products.values():
        name = normalize(product["name"])
        if len(chosen) < RESULT_LIMIT and product not in chosen and name and f" {name} " in spoken:
            chosen.append(product)
    return {
        "reply": reply,
        "products": [product_card(product, product["mode"]) for product in chosen],
        "context": session.context,
        "sources": session.sources,
    }
