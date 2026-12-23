from decimal import Decimal

from django.test import TestCase
from rest_framework.exceptions import ValidationError

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import Category, Plants, PlantsDetail
from apps.catalog.serializers.plants import PlantsSerializer


class PlantFormPriceTests(TestCase):
    """Form admin có một ô giá cho cả cây, dù cây có nhiều phân loại."""

    def setUp(self):
        category = Category.objects.create(name="Cây để bàn")
        self.plant = Plants.objects.create(
            category=category, name="Đồng tiền Pilea", service_type=PlantServiceType.RENT_ONLY,
        )
        self.size_s = PlantsDetail.objects.create(
            plant=self.plant, sku="PILEA-S", size="S", sale_price=129000, rental_price=0,
        )
        self.size_m = PlantsDetail.objects.create(
            plant=self.plant, sku="PILEA-M", size="M", sale_price=159000, rental_price=0,
        )

    def _save(self, **data):
        serializer = PlantsSerializer(self.plant, data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        self.plant.refresh_from_db()
        return PlantsSerializer(self.plant).data

    def test_new_rental_price_applies_to_every_variant(self):
        data = self._save(sale_price=129000, rental_price=45000, stock_quantity=11)

        self.assertEqual(data["rental_price"], 45000)
        for variant in (self.size_s, self.size_m):
            variant.refresh_from_db()
            self.assertEqual(variant.rental_price, Decimal("45000"))
            self.assertTrue(next(v for v in data["variants"] if v["sku"] == variant.sku)["can_rent"])

    def test_variant_items_give_each_size_its_own_price_and_stock(self):
        self._save(variant_items=[
            {"id": str(self.size_s.pk), "size": "s", "sale_price": 129000, "rental_price": 30000, "stock_quantity": 4},
            {"id": str(self.size_m.pk), "size": "M", "height": 30, "sale_price": 159000,
             "rental_price": 45000, "stock_quantity": 7},
            {"size": "L", "sale_price": 259000, "rental_price": 65000, "stock_quantity": 2},
        ])

        rows = {d.size: d for d in self.plant.details.all()}
        self.assertEqual(set(rows), {"S", "M", "L"})
        self.assertEqual(
            [(rows[s].rental_price, rows[s].stock_quantity, rows[s].assets.count()) for s in ("S", "M", "L")],
            [(Decimal("30000"), 4, 4), (Decimal("45000"), 7, 7), (Decimal("65000"), 2, 2)],
        )
        self.assertEqual(rows["M"].height, Decimal("30"))
        self.assertTrue(rows["L"].sku.startswith("SKU-"))

    def test_removing_a_size_keeps_the_image_and_blocks_sizes_with_plants(self):
        from apps.catalog.models import Media

        Media.objects.create(plant_detail=self.size_s, file_url="https://example.com/pilea.webp", is_primary=True)
        self._save(variant_items=[{"id": str(self.size_m.pk), "size": "M", "stock_quantity": 1}])
        self.assertEqual(list(self.plant.details.values_list("size", flat=True)), ["M"])
        self.assertEqual(Media.objects.get().plant_detail, self.size_m)

        serializer = PlantsSerializer(self.plant, data={"variant_items": [{"size": "XL"}]}, partial=True)
        self.assertTrue(serializer.is_valid(), serializer.errors)
        with self.assertRaises(ValidationError):
            serializer.save()
        self.assertEqual(list(self.plant.details.values_list("size", flat=True)), ["M"])

    def test_rejects_duplicate_sizes_and_foreign_variants(self):
        other = PlantsDetail.objects.create(
            plant=Plants.objects.create(category=self.plant.category, name="Khác"), sku="OTHER-M",
        )
        for items in (
            [{"size": "M"}, {"size": " m "}],
            [{"id": str(other.pk), "size": "M"}],
            [],
        ):
            serializer = PlantsSerializer(self.plant, data={"variant_items": items}, partial=True)
            self.assertFalse(serializer.is_valid())
            self.assertIn("variant_items", serializer.errors)

    def test_buy_only_plant_has_no_rental_price(self):
        self.plant.service_type = PlantServiceType.BUY_ONLY
        self.plant.save()
        self._save(variant_items=[{"id": str(self.size_m.pk), "size": "M", "rental_price": 45000}])
        self.size_m.refresh_from_db()
        self.assertEqual(self.size_m.rental_price, 0)

    def test_each_size_reports_its_plant_codes(self):
        from apps.catalog.models import PlantAsset

        self._save(variant_items=[
            {"id": str(self.size_s.pk), "size": "S", "stock_quantity": 2},
            {"id": str(self.size_m.pk), "size": "M", "stock_quantity": 3},
        ])
        PlantAsset.objects.filter(pk=self.size_m.assets.first().pk).update(status=PlantAsset.AssetStatus.RENTED)

        data = PlantsSerializer(Plants.objects.prefetch_related("details__assets").get(pk=self.plant.pk)).data
        counts = {d["size"]: (d["available_assets_count"], d["assets_count"]) for d in data["details"]}
        self.assertEqual(counts, {"S": (2, 2), "M": (2, 3)})

    def test_unchanged_sale_price_keeps_per_variant_prices(self):
        self._save(sale_price=129000, rental_price=45000)

        self.size_s.refresh_from_db()
        self.size_m.refresh_from_db()
        self.assertEqual(self.size_s.sale_price, Decimal("129000"))
        self.assertEqual(self.size_m.sale_price, Decimal("159000"))
