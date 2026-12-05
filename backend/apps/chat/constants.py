"""Values shared by the chat API, the Gemini tools and the catalog search."""

import re

MODES = ("buy", "rent")
PLACEMENT_CHOICES = ("desk", "indoor", "outdoor")
SORT_CHOICES = ("price", "easy")
MAX_BUDGET = 100_000_000
# Product cards shown under one reply.
RESULT_LIMIT = 4

COLORS = {
    "red": ("đỏ", "do"),
    "pink": ("hồng", "hong"),
    "purple": ("tím", "tim"),
    "yellow": ("vàng", "vang"),
    "white": ("trắng", "trang"),
    "orange": ("cam",),
    "green": ("xanh lá", "xanh la", "xanh"),
    "blue": ("xanh dương", "xanh duong", "xanh lam", "xanh biển", "xanh bien"),
}
COLOR_TERMS = {word: color for color, words in COLORS.items() for word in words}
# Regex fragments: any color word (longest first) and the plant parts a color can describe.
COLOR_WORD = "|".join(sorted(map(re.escape, COLOR_TERMS), key=len, reverse=True))
COLOR_PART = r"(?:lá|la|hoa|bông|bong|viền|vien|gân|gan)"
