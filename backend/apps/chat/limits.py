import logging
import time
from ipaddress import ip_address

from django.conf import settings
from django.core.cache import caches
from django.utils.crypto import salted_hmac

logger = logging.getLogger("plantify")


def increment_window(cache, key, period):
    window, elapsed = divmod(int(time.time()), period)
    counter = f"chat:{key}:{window}"
    if cache.add(counter, 1, timeout=period - elapsed + 5):
        return 1
    return cache.incr(counter)


def client_address(meta):
    try:
        address = ip_address(meta.get("REMOTE_ADDR", ""))
    except ValueError:
        return "unknown"
    forwarded = meta.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded and len(forwarded) < 1024:
        for hop in reversed(forwarded.split(",")):
            if not any(address in network for network in settings.CHAT_TRUSTED_PROXIES):
                break
            try:
                address = ip_address(hop.strip())
            except ValueError:
                break
    return str(address)


def allow_chat(meta):
    fingerprint = salted_hmac("plantify.chat.rate", client_address(meta), algorithm="sha256").hexdigest()
    key = f"request:{fingerprint}"
    try:
        return increment_window(caches["chat"], key, 60) <= settings.CHAT_REQUESTS_PER_MINUTE
    except Exception:
        logger.warning("Chat rate cache unavailable")
        return increment_window(caches["default"], key, 60) <= settings.CHAT_REQUESTS_PER_MINUTE


def allow_gemini():
    if settings.CHAT_GEMINI_DAILY_LIMIT == 0:
        return False
    if not (settings.CHAT_REDIS_URL or settings.DEBUG or getattr(settings, "TESTING", False)):
        return False
    try:
        return increment_window(caches["chat"], "gemini", 86_400) <= settings.CHAT_GEMINI_DAILY_LIMIT
    except Exception:
        logger.warning("Gemini quota cache unavailable")
        return False
