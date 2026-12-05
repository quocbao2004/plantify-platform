from .catalog import find_candidates, find_named_plant, product_card
from .criteria import extract_criteria, normalize
from .gemini import RESULT_LIMIT, GeminiUnavailable, generate_answer
from .privacy import redact_for_gemini
from .tools import ToolSession

UNAVAILABLE_REPLY = "Trợ lý AI đang tạm bận nên mình chưa trả lời được. Bạn thử lại sau ít phút nhé."
UNAVAILABLE_WITH_PRODUCTS = "Trợ lý AI đang tạm bận. Trong lúc chờ, đây là các sản phẩm phù hợp mình tìm được trong cửa hàng."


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


def fallback_products(message, context):
    """Keyword search used only while Gemini is unavailable, so the customer still sees relevant stock."""
    text = normalize(message)
    detected = extract_criteria(message, text)
    criteria = {**context, **detected}
    named = find_named_plant(text)
    if named:
        return find_candidates({"mode": criteria.get("mode", "buy")}, named), criteria
    # Only search when this message is about products; small talk gets no cards.
    if detected or " cay " in f" {text} ":
        criteria.pop("product_id", None)
        return find_candidates(criteria, plants_only=True), criteria
    return [], context


def answer_chat(message, previous_context, history=()):
    session = ToolSession(previous_context)
    try:
        reply, product_ids = generate_answer(redact_for_gemini(message), describe_history(history), session)
    except GeminiUnavailable:
        candidates, context = fallback_products(message, dict(previous_context))
        mode = context.get("mode", "buy")
        return {
            "reply": UNAVAILABLE_WITH_PRODUCTS if candidates else UNAVAILABLE_REPLY,
            "products": [product_card(candidate, mode) for candidate in candidates[:RESULT_LIMIT]],
            "context": context,
            "sources": [],
        }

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
