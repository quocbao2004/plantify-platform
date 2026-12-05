from threading import BoundedSemaphore

GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models"
# Limits concurrent outbound Gemini calls (chat answers and query embeddings) per worker.
IN_FLIGHT = BoundedSemaphore(4)
