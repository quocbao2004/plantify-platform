from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import Staff

User = get_user_model()


class StaffSyncAndConfigTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = User.objects.create_superuser(
            email="admin-staff@plantify.vn", password="Password123!", full_name="Admin"
        )
        cls.target_user = User.objects.create_user(
            email="candidate@plantify.vn",
            password="Password123!",
            full_name="Ứng Viên",
            phone="0903000001",
            role=UserRole.CUSTOMER,
        )

    def setUp(self):
        self.client = APIClient()

    def test_promoting_user_to_delivery_creates_staff_and_admin_can_configure_capacity(self):
        self.client.force_authenticate(self.admin)

        promote_resp = self.client.patch(
            reverse("api_v1:accounts:admin-user-detail", args=[self.target_user.id]),
            {"role": UserRole.DELIVERY},
            format="json",
        )
        self.assertEqual(promote_resp.status_code, 200)

        staff = Staff.objects.get(user=self.target_user)
        self.assertTrue(staff.is_available)

        list_resp = self.client.get(reverse("api_v1:accounts:admin-staff-list"))
        self.assertEqual(list_resp.status_code, 200)
        matched = next((s for s in list_resp.data["data"] if s["id"] == str(staff.id)), None)
        self.assertIsNotNone(matched)
        self.assertEqual(matched["active_tasks_today"], 0)

        config_resp = self.client.patch(
            reverse("api_v1:accounts:admin-staff-detail", args=[staff.id]),
            {
                "max_daily_tasks": 12,
                "service_areas": ["Quận 1", "Quận 3"],
                "is_available": True,
            },
            format="json",
        )
        self.assertEqual(config_resp.status_code, 200)
        staff.refresh_from_db()
        self.assertEqual(staff.max_daily_tasks, 12)
        self.assertEqual(staff.service_areas, ["Quận 1", "Quận 3"])

    def test_admin_can_create_new_staff_and_customer_accounts(self):
        self.client.force_authenticate(self.admin)

        create_resp = self.client.post(
            reverse("api_v1:accounts:admin-user-list"),
            {
                "email": "new-shipper@plantify.vn",
                "full_name": "Shipper Mới",
                "phone": "0903999888",
                "password": "Password123!",
                "role": UserRole.DELIVERY,
                "is_active": True,
            },
            format="json",
        )
        self.assertEqual(create_resp.status_code, 201, create_resp.data)
        self.assertEqual(create_resp.data["role"], UserRole.DELIVERY)

        created_user = User.objects.get(email="new-shipper@plantify.vn")
        self.assertTrue(created_user.is_staff)
        self.assertTrue(Staff.objects.filter(user=created_user, is_available=True).exists())

        dup_resp = self.client.post(
            reverse("api_v1:accounts:admin-user-list"),
            {
                "email": "new-shipper@plantify.vn",
                "full_name": "Trùng Email",
                "password": "Password123!",
                "role": UserRole.CUSTOMER,
            },
            format="json",
        )
        self.assertEqual(dup_resp.status_code, 409)

        # Non-admin customer cannot create accounts
        self.client.force_authenticate(self.target_user)
        # Note: target_user has CUSTOMER role at start of this test method
        self.assertEqual(
            self.client.post(
                reverse("api_v1:accounts:admin-user-list"),
                {
                    "email": "blocked@plantify.vn",
                    "full_name": "Blocked",
                    "password": "Password123!",
                },
                format="json",
            ).status_code,
            403,
        )
