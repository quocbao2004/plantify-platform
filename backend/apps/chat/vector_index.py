import hashlib
import json
import logging
import math
from uuid import UUID

import requests
from django.conf import settings
from django.db import DatabaseError, connection
from psycopg import sql

from apps.catalog.querysets import public_plants

from .provider import GEMINI_ENDPOINT, IN_FLIGHT
from .knowledge import CARE_PASSAGES, PASSAGES_BY_KEY
from .limits import allow_gemini
from .privacy import redact_for_gemini

logger = logging.getLogger("plantify")
EMBEDDING_MODEL = "gemini-embedding-2"
DIMENSIONS = 768
PROVIDER_ERRORS = (requests.RequestException, ValueError, TypeError, KeyError)


def vector_namespace():
    if connection.vendor != "postgresql":
        return None
    with connection.cursor() as cursor:
        cursor.execute("""
            SELECT n.nspname FROM pg_extension e
            JOIN pg_namespace n ON n.oid = e.extnamespace
            WHERE e.extname = 'vector' AND to_regclass('plantify_rag.documents') IS NOT NULL
        """)
        row = cursor.fetchone()
    return row[0] if row else None


def document_content(title, text):
    return f"title: {redact_for_gemini(title)[:200]} | text: {redact_for_gemini(text)[:1600]}"


def document_hash(content):
    return hashlib.sha256(content.encode("utf-8")).hexdigest()


PRODUCT_FIELDS = ("id", "name", "description", "care_guide", "category__name", "light_requirement", "care_level")


def product_document(item):
    body = " · ".join(
        value for field in ("category__name", "description", "care_guide", "light_requirement", "care_level")
        if (value := item[field])
    )
    return f"product:{item['id']}", document_content(item["name"], body)


def public_documents():
    for passage in CARE_PASSAGES:
        yield f"care:{passage.key}", document_content(passage.title, passage.text)
    for item in public_plants().values(*PRODUCT_FIELDS).iterator(chunk_size=200):
        yield product_document(item)


def sync_products(plant_ids):
    """Bring the vectors of these products in line with the catalog: embed new or changed public
    products, drop vectors of products that are hidden or deleted. Returns (updated, removed)."""
    keys = [f"product:{plant_id}" for plant_id in plant_ids]
    if not keys or not settings.GEMINI_API_KEY:
        return 0, 0
    namespace = vector_namespace()
    if not namespace:
        return 0, 0
    with connection.cursor() as cursor:
        cursor.execute(
            "SELECT document_key, content_hash FROM plantify_rag.documents WHERE model = %s AND document_key = ANY(%s)",
            [EMBEDDING_MODEL, keys],
        )
        existing = dict(cursor.fetchall())
    documents = [product_document(item) for item in public_plants().filter(pk__in=plant_ids).values(*PRODUCT_FIELDS)]
    changed = [(key, content) for key, content in documents if existing.get(key) != document_hash(content)]
    if changed:
        index_documents(namespace, changed)
    stale = sorted(set(keys) - {key for key, _ in documents})
    if stale:
        with connection.cursor() as cursor:
            cursor.execute(
                "DELETE FROM plantify_rag.documents WHERE document_key = ANY(%s)", [stale],
            )
            removed = cursor.rowcount
    else:
        removed = 0
    return len(changed), removed


def embedding_request(content):
    return {"content": {"parts": [{"text": content}]}, "outputDimensionality": DIMENSIONS}


def get_embeddings(method, payload, timeout):
    response = requests.post(
        f"{GEMINI_ENDPOINT}/{EMBEDDING_MODEL}:{method}",
        headers={"x-goog-api-key": settings.GEMINI_API_KEY},
        json=payload,
        timeout=timeout,
        allow_redirects=False,
    )
    if response.status_code != 200:
        raise ValueError(f"Gemini embedding HTTP {response.status_code}")
    return response.json()


def serialize_vector(values):
    if (
        not isinstance(values, list) or len(values) != DIMENSIONS
        or any(type(value) not in (float, int) or not math.isfinite(value) for value in values)
        or not any(values)
    ):
        raise ValueError("Gemini returned an invalid embedding")
    return json.dumps(values, separators=(",", ":"))


def index_documents(namespace, documents):
    requests_data = [
        {"model": f"models/{EMBEDDING_MODEL}", **embedding_request(content)}
        for _, content in documents
    ]
    result = get_embeddings("batchEmbedContents", {"requests": requests_data}, (2, 30))["embeddings"]
    rows = [
        (key, EMBEDDING_MODEL, document_hash(content), serialize_vector(embedding["values"]))
        for (key, content), embedding in zip(documents, result, strict=True)
    ]
    query = sql.SQL("""
        INSERT INTO plantify_rag.documents (document_key, model, content_hash, embedding)
        VALUES (%s, %s, %s, %s::{})
        ON CONFLICT (document_key) DO UPDATE
        SET model = excluded.model, content_hash = excluded.content_hash, embedding = excluded.embedding
    """).format(sql.Identifier(namespace, "vector"))
    with connection.cursor() as cursor:
        cursor.executemany(query, rows)


def retrieve_semantic(question):
    if connection.vendor != "postgresql" or not settings.GEMINI_API_KEY or not question or not IN_FLIGHT.acquire(False):
        return None, ()
    try:
        namespace = vector_namespace()
        if not namespace:
            return None, ()
        with connection.cursor() as cursor:
            cursor.execute("SELECT EXISTS(SELECT 1 FROM plantify_rag.documents WHERE model = %s)", [EMBEDDING_MODEL])
            if not cursor.fetchone()[0]:
                return None, ()
        if not allow_gemini():
            return None, ()
        embedding = get_embeddings(
            "embedContent", embedding_request(f"task: search result | query: {question}"), (2, 3),
        )["embedding"]["values"]
        nearest = sql.SQL("""
            SELECT document_key, content_hash,
                   embedding OPERATOR({}.<=>) %s::{} AS distance
              FROM plantify_rag.documents
             WHERE model = %s AND starts_with(document_key, %s)
             ORDER BY distance, document_key LIMIT %s
        """).format(sql.Identifier(namespace), sql.Identifier(namespace, "vector"))
        vector = serialize_vector(embedding)
        with connection.cursor() as cursor:
            cursor.execute(nearest, [vector, EMBEDDING_MODEL, "care:", 3])
            passages = cursor.fetchall()
            cursor.execute(nearest, [vector, EMBEDDING_MODEL, "product:", 8])
            products = cursor.fetchall()
        passage = next(
            (
                record for key, digest, distance in passages
                if distance <= 0.45 and (record := PASSAGES_BY_KEY.get(key.removeprefix("care:")))
                and digest == document_hash(document_content(record.title, record.text))
            ),
            None,
        )
        product_ids = tuple(UUID(key.removeprefix("product:")) for key, _, distance in products if distance <= 0.55)
        return passage, product_ids
    except (*PROVIDER_ERRORS, DatabaseError):
        logger.warning("Chat semantic retrieval unavailable")
        return None, ()
    finally:
        IN_FLIGHT.release()
