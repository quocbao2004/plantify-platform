"""
Test settings for Plantify Platform.
Fast in-memory database and disabled password hashing overhead.
"""

from .base import *

DEBUG = False
TESTING = True

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
    }
}

# Never call Gemini from catalog fixtures; chat tests opt in per test.
CHAT_VECTOR_SYNC = "off"

PASSWORD_HASHERS = [
    "django.contrib.auth.hashers.MD5PasswordHasher",
]
