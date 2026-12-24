from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.constants.choices import CareLevel
from apps.catalog.models import Category, Plants, PlantsDetail
from apps.rentals.models import ContractTemplate, RentalContract, RentalOrder
from apps.rentals.utils.rental_periods import rental_end_date

User = get_user_model()


class RentalApiTestCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            email="admin-request@plantify.vn", password="Password123!", full_name="Admin"
        )
        cls.customer = User.objects.create_user(
            email="khach@plantify.vn", password="Password123!", full_name="Nguyễn Văn B"
        )
        cls.other = User.objects.create_user(
            email="khac@plantify.vn", password="Password123!", full_name="Người khác"
        )
        cls.category = Category.objects.create(name="Văn phòng", slug="van-phong-thue")
        cls.zz = cls.make_variant("Kim tiền", "M", 150_000, 600_000, stock=10)
        cls.snake = cls.make_variant("Lưỡi hổ", "S", 80_000, 250_000, stock=10)
        cls.fiddle = cls.make_variant("Bàng Singapore", "L", 300_000, 1_500_000, stock=10)

    @classmethod
    def make_variant(cls, name, size, rental_price, sale_price, stock, **plant):
        record = Plants.objects.create(
            category=cls.category,
            name=name,
            slug=f"thue-{Plants.objects.count()}",
            care_level=CareLevel.MODERATE,
            **plant,
        )
        return PlantsDetail.objects.create(
            plant=record,
            sku=f"THUE-{Plants.objects.count()}",
            size=size,
            rental_price=rental_price,
            sale_price=sale_price,
            stock_quantity=stock,
        )

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.customer)

    @staticmethod
    def url(name, *args):
        return reverse(f"api_v1:rentals:{name}", args=args)

    def quote(self, *items, months=6, plan="MONTHLY", district="Quận 3"):
        start = timezone.localdate() + timedelta(days=5)
        payload = {
            "items": [{"plant_detail": str(variant.pk), "quantity": qty} for variant, qty in items],
            "start_date": str(start),
            "end_date": str(rental_end_date(start, months)),
            "payment_plan": plan,
            "delivery_district": district,
        }
        return self.client.post(self.url("rental-quote"), payload, format="json")

    def payload(self, **overrides):
        start = timezone.localdate() + timedelta(days=5)
        return {
            "items": [{"plant_detail": str(self.zz.pk), "quantity": 2}],
            "payment_plan": "PREPAID",
            "start_date": str(start),
            "end_date": str(rental_end_date(start, 3)),
            "customer_type": "PERSON",
            "lessee_name": "Nguyễn Văn B",
            "id_number": "079123456789",
            "email": "khach@plantify.vn",
            "recipient_name": "Nguyễn Văn B",
            "recipient_phone": "0901234567",
            "delivery_address": "12 Võ Văn Tần, Quận 3, TP.HCM",
            "delivery_district": "Quận 3",
            "total_rental_amount": "855000",
            "deposit_amount": "360000",
            **overrides,
        }

    def submit(self, **overrides):
        return self.client.post(self.url("rental-order-list"), self.payload(**overrides), format="json")

    def submitted_order(self):
        response = self.submit()
        self.assertEqual(response.status_code, 201, response.data)
        return RentalOrder.objects.get(pk=response.data["id"])

    def draw_up_contract(self, order):
        """What the admin's contract editor sends after picking an order."""
        template = ContractTemplate.objects.get(kind="CONTRACT", is_default=True)
        admin = APIClient()
        admin.force_authenticate(self.admin)
        listed = admin.get(self.url("rental-order-list"), {"without_contract": "true"}).data["data"]
        source = next(item for item in listed if item["id"] == str(order.pk))
        response = admin.post(
            self.url("rental-contract-list"),
            {
                "rental_order": source["id"],
                "start_date": source["start_date"],
                "end_date": source["end_date"],
                "total_value": source["total_rental_amount"],
                "deposit_amount": source["deposit_amount"],
                "lessee_info": source["lessee_info"],
                "content": template.content,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        return admin, RentalContract.objects.get(rental_order=order)

    def as_admin(self):
        admin = APIClient()
        admin.force_authenticate(self.admin)
        return admin
