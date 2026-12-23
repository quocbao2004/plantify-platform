from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.accounts.constants.choices import UserRole
from apps.accounts.models import User
from apps.consultations.constants import (
    CONSULT_RATE_LIMIT_MAX_REQUESTS,
    ConsultationStatus,
    ConsultationTopic,
)
from apps.consultations.models import ConsultationRequest


class ConsultationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.create_url = reverse("api_v1:consultations:consultation-create")
        self.mine_url = reverse("api_v1:consultations:consultation-mine")
        self.admin_list_url = reverse("api_v1:consultations:admin-consultation-list")
        self.admin_summary_url = reverse("api_v1:consultations:admin-consultation-summary")

        self.customer = User.objects.create_user(
            email="customer_consult@example.com",
            password="Password123!",
            full_name="Khách Hàng A",
            phone="0912345670",
            role=UserRole.CUSTOMER,
        )
        self.admin = User.objects.create_user(
            email="admin_consult@example.com",
            password="Password123!",
            full_name="Quản Trị Viên",
            phone="0912345671",
            role=UserRole.ADMIN,
            is_staff=True,
        )

    def _valid_payload(self, phone="0912345678"):
        return {
            "customer_name": "Nguyễn Văn A",
            "phone": phone,
            "email": "test@example.com",
            "topic": ConsultationTopic.BUY,
            "notes": "Tôi muốn tư vấn cây đặt phòng khách ít nắng, cao khoảng 1m2.",
            "form_elapsed_seconds": 5,
        }

    def test_guest_can_submit_consultation(self):
        res = self.client.post(self.create_url, self._valid_payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["request_code"].startswith("TV-"))
        self.assertEqual(res.data["status"], ConsultationStatus.PENDING)

    def test_honeypot_blocks_bot(self):
        payload = self._valid_payload()
        payload["website"] = "https://spam.example.com"
        res = self.client.post(self.create_url, payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_phone_cooldown_blocks_duplicate_submission(self):
        res1 = self.client.post(self.create_url, self._valid_payload("0988111222"), format="json")
        self.assertEqual(res1.status_code, status.HTTP_201_CREATED)

        res2 = self.client.post(self.create_url, self._valid_payload("0988111222"), format="json")
        self.assertEqual(res2.status_code, status.HTTP_409_CONFLICT)

    def test_ip_rate_limit_five_per_hour(self):
        for i in range(CONSULT_RATE_LIMIT_MAX_REQUESTS):
            res = self.client.post(
                self.create_url,
                self._valid_payload(f"098811120{i}"),
                format="json",
            )
            self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        blocked = self.client.post(
            self.create_url,
            self._valid_payload("0988111299"),
            format="json",
        )
        self.assertEqual(blocked.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_user_can_list_and_cancel_pending_consultation(self):
        self.client.force_authenticate(user=self.customer)
        create_res = self.client.post(self.create_url, self._valid_payload("0912345670"), format="json")
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        consult_id = create_res.data["id"]

        mine_res = self.client.get(self.mine_url)
        self.assertEqual(mine_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mine_res.data["pagination"]["count"], 1)

        cancel_url = reverse("api_v1:consultations:consultation-cancel", kwargs={"pk": consult_id})
        cancel_res = self.client.post(cancel_url, {"reason": "Đã tự chọn được cây"}, format="json")
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)
        self.assertEqual(cancel_res.data["status"], ConsultationStatus.CANCELLED)

    def test_admin_workflow_and_state_machine(self):
        consult = ConsultationRequest.objects.create(
            request_code="TV-20261223-TEST01",
            user=self.customer,
            customer_name="Khách Hàng A",
            phone="0912345670",
            topic=ConsultationTopic.RENT,
            notes="Cần thuê 5 chậu cây cho văn phòng 40m2.",
        )

        self.client.force_authenticate(user=self.admin)
        summary_res = self.client.get(self.admin_summary_url)
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data["pending"], 1)

        detail_url = reverse(
            "api_v1:consultations:admin-consultation-detail",
            kwargs={"pk": consult.id},
        )
        res_start = self.client.patch(
            detail_url,
            {"status": ConsultationStatus.IN_PROGRESS, "internal_note": "Đã gọi lần 1"},
            format="json",
        )
        self.assertEqual(res_start.status_code, status.HTTP_200_OK)
        self.assertEqual(res_start.data["status"], ConsultationStatus.IN_PROGRESS)

        res_complete = self.client.patch(
            detail_url,
            {
                "status": ConsultationStatus.COMPLETED,
                "consultation_result": "Đề xuất 5 chậu Lưỡi Hổ size M.",
            },
            format="json",
        )
        self.assertEqual(res_complete.status_code, status.HTTP_200_OK)
        self.assertEqual(res_complete.data["status"], ConsultationStatus.COMPLETED)

        # Cannot transition back to PENDING once COMPLETED
        res_invalid = self.client.patch(
            detail_url,
            {"status": ConsultationStatus.PENDING},
            format="json",
        )
        self.assertEqual(res_invalid.status_code, status.HTTP_400_BAD_REQUEST)
