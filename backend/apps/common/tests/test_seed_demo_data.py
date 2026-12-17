from io import StringIO

from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.accounts.models import User
from apps.catalog.models import Category, Media, PlantAsset, Plants, PlantsDetail


class DemoSeedTests(TestCase):
    def seed(self):
        output = StringIO()
        call_command("seed_demo_data", stdout=output)
        return output.getvalue()

    def test_repeat_seed_preserves_prices_stock_and_ids(self):
        self.assertIn("24 new records", self.seed())
        models = (Category, Plants, PlantsDetail, Media, PlantAsset)
        original_ids = {model: set(model.objects.values_list("pk", flat=True)) for model in models}
        detail = PlantsDetail.objects.get(sku="KB-MONSTERA-M")
        detail.sale_price = 450000
        detail.stock_quantity = 7
        detail.save()
        asset = detail.assets.first()
        asset.status = PlantAsset.AssetStatus.RENTED
        asset.save()

        self.assertIn("0 new records", self.seed())
        for model, ids in original_ids.items():
            self.assertEqual(set(model.objects.values_list("pk", flat=True)), ids)
        detail.refresh_from_db()
        asset.refresh_from_db()
        self.assertEqual((detail.sale_price, detail.stock_quantity), (450000, 7))
        self.assertEqual(asset.status, PlantAsset.AssetStatus.RENTED)
        self.assertFalse(User.objects.exists())

    def test_seeded_plants_can_be_rented(self):
        self.seed()
        self.assertTrue(all(media.file_url.startswith("/images/home/") for media in Media.objects.all()))
        self.assertEqual(Media.objects.filter(is_primary=True).count(), 4)
        for detail in PlantsDetail.objects.all():
            self.assertGreater(detail.rental_price, 0)
            self.assertEqual(
                detail.assets.filter(
                    status=PlantAsset.AssetStatus.AVAILABLE,
                    health_condition=PlantAsset.HealthCondition.EXCELLENT,
                ).count(),
                2,
            )
        response = self.client.get("/api/v1/catalog/plants/", HTTP_HOST="localhost")
        self.assertEqual(response.status_code, 200)

    def test_sku_collision_rolls_back_new_catalog_records(self):
        category = Category.objects.create(name="Existing", slug="existing")
        plant = Plants.objects.create(name="Existing plant", slug="existing-plant", category=category)
        PlantsDetail.objects.create(plant=plant, sku="KB-MONSTERA-M")
        with self.assertRaisesMessage(CommandError, "already belongs to another plant"):
            self.seed()
        self.assertEqual(Category.objects.count(), 1)
        self.assertEqual(Plants.objects.count(), 1)
        self.assertFalse(PlantAsset.objects.exists())
