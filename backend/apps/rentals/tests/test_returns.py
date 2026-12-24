import json
from datetime import timedelta
from decimal import Decimal
from unittest.mock import MagicMock, patch
from urllib.error import URLError
from urllib.parse import urlencode

from django.test import override_settings
from django.urls import reverse
from django.utils import timezone

from apps.catalog.models import PlantAsset
from apps.payments.models import Refund, Transaction
from apps.payments.services.vnpay_reconciliation import RESPONSE_FIELDS as QUERY_RESPONSE_FIELDS
from apps.payments.services.vnpay_refund import RESPONSE_FIELDS
from apps.rentals.models import (
    DepositSettlement,
    MaintenanceTask,
    PlantDamageReport,
    RentalContract,
    RentalOrder,
    RentalReturn,
    ShipPlants,
)
from apps.rentals.services.care_scheduler import ensure_return_shipment_for_expired_contract, run_daily_rental_schedule_cycle
from apps.rentals.services.damage import add_workdays
from apps.rentals.tests.test_care_visits import CareVisitTestCase
from apps.rentals.tests.test_first_payment import TEST_SECRET, checksum

Condition = RentalReturn.Condition
ShipStatus = ShipPlants.ShipStatus
SettlementStatus = DepositSettlement.Status


@override_settings(
    VNPAY_TMN_CODE="TESTVN01",
    VNPAY_HASH_SECRET=TEST_SECRET,
    VNPAY_PAYMENT_URL="https://sandbox.vnpayment.vn/paymentv2/vpcpay.html",
    VNPAY_QUERY_URL="https://sandbox.vnpayment.vn/merchant_webapi/api/transaction",
    VNPAY_RETURN_URL="https://backend.example/api/v1/payments/vnpay/return/",
    VNPAY_ORDERS_URL="https://plantify.example/orders",
)
class RecallTestCase(CareVisitTestCase):
    """A rental that ended yesterday, with its recall shipment assigned and the deposit paid by VNPay."""

    def setUp(self):
        super().setUp()
        yesterday = timezone.localdate() - timedelta(days=1)
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=yesterday)
        RentalOrder.objects.filter(pk=self.order.pk).update(end_date=yesterday)
        self.contract.refresh_from_db()
        self.recall_shipment = ensure_return_shipment_for_expired_contract(self.contract)
        ShipPlants.objects.filter(pk=self.recall_shipment.pk).update(staff=self.shipper, status=ShipStatus.SHIPPING)
        self.deposit_payment = Transaction.objects.create(
            user=self.order.user,
            rental_contract=self.contract,
            transaction_code="RT20261201ABCDEF",
            amount=self.order.deposit_amount + Decimal("300000"),
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.SUCCESS,
            payment_gateway_response={"vnp_TransactionNo": "14123456"},
        )

    def recall(self, conditions=None, photos=True, items=None, client=None):
        conditions = conditions or {}
        if items is None:
            items = [
                {
                    "asset": str(plant.pk),
                    "condition": conditions.get(plant.asset_code, Condition.GOOD),
                    "photo": f"https://img.example/back-{plant.asset_code}.jpg" if photos else "",
                    "notes": "",
                }
                for plant in self.plants
            ]
        return (client or self.staff_client).post(
            self.url("ship-plants-recall", self.recall_shipment.pk), {"items": items, "notes": "Đã lấy cây"}, format="json"
        )

    def closing(self, client=None):
        return (client or self.client).get(self.url("rental-contract-closing", self.contract.pk))

    def confirm(self):
        return self.client.post(self.url("rental-contract-return-confirm", self.contract.pk))

    def settle(self, client=None):
        return (client or self.admin_client).post(
            self.url("rental-contract-settlement", self.contract.pk), {"notes": "Quyết toán"}, format="json"
        )

    def judge(self, report, severity="MAJOR", cause="CUSTOMER", **extra):
        return self.admin_client.post(
            self.url("damage-report-assess", report.pk),
            {"cause": cause, "severity": severity, "notes": "Gãy thân", **extra},
            format="json",
        )

    def settlement(self):
        return DepositSettlement.objects.get(contract=self.contract)


class RecallTests(RecallTestCase):
    def test_staff_sees_the_plants_to_take_back(self):
        listed = self.staff_client.get(self.url("staff-my-tasks")).data["shipments"]
        shipment = next(s for s in listed if s["id"] == str(self.recall_shipment.pk))
        self.assertEqual({p["asset_code"] for p in shipment["return_assets"]}, {"KT-0", "KT-1"})

    def test_recall_brings_plants_back_and_waits_for_the_customer(self):
        response = self.recall()
        self.assertEqual(response.status_code, 200, response.data)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.status, RentalContract.ContractStatus.SETTLING)
        self.recall_shipment.refresh_from_db()
        self.assertEqual(self.recall_shipment.status, ShipStatus.DELIVERED)
        for plant in PlantAsset.objects.filter(pk__in=[p.pk for p in self.plants]):
            self.assertEqual(plant.status, PlantAsset.AssetStatus.MAINTENANCE)
        self.assertFalse(self.contract.maintenance_tasks.filter(status=MaintenanceTask.TaskStatus.SCHEDULED).exists())

        record = self.closing().data["return_record"]
        self.assertEqual(record["status"], "PENDING")
        self.assertEqual({item["asset_code"] for item in record["items"]}, {"KT-0", "KT-1"})

    def test_every_plant_once(self):
        one = [{"asset": str(self.plants[0].pk), "condition": "GOOD", "photo": "https://img.example/a.jpg"}]
        self.assertEqual(self.recall(items=one).status_code, 400)
        self.assertEqual(self.recall(items=one * 2).status_code, 400)

    def test_photo_needed_unless_the_plant_is_gone(self):
        self.assertEqual(self.recall(photos=False).status_code, 400)
        response = self.recall(conditions={"KT-0": Condition.MISSING, "KT-1": Condition.MISSING}, photos=False)
        self.assertEqual(response.status_code, 200, response.data)

    def test_not_before_the_end_date(self):
        RentalContract.objects.filter(pk=self.contract.pk).update(end_date=timezone.localdate() + timedelta(days=2))
        self.assertEqual(self.recall().status_code, 409)

    def test_other_staff_cannot_record(self):
        from rest_framework.test import APIClient

        client = APIClient()
        client.force_authenticate(self.other_shipper.user)
        self.assertEqual(self.recall(client=client).status_code, 403)

    def test_plain_proof_of_delivery_is_refused(self):
        response = self.staff_client.post(
            reverse("api_v1:orders:shipment-submit-pod", args=[self.recall_shipment.pk]), {}, format="json"
        )
        self.assertEqual(response.status_code, 409)

    def test_damaged_and_missing_plants_open_reports_without_a_swap(self):
        self.recall(conditions={"KT-0": Condition.DAMAGED, "KT-1": Condition.MISSING})
        reports = PlantDamageReport.objects.filter(contract=self.contract)
        self.assertEqual(reports.count(), 2)
        self.assertTrue(all(r.at_return for r in reports))
        self.assertEqual(PlantAsset.objects.get(pk=self.plants[1].pk).status, PlantAsset.AssetStatus.RETIRED)

        damaged = reports.get(asset=self.plants[0])
        self.assertEqual(self.judge(damaged, replacement_asset=str(self.plants[1].pk)).status_code, 400)
        response = self.judge(damaged, severity="LOST")
        self.assertEqual(response.status_code, 200, response.data)
        damaged.refresh_from_db()
        self.assertEqual(damaged.status, PlantDamageReport.Status.RESOLVED)
        self.assertEqual(damaged.compensation_amount, Decimal("600000"))
        self.assertEqual(PlantAsset.objects.get(pk=self.plants[0].pk).status, PlantAsset.AssetStatus.RETIRED)

    def test_a_booked_swap_is_called_off(self):
        spare = PlantAsset.objects.create(plant_detail=self.zz, asset_code="KT-9", status=PlantAsset.AssetStatus.RESERVED)
        swap = ShipPlants.objects.create(
            rental_contract=self.contract, ship_type=ShipPlants.ShipType.REPLACEMENT, status=ShipStatus.SHIPPING
        )
        report = PlantDamageReport.objects.create(
            contract=self.contract, asset=self.plants[0], status=PlantDamageReport.Status.REPLACING,
            replacement_asset=spare, replacement_shipment=swap,
        )
        self.recall()
        swap.refresh_from_db()
        spare.refresh_from_db()
        report.refresh_from_db()
        self.assertEqual(swap.status, ShipStatus.CANCELLED)
        self.assertEqual(spare.status, PlantAsset.AssetStatus.AVAILABLE)
        self.assertEqual(report.status, PlantDamageReport.Status.RESOLVED)


class ReturnConfirmationTests(RecallTestCase):
    def setUp(self):
        super().setUp()
        self.recall()

    def test_customer_confirms(self):
        response = self.confirm()
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["return_record"]["status"], "CONFIRMED")
        self.assertEqual(self.confirm().status_code, 409)

    def test_customer_disputes_and_the_manager_answers(self):
        url = self.url("rental-contract-return-dispute", self.contract.pk)
        self.assertEqual(self.client.post(url, {"reason": " "}, format="json").status_code, 400)
        response = self.client.post(url, {"reason": "Cây KT-1 vẫn khỏe lúc giao"}, format="json")
        self.assertEqual(response.data["return_record"]["status"], "DISPUTED")
        self.assertEqual(self.settle().status_code, 409)

        record = RentalReturn.objects.get()
        resolve = self.url("return-resolve", record.pk)
        self.assertEqual(self.client.post(resolve, {"response": "Đã xem"}, format="json").status_code, 403)
        response = self.admin_client.post(resolve, {"response": "Đã kiểm tra ảnh, giữ nguyên"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["data"]["return_record"]["status"], "RESOLVED")

    def test_unanswered_record_is_confirmed_after_48_hours(self):
        RentalReturn.objects.update(confirm_deadline=timezone.now() - timedelta(minutes=1))
        result = run_daily_rental_schedule_cycle()
        self.assertEqual(result["returns_auto_confirmed"], 1)
        record = RentalReturn.objects.get()
        self.assertEqual(record.status, RentalReturn.Status.CONFIRMED)
        self.assertTrue(record.auto_confirmed)

    def test_closing_tells_the_customer_when_the_plants_are_collected(self):
        recall = self.closing().data["recall"]
        self.assertIsNotNone(recall)
        self.assertIn("scheduled_date", recall)
        self.assertIn("status_display", recall)

    def test_another_customer_cannot_see_it(self):
        self.client.force_authenticate(self.other)
        self.assertEqual(self.closing().status_code, 403)


class SettlementTests(RecallTestCase):
    def test_waits_for_the_customer(self):
        self.recall()
        response = self.settle()
        self.assertEqual(response.status_code, 409)
        self.assertIn("khách chưa xác nhận", str(response.data))
        row = self.admin_client.get(self.url("closing-list")).data["data"][0]
        self.assertEqual(row["contract_code"], self.contract.contract_code)
        self.assertTrue(row["blockers"])

    def test_waits_for_damage_and_complaints(self):
        self.recall(conditions={"KT-0": Condition.DAMAGED})
        self.confirm()
        self.assertEqual(self.settle().status_code, 409)
        self.judge(PlantDamageReport.objects.get())
        # Còn trong 3 ngày khiếu nại.
        self.assertEqual(self.settle().status_code, 409)

    def test_whole_deposit_back_when_nothing_is_owed(self):
        self.recall()
        self.confirm()
        response = self.settle()
        self.assertEqual(response.status_code, 200, response.data)
        settlement = self.settlement()
        self.assertEqual(settlement.status, SettlementStatus.REFUNDING)
        self.assertEqual(settlement.refund_amount, self.order.deposit_amount)
        self.assertEqual(settlement.refund.transaction, self.deposit_payment)
        self.assertEqual(settlement.refund_due_date, add_workdays(timezone.localdate(), 7))
        self.assertEqual(self.settle().status_code, 409)

    def test_compensation_comes_off_the_deposit(self):
        self.recall(conditions={"KT-0": Condition.DAMAGED})
        self.confirm()
        self.judge(PlantDamageReport.objects.get(), severity="MINOR")
        PlantDamageReport.objects.update(complaint_deadline=timezone.now() - timedelta(minutes=1))
        run_daily_rental_schedule_cycle()
        self.assertEqual(self.settle().status_code, 200)
        settlement = self.settlement()
        self.assertEqual(settlement.compensation_amount, Decimal("120000"))
        self.assertEqual(settlement.refund_amount, self.order.deposit_amount - Decimal("120000"))
        self.assertEqual(settlement.compensation_lines[0]["asset_code"], "KT-0")

    def test_customer_pays_what_the_deposit_does_not_cover(self):
        self.recall(conditions={"KT-0": Condition.MISSING, "KT-1": Condition.MISSING}, photos=False)
        self.confirm()
        for report in PlantDamageReport.objects.all():
            self.judge(report, severity="LOST")
        PlantDamageReport.objects.update(complaint_deadline=timezone.now() - timedelta(minutes=1))
        run_daily_rental_schedule_cycle()
        self.settle()
        settlement = self.settlement()
        self.assertEqual(settlement.status, SettlementStatus.AWAITING_PAYMENT)
        self.assertEqual(settlement.amount_due, Decimal("1200000") - self.order.deposit_amount)
        self.assertIsNone(settlement.refund)

        response = self.client.post(self.url("rental-contract-settlement-pay", self.contract.pk))
        self.assertEqual(response.status_code, 200, response.data)
        payment = Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_SETTLEMENT)
        self.assertEqual(payment.amount, settlement.amount_due)
        payload = {
            "vnp_TmnCode": "TESTVN01",
            "vnp_TxnRef": payment.transaction_code,
            "vnp_Amount": str(int(payment.amount * 100)),
            "vnp_ResponseCode": "00",
            "vnp_TransactionStatus": "00",
        }
        payload["vnp_SecureHash"] = checksum(urlencode(sorted(payload.items())))
        self.assertEqual(self.client.get(reverse("api_v1:payments:vnpay-ipn"), payload).json()["RspCode"], "00")

        self.assertEqual(self.settlement().status, SettlementStatus.COMPLETED)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.status, RentalContract.ContractStatus.COMPLETED)
        self.assertEqual(RentalOrder.objects.get(pk=self.order.pk).status, RentalOrder.RentalStatus.COMPLETED)

    def test_only_admin_settles(self):
        self.recall()
        self.confirm()
        self.assertEqual(self.settle(client=self.client).status_code, 403)


def vnpay_answer(**fields):
    data = {
        "vnp_ResponseId": "r1", "vnp_Command": "refund", "vnp_ResponseCode": "00", "vnp_Message": "Success",
        "vnp_TmnCode": "TESTVN01", "vnp_TxnRef": "RT20261201ABCDEF", "vnp_Amount": "36000000",
        "vnp_BankCode": "NCB", "vnp_PayDate": "20261217100000", "vnp_TransactionNo": "14999999",
        "vnp_TransactionType": "03", "vnp_TransactionStatus": "05", "vnp_OrderInfo": "Hoan coc",
        **fields,
    }
    signed = QUERY_RESPONSE_FIELDS if data["vnp_Command"] == "querydr" else RESPONSE_FIELDS
    data["vnp_SecureHash"] = checksum("|".join(str(data.get(field, "")) for field in signed))
    response = MagicMock()
    response.read.return_value = json.dumps(data).encode()
    response.__enter__.return_value = response
    return response


class RefundTests(RecallTestCase):
    def setUp(self):
        super().setUp()
        self.recall()
        self.confirm()
        self.settle()
        self.refund_url = self.url("settlement-refund-vnpay", self.settlement().pk)
        self.manual_url = self.url("settlement-refund-manual", self.settlement().pk)
        self.check_url = self.url("settlement-refund-check", self.settlement().pk)

    def check(self, **answer):
        with patch("apps.payments.services.vnpay_reconciliation.urlopen") as query:
            query.return_value = vnpay_answer(
                **{"vnp_Command": "querydr", "vnp_Amount": str(int(self.order.deposit_amount * 100)), **answer}
            )
            return self.admin_client.post(self.check_url)

    def refund_status(self):
        return self.settlement().refund.status

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_refund_through_vnpay_closes_the_contract(self, urlopen):
        urlopen.return_value = vnpay_answer()
        response = self.admin_client.post(self.refund_url)
        self.assertEqual(response.status_code, 200, response.data)

        sent = json.loads(urlopen.call_args.args[0].data)
        self.assertEqual(sent["vnp_Command"], "refund")
        self.assertEqual(sent["vnp_TxnRef"], "RT20261201ABCDEF")
        self.assertEqual(sent["vnp_TransactionNo"], "14123456")
        self.assertEqual(sent["vnp_TransactionType"], "03")
        self.assertEqual(sent["vnp_Amount"], str(int(self.order.deposit_amount * 100)))

        # VNPay nhận lệnh thì chưa phải là đã hoàn.
        self.assertEqual(self.settlement().status, SettlementStatus.REFUNDING)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.PROCESSING)
        self.assertEqual(self.admin_client.post(self.refund_url).status_code, 409)
        receipt = {"receipt_image": "https://img.example/bienlai.jpg"}
        self.assertEqual(self.admin_client.post(self.manual_url, receipt, format="json").status_code, 409)

        # Giao dịch thanh toán gốc thành công không chứng minh là đã hoàn.
        for answer in (
            {"vnp_TransactionType": "01", "vnp_TransactionStatus": "00"},
            {"vnp_TransactionType": "03", "vnp_TransactionStatus": "00", "vnp_Amount": "100"},
            {"vnp_TransactionType": "03", "vnp_TransactionStatus": "06"},
        ):
            with self.subTest(answer=answer):
                self.assertEqual(self.check(**answer).status_code, 200)
                self.assertEqual(self.refund_status(), Refund.RefundStatus.PROCESSING)

        self.assertEqual(self.check(vnp_TransactionStatus="00").status_code, 200)
        settlement = self.settlement()
        self.assertEqual(settlement.status, SettlementStatus.COMPLETED)
        self.assertEqual(settlement.refund.status, Refund.RefundStatus.COMPLETED)
        self.assertEqual(settlement.refund.method, Refund.RefundMethod.VNPAY)
        self.assertEqual(RentalContract.objects.get(pk=self.contract.pk).status, RentalContract.ContractStatus.COMPLETED)
        self.assertEqual(self.admin_client.post(self.refund_url).status_code, 409)

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_refused_refund_leaves_it_pending(self, urlopen):
        urlopen.return_value = vnpay_answer(vnp_ResponseCode="95", vnp_Message="Refund refused")
        response = self.admin_client.post(self.refund_url)
        self.assertEqual(response.status_code, 400)
        self.assertIn("không thành công", str(response.data))
        self.assertEqual(self.settlement().status, SettlementStatus.REFUNDING)

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_unclear_error_must_be_checked_first(self, urlopen):
        answer = vnpay_answer()
        answer.read.return_value = json.dumps({"vnp_ResponseCode": "99", "vnp_Message": "Unexpected error"}).encode()
        urlopen.return_value = answer
        response = self.admin_client.post(self.refund_url)
        self.assertEqual(response.status_code, 200)
        self.assertIn("99", response.data["data"]["settlement"]["refund_message"])
        self.assertEqual(self.refund_status(), Refund.RefundStatus.PROCESSING)

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_untrusted_or_missing_answer(self, urlopen):
        answer = vnpay_answer()
        answer.read.return_value = json.dumps({"vnp_ResponseCode": "00", "vnp_TxnRef": "RT20261201ABCDEF"}).encode()
        urlopen.return_value = answer
        self.assertEqual(self.admin_client.post(self.refund_url).status_code, 200)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.PROCESSING)

        failed_url = self.url("settlement-refund-failed", self.settlement().pk)
        self.assertEqual(self.admin_client.post(failed_url).status_code, 200)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.APPROVED)
        # Mất kết nối giữa chừng: VNPay có thể đã nhận lệnh.
        urlopen.side_effect = TimeoutError("slow")
        self.assertEqual(self.admin_client.post(self.refund_url).status_code, 200)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.PROCESSING)
        self.admin_client.post(failed_url)
        # Không kết nối được thì chắc chắn chưa gửi.
        urlopen.side_effect = URLError(ConnectionRefusedError())
        self.assertEqual(self.admin_client.post(self.refund_url).status_code, 400)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.APPROVED)

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_rejected_or_hand_checked_refund(self, urlopen):
        urlopen.return_value = vnpay_answer()
        self.admin_client.post(self.refund_url)
        self.assertEqual(self.check(vnp_TransactionStatus="09").status_code, 200)
        self.assertEqual(self.refund_status(), Refund.RefundStatus.APPROVED)

        self.admin_client.post(self.refund_url)
        confirm_url = self.url("settlement-refund-confirm", self.settlement().pk)
        self.assertEqual(self.admin_client.post(confirm_url).status_code, 400)
        self.assertEqual(self.admin_client.post(confirm_url, {"notes": "15000001"}, format="json").status_code, 200)
        self.assertEqual(self.settlement().status, SettlementStatus.COMPLETED)

    def test_manual_transfer_needs_a_receipt(self):
        self.assertEqual(self.admin_client.post(self.manual_url, {"receipt_image": " "}, format="json").status_code, 400)
        response = self.admin_client.post(
            self.manual_url, {"receipt_image": "https://img.example/bienlai.jpg", "notes": "CK Vietcombank"}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        refund = self.settlement().refund
        self.assertEqual(refund.method, Refund.RefundMethod.BANK_TRANSFER)
        self.assertEqual(refund.receipt_image, "https://img.example/bienlai.jpg")
        closing = self.closing().data["settlement"]
        self.assertEqual(closing["status"], "COMPLETED")
        self.assertEqual(closing["refund_method"], "BANK_TRANSFER")

    def test_customer_cannot_refund(self):
        self.assertEqual(self.client.post(self.manual_url, {"receipt_image": "x"}, format="json").status_code, 403)


class RefundAccountTests(RecallTestCase):
    """The customer gives a bank account so the store can transfer the deposit when VNPay cannot refund it."""

    def setUp(self):
        super().setUp()
        self.recall()
        self.confirm()
        self.settle()
        self.account_url = self.url("rental-contract-refund-account", self.contract.pk)
        self.account = {"bank_name": " Vietcombank ", "account_number": "0123 456 789", "account_holder": "nguyen  van a"}

    def test_customer_saves_and_changes_the_account(self):
        response = self.client.put(self.account_url, self.account, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        settlement = response.data["settlement"]
        self.assertEqual(settlement["refund_bank_name"], "Vietcombank")
        self.assertEqual(settlement["refund_account_number"], "0123456789")
        self.assertEqual(settlement["refund_account_holder"], "NGUYEN VAN A")
        self.assertIsNotNone(settlement["refund_account_updated_at"])

        changed = {**self.account, "account_number": "999888777"}
        self.assertEqual(self.client.put(self.account_url, changed, format="json").status_code, 200)
        self.assertEqual(self.settlement().refund_account_number, "999888777")

    def test_account_number_must_be_digits(self):
        for number in ("12345", "12ab5678", "1" * 21):
            bad = {**self.account, "account_number": number}
            self.assertEqual(self.client.put(self.account_url, bad, format="json").status_code, 400, number)
        self.assertEqual(self.settlement().refund_account_number, "")

    def test_admin_sees_the_account(self):
        self.client.put(self.account_url, self.account, format="json")
        rows = self.admin_client.get(self.url("closing-list")).data["data"]
        self.assertEqual(rows[0]["settlement"]["refund_account_number"], "0123456789")

    def test_locked_once_refunded(self):
        self.admin_client.post(
            self.url("settlement-refund-manual", self.settlement().pk),
            {"receipt_image": "https://img.example/bienlai.jpg"},
            format="json",
        )
        self.assertEqual(self.client.put(self.account_url, self.account, format="json").status_code, 409)

    def test_only_the_owner(self):
        self.assertEqual(self.admin_client.put(self.account_url, self.account, format="json").status_code, 404)
        self.client.force_authenticate(self.other)
        self.assertEqual(self.client.put(self.account_url, self.account, format="json").status_code, 404)

    @patch("apps.payments.services.vnpay_refund.urlopen")
    def test_failed_vnpay_refund_asks_for_the_account(self, urlopen):
        from apps.notifications.models import Notification

        urlopen.return_value = vnpay_answer(vnp_ResponseCode="95", vnp_Message="Refund refused")
        refund_url = self.url("settlement-refund-vnpay", self.settlement().pk)
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(self.admin_client.post(refund_url).status_code, 400)
        asked = Notification.objects.filter(user=self.order.user, title__contains="tài khoản ngân hàng")
        self.assertEqual(asked.count(), 1)

        self.client.put(self.account_url, self.account, format="json")
        with self.captureOnCommitCallbacks(execute=True):
            self.admin_client.post(refund_url)
        self.assertEqual(asked.count(), 1)
