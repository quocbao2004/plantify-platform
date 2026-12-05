from unittest.mock import patch

import requests
from django.test import TestCase, override_settings

from apps.catalog.models import Category, Plants

from . import sync


@override_settings(CHAT_VECTOR_SYNC="inline", GEMINI_API_KEY="fake-test-key")
@patch("apps.chat.vector_index.sync_products", return_value=(1, 0))
class VectorSyncTests(TestCase):
    def setUp(self):
        self.category = Category.objects.create(name="Cây để bàn")

    def test_saving_a_plant_resyncs_it_after_commit(self, sync_products):
        with self.captureOnCommitCallbacks(execute=False) as callbacks:
            plant = Plants.objects.create(name="Kim tiền", category=self.category)
        sync_products.assert_not_called()
        for callback in callbacks:
            callback()
        sync_products.assert_called_once_with([plant.pk])

    def test_editing_category_resyncs_its_plants_and_deleting_a_plant_removes_it(self, sync_products):
        first = Plants.objects.create(name="Kim tiền", category=self.category)
        second = Plants.objects.create(name="Dương xỉ", category=self.category)
        with self.captureOnCommitCallbacks(execute=True):
            self.category.is_active = False
            self.category.save()
        self.assertCountEqual(sync_products.call_args.args[0], [first.pk, second.pk])
        deleted_id = second.pk
        with self.captureOnCommitCallbacks(execute=True):
            second.delete()
        sync_products.assert_called_with([deleted_id])

    def test_sync_is_skipped_when_disabled_or_without_a_key(self, sync_products):
        for index, overrides in enumerate(({"CHAT_VECTOR_SYNC": "off"}, {"GEMINI_API_KEY": ""})):
            with self.subTest(**overrides), override_settings(**overrides), \
                    self.captureOnCommitCallbacks(execute=True):
                Plants.objects.create(name=f"Cây {index}", category=self.category)
        sync_products.assert_not_called()

    def test_provider_failures_are_logged_not_raised(self, sync_products):
        sync_products.side_effect = requests.ConnectionError("secret-detail")
        with self.assertLogs("plantify", level="WARNING") as logs, self.captureOnCommitCallbacks(execute=True):
            Plants.objects.create(name="Kim tiền", category=self.category)
        self.assertEqual(logs.output, [
            "WARNING:plantify:Chat vector sync failed (ConnectionError); run index_chat_knowledge to repair",
        ])

    @override_settings(CHAT_VECTOR_SYNC="async")
    def test_async_mode_batches_saves_on_the_background_worker(self, sync_products):
        with patch.object(sync, "close_old_connections"), patch.object(sync.connection, "close"):
            with patch.object(sync.EXECUTOR, "submit") as submit:
                sync.schedule(["a", "b"])
                sync.schedule(["b", "c"])
            # Only one drain is queued for back-to-back saves.
            submit.assert_called_once_with(sync._drain)
            sync._drain()
        sync_products.assert_called_once()
        self.assertCountEqual(sync_products.call_args.args[0], ["a", "b", "c"])
        self.assertEqual(sync._pending, set())
