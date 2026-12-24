from importlib import import_module
from types import SimpleNamespace

from django.apps import apps
from django.db import connection
from django.test import TestCase

from apps.catalog.models import Category

migration = import_module("apps.common.migrations.0002_relative_media_urls")


class RelativeMediaUrlsTests(TestCase):
    def test_strips_local_host_and_keeps_other_urls(self):
        old = Category.objects.create(name="A", slug="a", image_url="http://localhost:8001/media/plants/a.jpg")
        cdn = Category.objects.create(name="B", slug="b", image_url="https://cdn.example/media/b.jpg")

        editor = SimpleNamespace(connection=connection)
        for _ in range(2):
            migration.strip_local_host(apps, editor)

        updated_at = old.updated_at
        old.refresh_from_db()
        cdn.refresh_from_db()
        self.assertEqual(old.image_url, "/media/plants/a.jpg")
        self.assertEqual(old.updated_at, updated_at)
        self.assertEqual(cdn.image_url, "https://cdn.example/media/b.jpg")

    def test_converts_photos_inside_json(self):
        items = [{"asset_code": "KT-1", "photo": "http://127.0.0.1:8001/media/plants/c.jpg", "size": None}]
        self.assertEqual(
            migration.to_relative(items), [{"asset_code": "KT-1", "photo": "/media/plants/c.jpg", "size": None}]
        )
