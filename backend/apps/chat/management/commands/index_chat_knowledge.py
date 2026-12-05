from itertools import batched

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import DatabaseError, connection

from apps.chat.vector_index import (
    EMBEDDING_MODEL, PROVIDER_ERRORS, document_hash, index_documents, public_documents, vector_namespace,
)


class Command(BaseCommand):
    help = "Refresh embeddings of public catalog products and reviewed plant care passages."

    def handle(self, *args, **options):
        if not settings.GEMINI_API_KEY:
            raise CommandError("GEMINI_API_KEY is required.")
        try:
            namespace = vector_namespace()
            if not namespace:
                raise CommandError("Apply the chat migration on PostgreSQL before indexing.")
            with connection.cursor() as cursor:
                cursor.execute("SELECT document_key, content_hash FROM plantify_rag.documents WHERE model = %s", [EMBEDDING_MODEL])
                existing = dict(cursor.fetchall())
            updated = 0
            active_keys = set()
            for batch in batched(public_documents(), 24):
                active_keys.update(key for key, _ in batch)
                changed = [(key, content) for key, content in batch if existing.get(key) != document_hash(content)]
                if changed:
                    index_documents(namespace, changed)
                    updated += len(changed)
            stale = sorted(existing.keys() - active_keys)
            if stale:
                with connection.cursor() as cursor:
                    cursor.execute(
                        "DELETE FROM plantify_rag.documents WHERE model = %s AND document_key = ANY(%s)",
                        [EMBEDDING_MODEL, stale],
                    )
        except (*PROVIDER_ERRORS, DatabaseError) as error:
            raise CommandError(f"RAG indexing stopped ({type(error).__name__}). Run again to resume.") from None
        self.stdout.write(self.style.SUCCESS(f"Indexed {updated} new or changed public documents. Removed {len(stale)} stale vectors."))
