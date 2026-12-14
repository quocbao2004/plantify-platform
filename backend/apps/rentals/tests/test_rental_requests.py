from datetime import date, timedelta
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.constants.choices import CareLevel, PlantServiceType
from apps.catalog.models import Category, PlantAsset, Plants, PlantsDetail
from apps.rentals.models import ContractTemplate, MaintenanceTask, RentalContract, RentalOrder
from apps.rentals.services.rental_requests import quote_rental
from apps.rentals.utils.citizen_id import is_valid_citizen_id
from apps.rentals.utils.rental_periods import format_rental_term, rental_end_date

User = get_user_model()


class RentalEndDateTests(SimpleTestCase):
    def test_term_ends_the_day_before_the_next_period(self):
        cases = (
            (date(2027, 1, 1), 6, date(2027, 6, 30)),
            (date(2026, 12, 15), 1, date(2027, 1, 14)),
            (date(2027, 1, 31), 1, date(2027, 2, 27)),
            (date(2028, 2, 29), 12, date(2029, 2, 27)),
        )
        for start, months, end in cases:
            with self.subTest(start=start, months=months):
                self.assertEqual(rental_end_date(start, months), end)
                self.assertEqual(format_rental_term(start, end), f"{months} tháng")


class CitizenIdTests(SimpleTestCase):
    def test_structure(self):
        cases = {
            "079123456789": True,
            "096203456789": True,
            "101095456789": True,  # khai sinh ở nước ngoài
            "012345678912": False,  # sinh năm 2045
            "000095456789": False,  # không có mã tỉnh 000
            "097095456789": False,
            "123456789": False,  # CMND 9 số đã hết hiệu lực
            "07912345678a": False,
        }
        for value, expected in cases.items():
            with self.subTest(value=value):
                self.assertEqual(is_valid_citizen_id(value), expected)


class RentalRequestApiTests(TestCase):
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

    def quote(self, *items, months=6, plan="MONTHLY"):
        start = timezone.localdate() + timedelta(days=5)
        payload = {
            "items": [{"plant_detail": str(variant.pk), "quantity": qty} for variant, qty in items],
            "start_date": str(start),
            "end_date": str(rental_end_date(start, months)),
            "payment_plan": plan,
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

    def test_quote_matches_the_example_in_the_business_document(self):
        items = ((self.zz, 4), (self.snake, 4), (self.fiddle, 2))
        monthly = self.quote(*items).data
        self.assertEqual(Decimal(monthly["monthly_amount"]), 1_520_000)
        self.assertEqual(Decimal(monthly["total_rental_amount"]), 8_664_000)
        self.assertEqual(Decimal(monthly["deposit_amount"]), 1_940_000)
        self.assertEqual(Decimal(monthly["delivery_fee"]), 0)
        self.assertEqual(Decimal(monthly["first_payment_amount"]), 3_384_000)

        prepaid = self.quote(*items, plan="PREPAID").data
        self.assertEqual(Decimal(prepaid["total_rental_amount"]), 8_208_000)
        self.assertEqual(Decimal(prepaid["first_payment_amount"]), 10_148_000)

    def test_small_rentals_pay_for_delivery_and_monthly_amounts_add_up(self):
        odd = self.make_variant("Cây lẻ", "S", 33_333, 0, stock=5)
        quote = self.quote((odd, 1), months=12).data
        self.assertEqual(Decimal(quote["delivery_fee"]), 150_000)
        self.assertEqual(
            Decimal(quote["first_period_amount"]) * 12, Decimal(quote["total_rental_amount"])
        )

    def test_days_beyond_full_months_are_charged_by_the_day(self):
        # Kim tiền 150.000đ/tháng, tức 5.000đ/ngày trước ưu đãi.
        cases = (
            (date(2027, 1, 7), "PREPAID", "7 ngày", 0, 35_000, 35_000),
            (date(2027, 1, 7), "MONTHLY", "7 ngày", 0, 35_000, 35_000),
            (date(2027, 2, 10), "MONTHLY", "1 tháng 10 ngày", 0, 200_000, 150_000),
            (date(2027, 3, 30), "PREPAID", "2 tháng 30 ngày", 0, 450_000, 450_000),
            (date(2027, 3, 31), "PREPAID", "3 tháng", 5, 427_500, 427_500),
            (date(2027, 4, 10), "MONTHLY", "3 tháng 10 ngày", 2.5, 487_500, 146_250),
            (date(2028, 12, 31), "PREPAID", "24 tháng", 15, 3_060_000, 3_060_000),
        )
        for end, plan, term, percent, total, first in cases:
            with self.subTest(end=end, plan=plan):
                quote = quote_rental(
                    [{"plant_detail": self.zz.pk, "quantity": 1}], date(2027, 1, 1), end, plan
                )
                self.assertEqual((quote.term, quote.discount_rate * 100), (term, Decimal(str(percent))))
                self.assertEqual((quote.total, quote.first_period), (total, first))

    def test_rental_lasts_from_seven_days_to_36_months(self):
        start = timezone.localdate() + timedelta(days=5)
        longest = rental_end_date(start, 36)
        for end, expected in (
            (start + timedelta(days=6), 200),
            (longest, 200),
            (start + timedelta(days=5), 400),
            (start - timedelta(days=1), 400),
            (longest + timedelta(days=1), 400),
            (date.max, 400),
        ):
            with self.subTest(end=end):
                response = self.client.post(
                    self.url("rental-quote"),
                    {
                        "items": [{"plant_detail": str(self.zz.pk), "quantity": 1}],
                        "start_date": str(start),
                        "end_date": str(end),
                        "payment_plan": "MONTHLY",
                    },
                    format="json",
                )
                self.assertEqual(response.status_code, expected)
                if expected == 400:
                    self.assertIn("end_date", str(response.data))

    def test_quote_refuses_plants_that_cannot_be_rented(self):
        buy_only = self.make_variant(
            "Chỉ bán", "M", 50_000, 200_000, 5, service_type=PlantServiceType.BUY_ONLY
        )
        no_price = self.make_variant("Chưa có giá", "M", 0, 200_000, 5)
        inactive = self.make_variant("Ngừng kinh doanh", "M", 50_000, 200_000, 5, is_active=False)
        for variant in (buy_only, no_price, inactive):
            with self.subTest(plant=variant.plant.name):
                self.assertEqual(self.quote((variant, 1)).status_code, 409)
        self.assertEqual(self.quote((self.zz, 11)).status_code, 409)
        self.assertEqual(self.quote((self.zz, 1), (self.zz, 1)).status_code, 400)

    def test_tagged_plants_count_only_healthy_available_ones(self):
        for index, (asset_status, health) in enumerate((
            ("AVAILABLE", "EXCELLENT"), ("AVAILABLE", "FAIR"), ("AVAILABLE", "DAMAGED"), ("RENTED", "FAIR"),
        )):
            PlantAsset.objects.create(
                plant_detail=self.zz, asset_code=f"A-{index}", status=asset_status, health_condition=health
            )
        self.assertEqual(self.quote((self.zz, 2)).data["items"][0]["available_quantity"], 2)
        self.assertEqual(self.quote((self.zz, 3)).status_code, 409)

    def test_preview_fills_the_contract_without_saving_anything(self):
        response = self.client.post(self.url("rental-request-preview"), self.payload(), format="json")
        self.assertEqual(response.status_code, 200, response.data)
        html = response.data["body_html"]
        for expected in (
            "Nguyễn Văn B", "079123456789", "Kim tiền", "855.000 đồng", "360.000 đồng",
            "Trả trước toàn bộ", "2 tuần/lần", "12 Võ Văn Tần",
        ):
            self.assertIn(expected, html)
        self.assertNotIn("☐", html)
        self.assertEqual(response.data["total_rental_amount"], "855000")
        self.assertFalse(RentalOrder.objects.exists())

    def test_submit_only_creates_a_pending_order(self):
        order = self.submitted_order()
        self.assertEqual((order.user, order.status), (self.customer, "PENDING"))
        self.assertEqual((order.total_rental_amount, order.deposit_amount), (855_000, 360_000))
        self.assertEqual(order.end_date, rental_end_date(order.start_date, 3))
        self.assertEqual(order.lessee_info["id_number"], "079123456789")
        self.assertFalse(RentalContract.objects.exists())

    def test_contract_drawn_up_by_the_store_approves_the_order_and_reuses_its_details(self):
        order = self.submitted_order()
        _, contract = self.draw_up_contract(order)
        order.refresh_from_db()
        self.assertEqual((order.status, contract.status), ("APPROVED", "DRAFT"))
        self.assertEqual(contract.lessee_info, order.lessee_info)
        self.assertFalse(MaintenanceTask.objects.exists())

        document = self.client.get(self.url("rental-contract-document", contract.pk))
        self.assertEqual(document.status_code, 200)
        for expected in ("079123456789", "855.000 đồng", "Trả trước toàn bộ"):
            self.assertIn(expected, document.data["body_html"])

    def test_submit_validates_the_request(self):
        today = timezone.localdate()
        bad = (
            ({"start_date": str(today + timedelta(days=1))}, 400),
            ({"start_date": "9999-12-31"}, 400),
            ({"id_number": "012345678912"}, 400),
            ({"id_number": "0312345678", "customer_type": "COMPANY"}, 400),
            ({"recipient_phone": "123"}, 400),
            ({"delivery_district": "Hà Nội"}, 400),
            ({"total_rental_amount": "1"}, 409),
        )
        for overrides, expected in bad:
            with self.subTest(overrides=overrides):
                self.assertEqual(self.submit(**overrides).status_code, expected)
        self.assertFalse(RentalOrder.objects.exists())

    def test_preview_needs_a_default_template(self):
        ContractTemplate.objects.filter(kind="CONTRACT").update(is_default=False)
        response = self.client.post(self.url("rental-request-preview"), self.payload(), format="json")
        self.assertEqual(response.status_code, 409)

    def test_customers_cannot_edit_or_see_other_orders(self):
        order = self.submitted_order()
        _, contract = self.draw_up_contract(order)
        order_url = self.url("rental-order-detail", order.pk)
        for method in ("patch", "put", "delete"):
            response = getattr(self.client, method)(order_url, {"status": "ACTIVE"}, format="json")
            self.assertEqual(response.status_code, 405)

        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.get(order_url).status_code, 404)
        self.assertEqual(
            self.client.get(self.url("rental-contract-document", contract.pk)).status_code, 404
        )
        self.assertEqual(self.client.post(self.url("rental-order-cancel", order.pk)).status_code, 404)
        self.assertEqual(self.client.get(self.url("rental-order-list")).data["data"], [])

    def test_customer_can_cancel_until_the_contract_is_signed(self):
        pending = self.submitted_order()
        response = self.client.post(self.url("rental-order-cancel", pending.pk))
        self.assertEqual(response.status_code, 200, response.data)
        pending.refresh_from_db()
        self.assertEqual(pending.status, "CANCELLED")

        approved = self.submitted_order()
        _, draft = self.draw_up_contract(approved)
        response = self.client.post(self.url("rental-order-cancel", approved.pk))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertFalse(RentalContract.objects.filter(pk=draft.pk).exists())

        order = self.submitted_order()
        admin, contract = self.draw_up_contract(order)
        response = admin.patch(
            self.url("rental-contract-detail", contract.pk), {"status": "ACTIVE"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        response = self.client.post(self.url("rental-order-cancel", order.pk))
        self.assertEqual(response.status_code, 409)

    def test_admin_must_give_a_reason_to_turn_a_request_down(self):
        order = self.submitted_order()
        url = self.url("rental-order-cancel", order.pk)
        admin = APIClient()
        admin.force_authenticate(self.admin)
        self.assertEqual(admin.post(url, {}, format="json").status_code, 400)
        self.assertEqual(admin.post(url, {"reason": "Ngoài khu vực"}, format="json").status_code, 200)

        listed = self.client.get(self.url("rental-order-list")).data["data"][0]
        self.assertEqual((listed["status"], listed["cancel_reason"]), ("CANCELLED", "Ngoài khu vực"))
        self.assertIsNone(listed["contract"])

    def as_admin(self):
        admin = APIClient()
        admin.force_authenticate(self.admin)
        return admin

    def test_approving_drafts_the_contract_from_the_default_template(self):
        order = self.submitted_order()
        response = self.as_admin().post(self.url("rental-order-approve", order.pk))
        self.assertEqual(response.status_code, 200, response.data)
        order.refresh_from_db()
        contract = order.contract
        self.assertEqual((order.status, contract.status), ("APPROVED", "DRAFT"))
        self.assertEqual((contract.start_date, contract.end_date), (order.start_date, order.end_date))
        self.assertEqual((contract.total_value, contract.deposit_amount), (855_000, 360_000))
        self.assertEqual(contract.lessee_info, order.lessee_info)

        document = self.client.get(self.url("rental-contract-document", contract.pk)).data
        for expected in (contract.contract_code, "079123456789", "855.000 đồng", "3 tháng"):
            self.assertIn(expected, document["body_html"] + document["header_html"])
        self.assertEqual(
            self.as_admin().post(self.url("rental-order-approve", order.pk)).status_code, 409
        )

    def test_order_without_lessee_details_uses_the_recipient(self):
        order = self.submitted_order()
        RentalOrder.objects.filter(pk=order.pk).update(lessee_info={})
        self.as_admin().post(self.url("rental-order-approve", order.pk))
        lessee = RentalContract.objects.get(rental_order=order).lessee_info
        self.assertEqual((lessee["name"], lessee["email"]), ("Nguyễn Văn B", "khach@plantify.vn"))
        self.assertEqual(lessee["id_number"], "")

    def test_approval_needs_a_template_and_a_start_date_still_ahead(self):
        order = self.submitted_order()
        url = self.url("rental-order-approve", order.pk)
        templates = ContractTemplate.objects.filter(kind="CONTRACT", is_default=True)
        template_ids = list(templates.values_list("pk", flat=True))
        templates.update(is_default=False)
        self.assertEqual(self.as_admin().post(url).status_code, 409)
        ContractTemplate.objects.filter(pk__in=template_ids).update(is_default=True)

        RentalOrder.objects.filter(pk=order.pk).update(
            start_date=timezone.localdate() - timedelta(days=1)
        )
        self.assertEqual(self.as_admin().post(url).status_code, 409)
        order.refresh_from_db()
        self.assertEqual(order.status, "PENDING")
        self.assertFalse(RentalContract.objects.exists())

    def test_approved_orders_hold_their_plants(self):
        first, second = self.submitted_order(), self.submitted_order()
        PlantsDetail.objects.filter(pk=self.zz.pk).update(stock_quantity=3)
        admin = self.as_admin()
        detail = admin.get(self.url("rental-order-detail", first.pk)).data
        self.assertEqual(list(detail["available_quantities"].values()), [3])

        self.assertEqual(admin.post(self.url("rental-order-approve", first.pk)).status_code, 200)
        self.assertEqual(self.quote((self.zz, 1)).status_code, 200)
        self.assertEqual(self.quote((self.zz, 2)).status_code, 409)
        refused = admin.post(self.url("rental-order-approve", second.pk))
        self.assertEqual(refused.status_code, 409)
        self.assertIn("chỉ còn 1 cây", str(refused.data))
        detail = admin.get(self.url("rental-order-detail", first.pk)).data
        self.assertEqual(detail["available_quantities"], {})

        # Hủy đơn đã duyệt thì trả lại chỗ cho đơn khác.
        admin.post(self.url("rental-order-cancel", first.pk), {"reason": "Khách đổi ý"}, format="json")
        self.assertEqual(admin.post(self.url("rental-order-approve", second.pk)).status_code, 200)

    def test_held_plants_are_taken_from_tagged_ones_too(self):
        for index in range(3):
            PlantAsset.objects.create(plant_detail=self.zz, asset_code=f"HOLD-{index}")
        order = self.submitted_order()
        self.as_admin().post(self.url("rental-order-approve", order.pk))
        self.assertEqual(self.quote((self.zz, 1)).data["items"][0]["available_quantity"], 1)

    def test_survey_notes_are_internal_and_large_orders_ask_for_a_survey(self):
        order = self.submitted_order()
        url = self.url("rental-order-survey", order.pk)
        notes = {"survey_notes": "Ban công thiếu sáng", "status": "ACTIVE"}
        self.assertEqual(self.client.patch(url, notes, format="json").status_code, 403)
        admin = self.as_admin()
        self.assertEqual(admin.patch(url, notes, format="json").status_code, 200)

        seen = admin.get(self.url("rental-order-detail", order.pk)).data
        self.assertEqual((seen["survey_notes"], seen["status"]), ("Ban công thiếu sáng", "PENDING"))
        self.assertFalse(seen["needs_survey"])
        self.assertNotIn("survey_notes", self.client.get(self.url("rental-order-detail", order.pk)).data)

        RentalOrder.objects.filter(pk=order.pk).update(
            lessee_info={**order.lessee_info, "representative": "Trần Thị C"}
        )
        self.assertTrue(admin.get(self.url("rental-order-detail", order.pk)).data["needs_survey"])

    def test_only_admins_review_orders_and_can_search_them(self):
        order = self.submitted_order()
        self.assertEqual(self.client.post(self.url("rental-order-approve", order.pk)).status_code, 403)
        RentalOrder.objects.filter(pk=order.pk).update(
            lessee_info={**order.lessee_info, "name": "ABC Corp"}
        )
        admin, url = self.as_admin(), self.url("rental-order-list")
        for params, count in (
            ({"search": order.order_code}, 1),
            ({"search": "0901234567"}, 1),
            ({"search": "abc corp"}, 1),
            ({"search": "không có"}, 0),
            ({"status": "PENDING"}, 1),
            ({"status": "APPROVED"}, 0),
        ):
            with self.subTest(params=params):
                self.assertEqual(admin.get(url, params).data["pagination"]["count"], count)
