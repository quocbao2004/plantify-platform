from datetime import timedelta
from decimal import Decimal
from unittest import mock

from django.utils import timezone
from rest_framework.test import APIClient

from apps.catalog.models import PlantAsset
from apps.notifications.models import Notification
from apps.payments.models import Refund, Transaction
from apps.rentals.models import RentalContract, RentalOrder, ShipPlants
from apps.rentals.services.admin_inbox import admin_inbox
from apps.rentals.services.delivery_failure import latest_delivery_date
from apps.rentals.services.first_payment import first_payment_for
from apps.rentals.services.rental_requests import to_dong
from apps.rentals.tests.test_handover import DeliveryTestCase

AssetStatus = PlantAsset.AssetStatus
ShipStatus = ShipPlants.ShipStatus


class FailedDeliveryTests(DeliveryTestCase):
    def setUp(self):
        super().setUp()
        self.paid = Transaction.objects.create(
            user=self.customer,
            rental_contract=self.order.contract,
            transaction_code="RT-TEST-1",
            amount=Decimal("1215000"),
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            status=Transaction.TransactionStatus.SUCCESS,
        )

    def fail(self, reason="CUSTOMER_ABSENT", note="", client=None):
        return (client or self.staff_client).post(
            self.url("ship-plants-failed", self.shipment.pk), {"reason": reason, "note": note}, format="json"
        )

    def rebook(self, day=None):
        response = self.admin_client.post(
            self.url("rental-order-assets", self.order.pk),
            {
                "assets": [str(p.pk) for p in self.plants],
                "delivery_date": str(day or timezone.localdate()),
                "slot": "MORNING",
            },
            format="json",
        )
        if response.status_code == 200:
            self.shipment = ShipPlants.objects.exclude(status=ShipStatus.CANCELLED).get()
            ShipPlants.objects.filter(pk=self.shipment.pk).update(staff=self.shipper, status=ShipStatus.SHIPPING)
        return response

    def test_first_failure_keeps_the_plants_and_books_again_by_itself(self):
        response = self.fail(note="Gọi 3 lần không nghe máy")
        self.assertEqual(response.status_code, 200, response.data)

        self.order.refresh_from_db()
        self.assertEqual((self.order.status, self.order.failed_deliveries), (RentalOrder.RentalStatus.PREPARED, 1))
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipStatus.CANCELLED)
        self.assertEqual(set(PlantAsset.objects.values_list("status", flat=True)), {AssetStatus.RESERVED})
        listed = self.listed()
        self.assertEqual(listed["last_failure_reason"], "Khách vắng mặt: Gọi 3 lần không nghe máy")
        booked = ShipPlants.objects.exclude(status=ShipStatus.CANCELLED).get()
        self.assertEqual(listed["delivery"]["ship_code"], booked.ship_code)
        self.assertGreater(timezone.localdate(booked.scheduled_date), timezone.localdate())
        self.assertLessEqual(timezone.localdate(booked.scheduled_date), latest_delivery_date(self.order))

        self.assertEqual(self.rebook().status_code, 200)
        self.assertEqual(self.shipment.cod_amount, 0)

    def test_wrong_address_waits_for_the_admin_to_book_again(self):
        shipment_url = self.url("ship-plants-detail", self.shipment.pk)
        with self.captureOnCommitCallbacks(execute=True):
            self.fail("WRONG_ADDRESS")
        self.assertTrue(Notification.objects.filter(kind="RENTAL_DELIVERY_FAILED", user=self.order.user).exists())
        self.assertEqual([item["kind"] for item in admin_inbox()["items"] if item["code"] == self.order.order_code], ["REDELIVER"])
        self.assertEqual(self.admin_client.get(shipment_url).data["redeliver_order"], str(self.order.pk))

        self.rebook()
        self.assertNotIn("REDELIVER", [item["kind"] for item in admin_inbox()["items"]])
        self.assertIsNone(self.admin_client.get(shipment_url).data["redeliver_order"])

    def test_customer_chooses_the_next_day_within_the_limit(self):
        day = latest_delivery_date(self.order) + timedelta(days=30)
        url = self.url("ship-plants-failed", self.shipment.pk)
        payload = {"reason": "CUSTOMER_POSTPONED", "next_date": str(day)}
        self.assertEqual(self.staff_client.post(url, payload, format="json").status_code, 400)
        self.shipment.refresh_from_db()
        self.assertNotEqual(self.shipment.status, ShipStatus.CANCELLED)

        payload["next_date"] = str(timezone.localdate() + timedelta(days=1))
        self.assertEqual(self.staff_client.post(url, payload, format="json").status_code, 200)
        self.assertEqual(str(timezone.localdate(ShipPlants.objects.exclude(status=ShipStatus.CANCELLED).get().scheduled_date)), payload["next_date"])

    def test_second_redelivery_collects_the_fee_at_handover(self):
        self.fail()
        self.rebook()
        self.fail("CUSTOMER_POSTPONED")
        self.rebook()
        self.assertEqual(self.shipment.cod_amount, Decimal("100000"))
        self.assertEqual(self.listed()["delivery"]["fee"], Decimal("100000"))

        photos = {str(p.pk): f"https://img.example/{p.asset_code}.jpg" for p in self.plants}
        handed = self.staff_client.post(
            self.url("ship-plants-handover", self.shipment.pk), {"photos": photos}, format="json"
        )
        self.assertEqual(handed.status_code, 200, handed.data)
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.cod_collected, Decimal("100000"))

    def test_third_failure_cancels_and_refunds_deposit_and_ninety_percent_of_rent(self):
        for _ in range(2):
            self.fail()
            self.rebook()
        self.assertEqual(self.fail("UNREACHABLE").status_code, 200)

        self.order.refresh_from_db()
        self.assertEqual(self.order.status, RentalOrder.RentalStatus.CANCELLED)
        self.assertIn("3 lần", self.order.cancel_reason)
        self.assertEqual(self.order.contract.status, RentalContract.ContractStatus.TERMINATED)
        self.assertEqual(set(PlantAsset.objects.values_list("status", flat=True)), {AssetStatus.AVAILABLE})

        amounts = first_payment_for(self.order)
        refund = Refund.objects.get()
        self.assertEqual(refund.transaction, self.paid)
        self.assertEqual(refund.amount, amounts.deposit + to_dong(amounts.rent * Decimal("0.9")))
        self.assertEqual(self.listed()["refund"]["status"], "PENDING")

        url = self.url("rental-order-refund-complete", self.order.pk)
        self.assertEqual(self.client.post(url).status_code, 403)
        done = self.admin_client.post(url, {"notes": "Đã hoàn qua VNPay"}, format="json")
        self.assertEqual(done.status_code, 200, done.data)
        refund.refresh_from_db()
        self.assertEqual((refund.status, refund.processed_by), ("COMPLETED", self.admin))
        self.assertEqual(self.admin_client.post(url).status_code, 409)

    def test_other_reason_needs_a_note(self):
        self.assertEqual(self.fail("OTHER").status_code, 400)
        self.assertEqual(self.fail("OTHER", note="Cổng tòa nhà khóa").status_code, 200)

    def test_only_the_assigned_staff_reports_and_not_after_handover(self):
        stranger = APIClient()
        stranger.force_authenticate(self.other_shipper.user)
        self.assertEqual(self.fail(client=stranger).status_code, 403)

        photos = {str(p.pk): "https://img.example/x.jpg" for p in self.plants}
        self.staff_client.post(self.url("ship-plants-handover", self.shipment.pk), {"photos": photos}, format="json")
        self.assertEqual(self.fail().status_code, 409)

    def test_redelivery_may_pass_the_start_date_by_two_business_days(self):
        self.fail()
        monday = timezone.localdate()
        monday -= timedelta(days=monday.weekday())
        with mock.patch("apps.rentals.services.delivery_failure.timezone.localdate", return_value=monday), \
                mock.patch("apps.rentals.services.asset_assignment.timezone.localdate", return_value=monday):
            RentalOrder.objects.filter(pk=self.order.pk).update(start_date=monday)
            self.order.refresh_from_db()
            self.assertEqual(self.rebook(monday + timedelta(days=3)).status_code, 400)
            self.assertEqual(self.rebook(monday + timedelta(days=2)).status_code, 200)
