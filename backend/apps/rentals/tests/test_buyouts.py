from decimal import Decimal

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import PlantAsset
from apps.payments.models import Transaction
from apps.rentals.models import RentalReturn
from apps.rentals.models import (
    DepositSettlement,
    MaintenanceTask,
    RentalBuyout,
    RentalContract,
    RentalInvoice,
    RentalOrder,
    ShipPlants,
)
from apps.rentals.tests.test_extensions import ExtensionTestCase
from apps.rentals.tests.test_invoices import make_monthly
from apps.rentals.tests.test_returns import RecallTestCase

# 2 Kim tiền (thuê 150.000đ/tháng, bán 600.000đ), trả trước 3 tháng 855.000đ: mỗi cây đã trả 427.500đ.
# Giá mua = 600.000 − 50% × 427.500 = 386.250đ (BR-22).
PRICE = Decimal("386250")


class BuyoutTestCase(ExtensionTestCase):
    def quote(self):
        return self.client.get(self.url("rental-contract-buyout", self.contract.pk))

    def buy(self, plants, choice="VNPAY"):
        return self.client.post(
            self.url("rental-contract-buyout", self.contract.pk),
            {"assets": [str(plant.pk) for plant in plants], "payment_choice": choice},
            format="json",
        )

    def raise_deposit(self, amount="1000000"):
        RentalOrder.objects.filter(pk=self.order.pk).update(deposit_amount=Decimal(amount))
        Transaction.objects.create(
            user=self.order.user,
            rental_contract=self.contract,
            transaction_code="RT20261201BUYOUT",
            amount=Decimal(amount),
            transaction_type=Transaction.TransactionType.RENTAL_DEPOSIT,
            payment_method=Transaction.PaymentMethod.VNPAY,
            status=Transaction.TransactionStatus.SUCCESS,
        )


class QuoteTests(BuyoutTestCase):
    def test_price_is_sale_price_less_half_the_rent_paid(self):
        response = self.quote()
        self.assertEqual(response.status_code, 200, response.data)
        rows = {row["asset_code"]: row for row in response.data["plants"]}
        self.assertEqual(Decimal(rows["KT-0"]["rent_paid"]), Decimal("427500"))
        self.assertEqual(Decimal(rows["KT-0"]["price"]), PRICE)
        self.assertFalse(rows["KT-0"]["bought_out"])

    def test_price_never_drops_below_thirty_percent(self):
        # Ví dụ 9.3: mỗi cây đã trả 855.000đ → 600.000 − 427.500 = 172.500 < sàn 180.000.
        RentalContract.objects.filter(pk=self.contract.pk).update(total_value=Decimal("1710000"))
        rows = self.quote().data["plants"]
        self.assertEqual({Decimal(row["price"]) for row in rows}, {Decimal("180000")})

    def test_rent_only_plants_cannot_be_bought(self):
        plant = self.plants[0].plant_detail.plant
        plant.service_type = PlantServiceType.RENT_ONLY
        plant.save(update_fields=["service_type"])
        self.assertFalse(any(row["can_buy"] for row in self.quote().data["plants"]))
        response = self.buy([self.plants[0]])
        self.assertEqual(response.status_code, 400, response.data)
        self.assertFalse(RentalBuyout.objects.exists())

    def test_only_the_customer_of_the_contract(self):
        self.assertEqual(self.carer_client.get(self.url("rental-contract-buyout", self.contract.pk)).status_code, 404)


class PayByVNPayTests(BuyoutTestCase):
    def test_paid_plant_belongs_to_the_customer_and_leaves_care(self):
        response = self.buy([self.plants[0]])
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIn("vpcpay.html", response.data["payment_url"])
        payment = Transaction.objects.get(transaction_type=Transaction.TransactionType.RENTAL_BUYOUT)
        self.assertEqual(payment.amount, PRICE)

        self.assertEqual(self.ipn(payment), "00")
        buyout = RentalBuyout.objects.get()
        self.assertEqual(buyout.status, RentalBuyout.Status.COMPLETED)
        self.plants[0].refresh_from_db()
        self.assertEqual(self.plants[0].status, PlantAsset.AssetStatus.SOLD)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.status, RentalContract.ContractStatus.ACTIVE)

        # Nhân viên chăm sóc chỉ còn cây chưa bán.
        listed = self.carer_client.get(self.url("staff-my-tasks")).data["maintenance_tasks"]
        task = next(t for t in listed if t["id"] == str(self.task.pk))
        self.assertEqual([p["asset_code"] for p in task["plants"]], ["KT-1"])
        self.assertEqual(self.check(self.plants[0]).status_code, 400)
        self.assertTrue(self.quote().data["plants"][0]["bought_out"])
        # Mua lại lần nữa cây đã bán thì bị từ chối.
        self.assertEqual(self.buy([self.plants[0]]).status_code, 400)

    def test_a_new_request_replaces_the_unpaid_one(self):
        self.buy([self.plants[0]])
        self.buy([self.plants[1]])
        statuses = sorted(RentalBuyout.objects.values_list("status", flat=True))
        self.assertEqual(statuses, [RentalBuyout.Status.CANCELLED, RentalBuyout.Status.PENDING_PAYMENT])


class PayFromDepositTests(BuyoutTestCase):
    def test_deposit_must_cover_the_price(self):
        response = self.buy([self.plants[0]], choice="DEPOSIT")
        self.assertEqual(response.status_code, 409)
        self.assertIn("không đủ", str(response.data))

    def test_buying_every_plant_goes_straight_to_settlement(self):
        self.raise_deposit()
        response = self.buy(self.plants, choice="DEPOSIT")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertNotIn("payment_url", response.data)
        self.contract.refresh_from_db()
        self.assertEqual(self.contract.status, RentalContract.ContractStatus.SETTLING)
        self.assertFalse(self.contract.maintenance_tasks.filter(status=MaintenanceTask.TaskStatus.SCHEDULED).exists())

        settled = self.admin_client.post(self.url("rental-contract-settlement", self.contract.pk), {}, format="json")
        self.assertEqual(settled.status_code, 200, settled.data)
        settlement = DepositSettlement.objects.get(contract=self.contract)
        self.assertEqual(settlement.buyout_amount, PRICE * 2)
        self.assertEqual(settlement.refund_amount, Decimal("1000000") - PRICE * 2)

    def test_monthly_invoices_drop_the_bought_plant(self):
        self.raise_deposit()
        invoices = make_monthly(self)
        before = invoices[0].amount
        self.buy([self.plants[0]], choice="DEPOSIT")
        self.assertEqual(RentalInvoice.objects.get(pk=invoices[0].pk).amount, before / 2)


class RecallAfterBuyoutTests(RecallTestCase):
    def test_only_the_plants_still_rented_are_collected(self):
        RentalOrder.objects.filter(pk=self.order.pk).update(deposit_amount=Decimal("1000000"))
        response = self.client.post(
            self.url("rental-contract-buyout", self.contract.pk),
            {"assets": [str(self.plants[0].pk)], "payment_choice": "DEPOSIT"},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        shipment = self.staff_client.get(self.url("ship-plants-detail", self.recall_shipment.pk)).data
        self.assertEqual([row["asset_code"] for row in shipment["return_assets"]], ["KT-1"])

        kept = self.plants[1]
        items = [{"asset": str(kept.pk), "condition": RentalReturn.Condition.GOOD, "photo": "https://img.example/k.jpg", "notes": ""}]
        self.assertEqual(self.recall(items=items).status_code, 200)
        self.confirm()
        self.assertEqual(self.settle().status_code, 200)
        settlement = self.settlement()
        price = Decimal(response.data["buyout"]["amount"])
        self.assertEqual(settlement.buyout_amount, price)
        self.assertEqual(settlement.refund_amount, Decimal("1000000") - price)
        self.plants[0].refresh_from_db()
        self.assertEqual(self.plants[0].status, PlantAsset.AssetStatus.SOLD)
        self.assertEqual(ShipPlants.objects.get(pk=self.recall_shipment.pk).status, ShipPlants.ShipStatus.DELIVERED)
