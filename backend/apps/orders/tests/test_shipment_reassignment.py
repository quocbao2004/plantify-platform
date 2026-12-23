from django.test import TestCase
from django.utils import timezone
from datetime import timedelta
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import Staff, User
from apps.accounts.constants.choices import UserRole
from apps.notifications.models import Notification
from apps.rentals.models import ShipPlants
from apps.rentals.models import ShipmentEvent
from apps.rentals.serializers.rentals import ShipPlantsSerializer
from apps.rentals.serializers.shipment_history import shipment_history


class ShipmentReassignmentTests(TestCase):
    def setUp(self):
        self.first = Staff.objects.create(
            user=User.objects.create_user(email="first@example.com", full_name="Nhân viên A"),
            staff_code="STAFF-A",
        )
        self.second = Staff.objects.create(
            user=User.objects.create_user(email="second@example.com", full_name="Nhân viên B"),
            staff_code="STAFF-B",
        )
        self.shipment = ShipPlants.objects.create(
            staff=self.first, status=ShipPlants.ShipStatus.ASSIGNED,
            accepted_by=self.first, accepted_at=timezone.now(),
        )

    def test_reassignment_clears_previous_acceptance(self):
        serializer = ShipPlantsSerializer(self.shipment, data={"staff": str(self.second.pk)}, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.staff, self.second)
        self.assertIsNone(self.shipment.accepted_by)
        self.assertIsNone(self.shipment.accepted_at)
        self.assertFalse(self.shipment.is_accepted)

    def test_cannot_reassign_after_shipping_started(self):
        self.shipment.status = ShipPlants.ShipStatus.SHIPPING
        self.shipment.save()
        serializer = ShipPlantsSerializer(self.shipment, data={"staff": str(self.second.pk)}, partial=True)
        self.assertFalse(serializer.is_valid())
        self.assertIn("staff", serializer.errors)

    def test_acceptance_notifies_admin_once(self):
        admin = User.objects.create_user(email="admin@example.com", full_name="Quản trị", role=UserRole.ADMIN)
        self.shipment.accepted_by = None
        self.shipment.accepted_at = None
        self.shipment.save()
        client = APIClient()
        client.force_authenticate(self.first.user)
        url = reverse("api_v1:orders:shipment-accept", args=[self.shipment.pk])
        with self.captureOnCommitCallbacks(execute=True):
            self.assertEqual(client.post(url).status_code, 200)
            self.assertEqual(client.post(url).status_code, 200)
        self.assertEqual(Notification.objects.filter(user=admin, kind="SHIPMENT_ACCEPTED").count(), 1)

    def test_delivery_can_explicitly_start_before_scheduled_day(self):
        self.shipment.scheduled_date = timezone.now() + timedelta(days=2)
        self.shipment.save()
        client = APIClient()
        client.force_authenticate(self.first.user)
        url = reverse("api_v1:orders:shipment-start", args=[self.shipment.pk])
        self.assertEqual(client.post(url, {}, format="json").status_code, 409)
        self.assertEqual(client.post(url, {"early": True}, format="json").status_code, 200)
        self.shipment.refresh_from_db()
        self.assertEqual(self.shipment.status, ShipPlants.ShipStatus.SHIPPING)

    def test_history_keeps_reassignments_and_delivery_milestones(self):
        serializer = ShipPlantsSerializer(self.shipment, data={"staff": str(self.second.pk)}, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        self.shipment.refresh_from_db()
        self.shipment.status = ShipPlants.ShipStatus.SHIPPING
        self.shipment.save(update_fields=["status", "updated_at"])
        self.shipment.status = ShipPlants.ShipStatus.DELIVERED_PENDING_CONFIRM
        self.shipment.save(update_fields=["status", "updated_at"])
        history = shipment_history([self.shipment])[0]["events"]
        self.assertEqual(
            [event["staff_name"] for event in history if event["kind"] == ShipmentEvent.Kind.ASSIGNED],
            ["Nhân viên A", "Nhân viên B"],
        )
        self.assertIn(ShipmentEvent.Kind.SHIPPING, [event["kind"] for event in history])
        self.assertIn(ShipmentEvent.Kind.HANDOVER, [event["kind"] for event in history])
