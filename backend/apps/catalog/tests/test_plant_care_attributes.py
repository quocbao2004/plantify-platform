from django.test import TestCase

from apps.catalog.models import Category
from apps.catalog.serializers.plants import PlantsSerializer


class PlantCareAttributeTests(TestCase):
    def test_create_and_update_care_attributes(self):
        category = Category.objects.create(name="Cây trong nhà")
        serializer = PlantsSerializer(data={
            "name": "Lan hồ điệp",
            "category": str(category.pk),
            "care_level": "EASY",
            "light_requirement": "MEDIUM_LIGHT",
            "variant_items": [{"size": "M", "stock_quantity": 1}],
        })
        serializer.is_valid(raise_exception=True)
        plant = serializer.save()
        plant.refresh_from_db()
        self.assertEqual(plant.care_level, "EASY")
        self.assertEqual(plant.light_requirement, "MEDIUM_LIGHT")

        serializer = PlantsSerializer(plant, data={
            "care_level": "MODERATE",
            "light_requirement": "BRIGHT_DIRECT",
        }, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        plant.refresh_from_db()
        self.assertEqual(plant.care_level, "MODERATE")
        self.assertEqual(plant.light_requirement, "BRIGHT_DIRECT")
