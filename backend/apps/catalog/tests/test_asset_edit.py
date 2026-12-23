from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.catalog.models import Category, PlantAsset, Plants, PlantsDetail

Status = PlantAsset.AssetStatus


class AssetEditTests(TestCase):
    """Quản lý sửa tay một cây có mã: chỉ những gì không thuộc luồng đơn thuê."""

    def setUp(self):
        category = Category.objects.create(name="Cây để bàn")
        plant = Plants.objects.create(category=category, name="Lưỡi hổ")
        self.size_m = PlantsDetail.objects.create(plant=plant, sku="LH-M", size="M")
        self.size_l = PlantsDetail.objects.create(plant=plant, sku="LH-L", size="L")
        other = Plants.objects.create(category=category, name="Kim tiền")
        self.other_size = PlantsDetail.objects.create(plant=other, sku="KT-M", size="M")
        self.asset = PlantAsset.objects.create(plant_detail=self.size_m, asset_code="LH-0001")

        admin = get_user_model().objects.create_user(email="admin@example.com", is_staff=True)
        self.client = APIClient()
        self.client.force_authenticate(admin)

    def patch(self, asset=None, **data):
        asset = asset or self.asset
        url = reverse("api_v1:catalog:plant-asset-detail", args=[asset.pk])
        return self.client.patch(url, data, format="json")

    def test_edits_health_location_notes_size_and_manual_status(self):
        response = self.patch(
            status=Status.MAINTENANCE, health_condition="NEEDS_CARE",
            current_location="Nhà kính B", notes="Lá vàng", plant_detail=str(self.size_l.pk),
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.asset.refresh_from_db()
        self.assertEqual(
            (self.asset.status, self.asset.health_condition, self.asset.current_location,
             self.asset.notes, self.asset.plant_detail),
            (Status.MAINTENANCE, "NEEDS_CARE", "Nhà kính B", "Lá vàng", self.size_l),
        )

    def test_rental_statuses_code_and_other_plants_are_locked(self):
        for data in (
            {"status": Status.RENTED},
            {"status": Status.RESERVED},
            {"asset_code": "LH-9999"},
            {"plant_detail": str(self.other_size.pk)},
        ):
            response = self.patch(**data)
            self.assertEqual(response.status_code, 400, data)
            self.assertIn(next(iter(data)), response.data["error"]["details"])

        rented = PlantAsset.objects.create(plant_detail=self.size_m, asset_code="LH-0002", status=Status.RENTED)
        for data in ({"status": Status.AVAILABLE}, {"plant_detail": str(self.size_l.pk)}):
            self.assertEqual(self.patch(rented, **data).status_code, 400, data)
        # Vị trí, sinh trưởng, ghi chú vẫn sửa được khi cây đang cho thuê.
        self.assertEqual(self.patch(rented, notes="Khách báo lá héo").status_code, 200)
