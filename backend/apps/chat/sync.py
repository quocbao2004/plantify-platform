"""Keep the chat vector index in step with the catalog.

Saving or deleting a plant (or its category) queues that plant for re-embedding once the
transaction commits. A single background thread drains the queue so admin requests never
wait on Gemini. Failures are only logged: the nightly `index_chat_knowledge` run repairs them.
Bulk updates (QuerySet.update, raw SQL, imports) send no signals and are also left to that run.
"""

import logging
import threading
from concurrent.futures import ThreadPoolExecutor

from django.conf import settings
from django.db import DatabaseError, close_old_connections, connection, transaction
from django.db.models.signals import post_delete, post_save

from apps.catalog.models import Category, Plants

logger = logging.getLogger("plantify")
BATCH_SIZE = 24
EXECUTOR = ThreadPoolExecutor(max_workers=1, thread_name_prefix="chat-vector-sync")
_lock = threading.Lock()
_pending = set()


def sync_now(plant_ids):
    from .vector_index import PROVIDER_ERRORS, sync_products

    try:
        updated, removed = sync_products(plant_ids)
        if updated or removed:
            logger.info("Chat vectors synced: %s updated, %s removed", updated, removed)
    except (*PROVIDER_ERRORS, DatabaseError) as error:
        logger.warning(
            "Chat vector sync failed (%s); run index_chat_knowledge to repair", type(error).__name__,
        )


def _drain():
    close_old_connections()
    try:
        while True:
            with _lock:
                batch = list(_pending)[:BATCH_SIZE]
                _pending.difference_update(batch)
            if not batch:
                return
            sync_now(batch)
    finally:
        connection.close()


def schedule(plant_ids):
    plant_ids = [plant_id for plant_id in plant_ids if plant_id]
    mode = settings.CHAT_VECTOR_SYNC
    if not plant_ids or mode == "off" or not settings.GEMINI_API_KEY:
        return
    if mode == "inline":
        sync_now(plant_ids)
        return
    with _lock:
        start = not _pending
        _pending.update(plant_ids)
    if start:
        EXECUTOR.submit(_drain)


def schedule_on_commit(plant_ids):
    plant_ids = list(plant_ids)
    transaction.on_commit(lambda: schedule(plant_ids))


def plant_changed(sender, instance, **kwargs):
    schedule_on_commit([instance.pk])


def category_changed(sender, instance, **kwargs):
    schedule_on_commit(Plants.objects.filter(category_id=instance.pk).values_list("pk", flat=True))


def connect():
    post_save.connect(plant_changed, sender=Plants, dispatch_uid="chat-vector-plant-save")
    post_delete.connect(plant_changed, sender=Plants, dispatch_uid="chat-vector-plant-delete")
    post_save.connect(category_changed, sender=Category, dispatch_uid="chat-vector-category-save")
