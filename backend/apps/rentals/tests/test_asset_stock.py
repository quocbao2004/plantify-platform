from django.urls import reverse
from rest_framework.test import APIClient

from apps.catalog.models import PlantAsset
from apps.rentals.tests.test_returns import Condition, RecallTestCase


def catalog_url(name, *args):
    return reverse(f"api_v1:catalog:{name}", args=args)


class AssetStockTests(RecallTestCase):
    def test_list_and_changes_need_an_admin(self):
        anonymous = APIClient()
        plant = self.plants[0]
        self.assertIn(anonymous.get(catalog_url("plant-asset-list")).status_code, (401, 403))
        self.assertIn(self.client.get(catalog_url("plant-asset-list")).status_code, (401, 403))
        self.assertIn(
            self.client.patch(catalog_url("plant-asset-detail", plant.pk), {"notes": "x"}, format="json").status_code,
            (401, 403),
        )
        self.assertIn(anonymous.delete(catalog_url("plant-asset-detail", plant.pk)).status_code, (401, 403))
        self.assertIn(
            anonymous.post(catalog_url("plant-asset-batch-generate"), {}, format="json").status_code, (401, 403)
        )
        self.assertTrue(PlantAsset.objects.filter(pk=plant.pk).exists())
        self.assertEqual(self.admin_client.get(catalog_url("plant-asset-list")).status_code, 200)

    def test_qr_page_hides_where_the_plant_is(self):
        plant = self.plants[0]
        public = APIClient().get(catalog_url("plant-asset-detail", plant.asset_code))
        self.assertEqual(public.status_code, 200)
        self.assertEqual(public.data["asset_code"], plant.asset_code)
        self.assertNotIn("current_location", public.data)
        self.assertNotIn("notes", public.data)
        admin = self.admin_client.get(catalog_url("plant-asset-detail", plant.asset_code))
        self.assertIn("current_location", admin.data)

    def test_summary_counts_by_status(self):
        data = self.admin_client.get(catalog_url("plant-asset-summary")).data
        self.assertEqual(data["total"], PlantAsset.objects.count())
        self.assertEqual(
            data["by_status"]["RENTED"], PlantAsset.objects.filter(status=PlantAsset.AssetStatus.RENTED).count()
        )

    def test_history_tells_the_life_of_a_plant(self):
        plant = self.plants[1]
        self.assertEqual(self.check(plant).status_code, 200)
        self.assertEqual(self.recall(conditions={plant.asset_code: Condition.DAMAGED}).status_code, 200)

        url = self.url("plant-asset-history", plant.pk)
        self.assertIn(self.client.get(url).status_code, (401, 403))
        response = self.admin_client.get(url)
        self.assertEqual(response.status_code, 200, response.data)
        kinds = [event["kind"] for event in response.data["events"]]
        for kind in ("CREATED", "RENTED", "HANDOVER", "CARE", "DAMAGE", "RETURNED"):
            self.assertIn(kind, kinds)
        self.assertEqual(kinds[-1], "CREATED")
        rented = next(e for e in response.data["events"] if e["kind"] == "RENTED")
        self.assertEqual(rented["contract_code"], self.contract.contract_code)
        returned = next(e for e in response.data["events"] if e["kind"] == "RETURNED")
        self.assertTrue(returned["photo"])
