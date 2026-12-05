import re
import unicodedata

CONTACT = re.compile(
    r"https?://\S+|www\.\S+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|"
    r"(?<!\w)\+?\d(?:[\s().-]*\d){8,18}(?!\w)|"
    r"(?:AQ\.|AIza|eyJ)[a-z0-9_.-]{20,}|"
    r"(?=\b[a-z0-9_-]{24,}\b)(?=[a-z0-9_-]*[0-9])[a-z0-9_-]+",
    re.IGNORECASE,
)
DECLARED_DETAILS = re.compile(
    r"(?:\b(?:tên (?:của )?(?:tôi|mình)|(?:tôi|mình) tên|họ tên|địa chỉ|"
    r"(?:tôi|mình|em) (?:sống ở|ở tại|ở)|giao (?:đến|tới)|mã khách hàng|số tài khoản|"
    r"mật khẩu|password|api key|access token)\b)\s*(?:là\b|[:=])?\s*"
    r"[^,;.!?\n]+?(?=,|;|[.!?\n]|$|\b(?:có cây|cây nào|gợi ý|tư vấn|cho hỏi|cho mình hỏi)\b)",
    re.IGNORECASE,
)
SELF_INTRODUCTION = re.compile(r"\b(?:tôi|mình|em) là\s+([^\W\d_]+(?:\s+[^\W\d_]+){0,4})", re.IGNORECASE)
CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\u200b-\u200f\u202a-\u202e\u2066-\u2069]")


def redact_introduced_name(match):
    words = match.group(1).split()
    name_length = next((index for index, word in enumerate(words) if not word[0].isupper()), len(words))
    if not name_length:
        return match.group(0)
    return " ".join(["[đã ẩn]", *words[name_length:]])


def redact_for_gemini(text):
    text = unicodedata.normalize("NFKC", text or "")
    text = CONTROL.sub("", text)
    text = CONTACT.sub("[đã ẩn]", text)
    text = DECLARED_DETAILS.sub("[đã ẩn]", text)
    text = SELF_INTRODUCTION.sub(redact_introduced_name, text)
    return " ".join(text.split())
