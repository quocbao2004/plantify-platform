from rest_framework.test import APIClient

from apps.notifications.models import Notification
from apps.orders.models import PurchaseOrder
from apps.rentals.models import ShipPlants
from apps.rentals.tests.base import RentalApiTestCase


class CustomerDeliveryActionsTests(RentalApiTestCase):
    def test_rental_support_reaches_admin(self):
        order = self.submitted_order()
        url = self.url("rental-delivery-support", order.pk)
        response = self.client.post(url, {"description": "Tôi cần đổi giờ nhận cây."}, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        notification = Notification.objects.get(user=self.admin, kind="DELIVERY_SUPPORT")
        self.assertIn(order.order_code, notification.title)
        self.assertIn("đổi giờ", notification.body)

    def test_support_requires_order_owner_and_description(self):
        order = self.submitted_order()
        url = self.url("rental-delivery-support", order.pk)
        self.assertEqual(self.client.post(url, {"description": "abc"}, format="json").status_code, 400)
        other = APIClient()
        other.force_authenticate(self.other)
        self.assertEqual(other.post(url, {"description": "Cần hỗ trợ"}, format="json").status_code, 404)
        self.assertFalse(Notification.objects.filter(kind="DELIVERY_SUPPORT").exists())

    def test_purchase_confirmation_waits_for_delivery_proof(self):
        order = PurchaseOrder.objects.create(
            user=self.customer, order_code="HD-TEST", status=PurchaseOrder.OrderStatus.DELIVERING,
            shipping_address="12 Nguyễn Huệ", recipient_name="Khách", recipient_phone="0901234567",
        )
        shipment = ShipPlants.objects.create(
            purchase_order=order, ship_type=ShipPlants.ShipType.PURCHASE,
            status=ShipPlants.ShipStatus.SHIPPING, delivery_address=order.shipping_address,
            recipient_name=order.recipient_name, recipient_phone=order.recipient_phone,
        )
        url = f"/api/v1/orders/purchase-orders/{order.pk}/delivery/confirm/"
        self.assertEqual(self.client.post(url).status_code, 409)
        shipment.status = ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM
        shipment.save(update_fields=["status"])
        other = APIClient()
        other.force_authenticate(self.other)
        self.assertEqual(other.post(url).status_code, 404)
        self.assertEqual(self.client.post(url).status_code, 200)
        order.refresh_from_db()
        shipment.refresh_from_db()
        self.assertEqual(order.status, PurchaseOrder.OrderStatus.COMPLETED)
        self.assertEqual(shipment.status, ShipPlants.ShipStatus.DELIVERED)
        self.assertTrue(shipment.events.filter(kind="DELIVERED").exists())
