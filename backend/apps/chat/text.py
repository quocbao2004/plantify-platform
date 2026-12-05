import re
import unicodedata


def normalize(value, keep_money=False):
    """Lowercase, strip Vietnamese accents and punctuation: "Cây Để Bàn!" -> "cay de ban"."""
    value = unicodedata.normalize("NFKD", value.casefold().replace("đ", "d"))
    value = "".join(character for character in value if not unicodedata.combining(character))
    pattern = r"[^a-z0-9.,]+" if keep_money else r"[^a-z0-9]+"
    return " ".join(re.sub(pattern, " ", value).split())
