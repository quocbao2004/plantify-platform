from datetime import date
from decimal import Decimal
from importlib import import_module

from django.contrib.auth import get_user_model
from django.test import SimpleTestCase, TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.catalog.constants.choices import CareLevel
from apps.catalog.models import Category, Plants, PlantsDetail
from apps.rentals.models import (
    ContractTemplate,
    LessorProfile,
    MaintenanceTask,
    RentalContract,
    RentalOrder,
    RentalOrderDetail,
)
from apps.rentals.services.contract_documents import DocumentError, validate_document
from apps.rentals.services.vietnamese_text import format_date_long, format_money_words, number_to_words

User = get_user_model()


def document(*inline, **attrs):
    return {
        "type": "doc",
        "content": [{"type": "paragraph", "attrs": attrs, "content": list(inline)}],
    }


def text(value, **extra):
    return {"type": "text", "text": value, **extra}


def variable(key, **attrs):
    return {"type": "variable", "attrs": {"key": key, **attrs}}


class VietnameseTextTests(SimpleTestCase):
    def test_numbers_are_read_the_vietnamese_way(self):
        cases = {
            0: "không",
            15: "mười lăm",
            21: "hai mươi mốt",
            105: "một trăm linh năm",
            1_005: "một nghìn không trăm linh năm",
            1_940_000: "một triệu chín trăm bốn mươi nghìn",
            8_208_000: "tám triệu hai trăm linh tám nghìn",
            2_000_000_000: "hai tỷ",
            1_000_000_001: "một tỷ không trăm linh một",
        }
        for number, words in cases.items():
            with self.subTest(number=number):
                self.assertEqual(number_to_words(number), words)
        self.assertEqual(format_money_words(Decimal("1500000.00")), "Một triệu năm trăm nghìn đồng")


class DocumentValidationTests(SimpleTestCase):
    def test_rejects_unknown_nodes_fields_and_oversized_documents(self):
        nested = text("x")
        for _ in range(60):
            nested = {"type": "bulletList", "content": [nested]}
        bad_documents = [
            None,
            {"type": "paragraph"},
            document({"type": "iframe"}),
            document({"type": ["text"]}),
            document({"type": "text"}),
            document(text("a", marks=[{"type": "link"}])),
            document(variable("user.password")),
            document(variable("contract.code", format="words")),
            document({"type": "component", "attrs": {"key": ["plant_table"]}}),
            {"type": "doc", "content": [nested]},
            {"type": "doc", "content": [{"type": "paragraph"}] * 6000},
        ]
        for index, bad in enumerate(bad_documents):
            with self.subTest(index=index), self.assertRaises(DocumentError):
                validate_document(bad)


class ContractApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            email="admin-contract@plantify.vn", password="Password123!", full_name="Admin"
        )
        cls.staff = User.objects.create_user(
            email="staff-contract@plantify.vn",
            password="Password123!",
            full_name="Nhân viên",
            role=UserRole.DELIVERY,
            is_staff=True,
        )
        cls.customer = User.objects.create_user(
            email="customer-contract@plantify.vn", password="Password123!", full_name="Khách"
        )
        category = Category.objects.create(name="Cây hợp đồng", slug="cay-hop-dong")
        plant = Plants.objects.create(
            name="Bàng <b>Singapore</b>",
            slug="bang-singapore-hd",
            category=category,
            care_level=CareLevel.MODERATE,
        )
        cls.plant_detail = PlantsDetail.objects.create(
            plant=plant,
            sku="BSG-L",
            stock_quantity=10,
            size="L",
            sale_price=Decimal("1500000"),
            rental_price=Decimal("300000"),
        )

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.admin)
        self.order = self.create_order("RO-HD-1")

    def create_order(self, code, **extra):
        order = RentalOrder.objects.create(
            user=self.customer,
            order_code=code,
            start_date=date(2027, 1, 1),
            end_date=date(2027, 7, 1),
            total_rental_amount=Decimal("3600000"),
            deposit_amount=Decimal("900000"),
            delivery_address="12 Lê Lợi, Quận 1",
            recipient_name="Công ty ABC",
            recipient_phone="0901234567",
            **extra,
        )
        RentalOrderDetail.objects.create(
            rental_order=order,
            plant_detail=self.plant_detail,
            quantity=2,
            rental_price=Decimal("300000"),
            rental_duration_days=181,
        )
        return order

    def payload(self, **overrides):
        return {
            "rental_order": str(self.order.pk),
            "start_date": "2027-01-01",
            "end_date": "2027-07-01",
            "total_value": "3600000",
            "deposit_amount": "900000",
            "lessee_info": {"name": "Công ty ABC"},
            "content": document(text("Số "), variable("contract.code")),
            **overrides,
        }

    def create_contract(self, **overrides):
        response = self.client.post(
            reverse("api_v1:rentals:rental-contract-list"), self.payload(**overrides), format="json"
        )
        self.assertEqual(response.status_code, 201, response.data)
        return RentalContract.objects.get(pk=response.data["id"])

    def patch(self, contract, data):
        return self.client.patch(
            reverse("api_v1:rentals:rental-contract-detail", args=[contract.pk]), data, format="json"
        )

    def preview(self, content, **extra):
        response = self.client.post(
            reverse("api_v1:rentals:rental-contract-preview"),
            {"content": content, **extra},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        return response.data

    def test_creating_a_contract_approves_the_order_and_numbers_the_contract(self):
        contract = self.create_contract(status="ACTIVE")

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.APPROVED)
        self.assertEqual(contract.status, RentalContract.ContractStatus.DRAFT)
        self.assertTrue(contract.contract_code.startswith("HD-"))
        self.assertEqual(contract.lessee_info["name"], "Công ty ABC")

        duplicate = self.client.post(
            reverse("api_v1:rentals:rental-contract-list"), self.payload(), format="json"
        )
        self.assertEqual(duplicate.status_code, 409)

    def test_rejects_cancelled_orders_bad_dates_and_empty_content(self):
        cancelled = self.create_order("RO-HD-2", status=RentalOrder.RentalStatus.CANCELLED)
        url = reverse("api_v1:rentals:rental-contract-list")
        cases = [
            ({"rental_order": str(cancelled.pk)}, 409),
            ({"end_date": "2027-01-01"}, 400),
            ({"content": document(text("   "))}, 400),
            ({"deposit_amount": "-1"}, 400),
            ({"header": str(ContractTemplate.objects.get(kind="FOOTER").pk)}, 400),
        ]
        for overrides, status in cases:
            with self.subTest(overrides=overrides):
                response = self.client.post(url, self.payload(**overrides), format="json")
                self.assertEqual(response.status_code, status, response.data)
        self.assertFalse(RentalContract.objects.exists())

    def test_signing_freezes_the_document(self):
        contract = self.create_contract(
            content=document(variable("lessee.name"), text(" - "), variable("lessor.name"))
        )
        signed = self.patch(contract, {"status": "ACTIVE", "signed_date": "2026-12-20"})
        self.assertEqual(signed.status_code, 200, signed.data)
        self.assertEqual(signed.data["signed_date"], "2026-12-20")

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.CONTRACT_SIGNED)
        # Lịch chăm sóc chỉ lập khi khách xác nhận bàn giao cây.
        self.assertFalse(contract.maintenance_tasks.exists())

        LessorProfile.objects.update(name="Tên mới")
        printed = self.client.get(
            reverse("api_v1:rentals:rental-contract-document", args=[contract.pk])
        )
        self.assertEqual(printed.data["body_html"], "<p>Công ty ABC - K&amp;B Plants</p>")

        self.assertEqual(self.patch(contract, {"deposit_amount": "1"}).status_code, 409)
        self.assertEqual(self.patch(contract, {"status": "DRAFT"}).status_code, 409)
        detail_url = reverse("api_v1:rentals:rental-contract-detail", args=[contract.pk])
        self.assertEqual(self.client.delete(detail_url).status_code, 409)

        self.assertEqual(self.patch(contract, {"status": "COMPLETED"}).status_code, 200)
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.COMPLETED)
        self.assertFalse(
            contract.maintenance_tasks.filter(status=MaintenanceTask.TaskStatus.SCHEDULED).exists()
        )

    def test_draft_can_be_edited_and_deleted_but_not_completed(self):
        contract = self.create_contract()
        edited = self.patch(contract, {"contract_code": "01/2027/HĐ", "deposit_amount": "800000"})
        self.assertEqual(edited.status_code, 200, edited.data)
        self.assertEqual(edited.data["contract_code"], "01/2027/HĐ")
        self.assertEqual(self.patch(contract, {"status": "COMPLETED"}).status_code, 409)

        other = self.create_order("RO-HD-3")
        self.assertEqual(self.patch(contract, {"rental_order": str(other.pk)}).status_code, 400)

        orders_url = reverse("api_v1:rentals:rental-order-list")
        codes = [o["order_code"] for o in self.client.get(orders_url, {"without_contract": "true"}).data["data"]]
        self.assertEqual(codes, ["RO-HD-3"])

        detail_url = reverse("api_v1:rentals:rental-contract-detail", args=[contract.pk])
        self.assertEqual(self.client.delete(detail_url).status_code, 204)
        self.assertEqual(len(self.client.get(orders_url, {"without_contract": "true"}).data["data"]), 2)

    def test_preview_escapes_text_and_applies_formats_and_conditions(self):
        html = self.preview(
            document(
                text(
                    "<script>",
                    marks=[
                        {"type": "bold"},
                        {"type": "textStyle", "attrs": {"color": "red;x:y", "fontSize": "14pt"}},
                    ],
                ),
                textAlign="center",
                indent=1,
            )
        )["body_html"]
        self.assertEqual(
            html,
            '<p style="text-align:center;margin-left:32px"><span style="font-size:14pt">'
            "<strong>&lt;script&gt;</strong></span></p>",
        )

        def body(*inline, **extra):
            return self.preview(document(*inline), **extra)["body_html"]

        self.assertEqual(body(text("A "), variable("lessee.name", condition="hide_if_empty")), "")
        self.assertIn("......", body(variable("lessee.name")))
        self.assertEqual(
            body(variable("contract.sign_date", format="long")),
            f"<p>{format_date_long(timezone.localdate())}</p>",
        )
        order = {"rental_order": str(self.order.pk)}
        self.assertEqual(body(variable("contract.monthly_amount"), **order), "<p>600.000 đồng</p>")
        self.assertEqual(body(variable("contract.care_interval"), **order), "<p>1 lần/tháng, vào ngày tròn tháng tính từ ngày bắt đầu thuê</p>")
        table = self.preview(
            {"type": "doc", "content": [{"type": "component", "attrs": {"key": "plant_table"}}]}, **order
        )["body_html"]
        self.assertIn("Bàng &lt;b&gt;Singapore&lt;/b&gt;", table)
        self.assertIn("1.500.000 đồng", table)

    def test_seeded_templates_render_every_clause(self):
        template = ContractTemplate.objects.get(kind="CONTRACT", is_default=True)
        result = self.preview(
            template.content,
            rental_order=str(self.order.pk),
            start_date="2027-01-01",
            end_date="2027-06-30",
            total_value="3600000",
            deposit_amount="900000",
            header=str(template.header_id),
            footer=str(template.footer_id),
        )
        validate_document(template.header.content)
        validate_document(template.footer.content)
        self.assertIn("Thời hạn thuê là <strong>6 tháng</strong>, từ ngày", result["body_html"])
        self.assertIn("Chín trăm nghìn đồng", result["body_html"])
        lessee_part = result["body_html"].split("BÊN THUÊ (BÊN B)")[1].split("ĐIỀU 1")[0]
        self.assertNotIn("Người đại diện", lessee_part)
        self.assertIn("K&amp;B PLANTS", result["header_html"])
        self.assertIn("1900 6868", result["footer_html"])

    def test_template_default_and_delete_rules(self):
        url = reverse("api_v1:rentals:contract-template-list")
        old_default = ContractTemplate.objects.get(kind="CONTRACT")
        created = self.client.post(
            url,
            {"name": "Mẫu doanh nghiệp", "kind": "CONTRACT", "content": document(text("A")), "is_default": True},
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        old_default.refresh_from_db()
        self.assertFalse(old_default.is_default)
        self.assertEqual(len(self.client.get(url, {"kind": "CONTRACT"}).data["data"]), 2)

        def delete(pk):
            return self.client.delete(
                reverse("api_v1:rentals:contract-template-detail", args=[pk])
            ).status_code

        self.assertEqual(delete(created.data["id"]), 409)
        header = ContractTemplate.objects.create(
            name="Đầu trang B", kind="HEADER", content=document(text("B"))
        )
        self.create_contract(header=str(header.pk))
        self.assertEqual(delete(header.pk), 409)
        self.assertEqual(delete(old_default.pk), 204)

    def test_contract_management_is_admin_only(self):
        contract = self.create_contract(lessee_info={"id_number": "079123456789"})
        admin_only = [
            reverse("api_v1:rentals:contract-field-list"),
            reverse("api_v1:rentals:contract-template-list"),
            reverse("api_v1:rentals:lessor-profile"),
        ]
        for user in (self.staff, self.customer):
            self.client.force_authenticate(user)
            for url in admin_only:
                with self.subTest(user=user.email, url=url):
                    self.assertEqual(self.client.get(url).status_code, 403)
            create = self.client.post(
                reverse("api_v1:rentals:rental-contract-list"), self.payload(), format="json"
            )
            self.assertEqual(create.status_code, 403)

        own = self.client.get(reverse("api_v1:rentals:rental-contract-detail", args=[contract.pk]))
        self.assertEqual(own.status_code, 200)
        self.assertNotIn("lessee_info", own.data)

        # Khách đọc được bản in hợp đồng của mình; nhân viên thì không.
        document_url = reverse("api_v1:rentals:rental-contract-document", args=[contract.pk])
        self.assertEqual(self.client.get(document_url).status_code, 200)
        self.client.force_authenticate(self.staff)
        self.assertEqual(self.client.get(document_url).status_code, 404)

    def test_lessor_profile_is_updated_in_place(self):
        url = reverse("api_v1:rentals:lessor-profile")
        response = self.client.put(url, {"name": "K&B Plants", "tax_code": "MST"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(LessorProfile.objects.count(), 1)
        self.assertEqual(LessorProfile.objects.get().tax_code, "MST")


class RentalTermMigrationTests(SimpleTestCase):
    def test_old_month_field_is_replaced_together_with_its_unit(self):
        migration = import_module("apps.rentals.migrations.0008_contract_rental_term")

        def months():
            return {"type": "variable", "attrs": {"key": "contract.rental_months"}}

        document = {"type": "doc", "content": [
            {"type": "paragraph", "content": [
                {"type": "text", "text": "Thuê "}, months(), {"type": "text", "text": " tháng, từ ngày"},
            ]},
            {"type": "paragraph", "content": [months(), {"type": "text", "text": " tháng"}]},
            {"type": "paragraph"},
        ]}
        term = {"type": "variable", "attrs": {"key": "contract.rental_term"}}
        self.assertTrue(migration.use_rental_term(document))
        self.assertEqual(document["content"], [
            {"type": "paragraph", "content": [
                {"type": "text", "text": "Thuê "}, term, {"type": "text", "text": ", từ ngày"},
            ]},
            {"type": "paragraph", "content": [term]},
            {"type": "paragraph"},
        ])
        self.assertFalse(migration.use_rental_term(document))
