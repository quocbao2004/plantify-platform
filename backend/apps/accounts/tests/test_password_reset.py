import re

from django.core import mail
from django.core.cache import cache
from django.test import override_settings
from rest_framework.test import APITestCase

from apps.accounts.constants.messages import (
    PASSWORD_CURRENT_WRONG_ERROR,
    PASSWORD_RESET_LINK_INVALID_ERROR,
    PASSWORD_RESET_SENT_MESSAGE,
)
from apps.accounts.models import User

FORGOT_URL = "/api/v1/accounts/auth/password/forgot/"
RESET_URL = "/api/v1/accounts/auth/password/reset/"
CHANGE_URL = "/api/v1/accounts/me/password/"
LOGIN_URL = "/api/v1/accounts/auth/login/"
OLD_PASSWORD = "Garden!Sunset2026"
NEW_PASSWORD = "Fern#Morning2027"


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"],
    FRONTEND_URL="https://shop.example",
)
class PasswordResetTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(
            email="la.xanh@example.com", password=OLD_PASSWORD, full_name="Lá Xanh", phone="0912000111"
        )

    def link_params(self):
        body = mail.outbox[-1].body
        match = re.search(r"https://shop\.example/reset-password\?uid=([\w-]+)&token=([\w-]+)", body)
        self.assertIsNotNone(match, body)
        return {"uid": match.group(1), "token": match.group(2)}

    def login(self, password):
        return self.client.post(LOGIN_URL, {"email": self.user.email, "password": password}, format="json")

    def test_reset_link_sets_a_new_password_once(self):
        response = self.client.post(FORGOT_URL, {"email": "LA.XANH@example.com"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, [self.user.email])

        params = self.link_params()
        response = self.client.post(RESET_URL, {**params, "new_password": NEW_PASSWORD}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(self.login(NEW_PASSWORD).status_code, 200)
        self.assertEqual(self.login(OLD_PASSWORD).status_code, 401)

        # The same link cannot be used twice.
        again = self.client.post(RESET_URL, {**params, "new_password": "Another#Leaf2028"}, format="json")
        self.assertEqual(again.status_code, 400)
        self.assertIn(PASSWORD_RESET_LINK_INVALID_ERROR, str(again.data))

    def test_unknown_email_gets_the_same_answer_and_no_mail(self):
        known = self.client.post(FORGOT_URL, {"email": self.user.email}, format="json")
        unknown = self.client.post(FORGOT_URL, {"email": "nobody@example.com"}, format="json")
        self.assertEqual(known.status_code, unknown.status_code)
        self.assertEqual(unknown.data["message"], PASSWORD_RESET_SENT_MESSAGE)
        self.assertEqual(len(mail.outbox), 1)

    def test_repeated_requests_within_a_minute_send_one_mail(self):
        self.client.post(FORGOT_URL, {"email": self.user.email}, format="json")
        self.client.post(FORGOT_URL, {"email": self.user.email}, format="json")
        self.assertEqual(len(mail.outbox), 1)

    def test_locked_account_gets_no_mail(self):
        User.objects.filter(pk=self.user.pk).update(is_active=False)
        self.client.post(FORGOT_URL, {"email": self.user.email}, format="json")
        self.assertEqual(len(mail.outbox), 0)

    def test_tampered_token_and_weak_password_are_refused(self):
        self.client.post(FORGOT_URL, {"email": self.user.email}, format="json")
        params = self.link_params()
        bad = self.client.post(RESET_URL, {**params, "token": "abc-123", "new_password": NEW_PASSWORD}, format="json")
        self.assertEqual(bad.status_code, 400)
        weak = self.client.post(RESET_URL, {**params, "new_password": "12345678"}, format="json")
        self.assertEqual(weak.status_code, 400)
        self.assertIn("new_password", str(weak.data))
        self.assertEqual(self.login(OLD_PASSWORD).status_code, 200)

    def test_signed_in_user_changes_password_with_the_current_one(self):
        self.client.force_authenticate(self.user)
        wrong = self.client.post(
            CHANGE_URL, {"current_password": "wrong-pass", "new_password": NEW_PASSWORD}, format="json"
        )
        self.assertEqual(wrong.status_code, 400)
        self.assertIn(PASSWORD_CURRENT_WRONG_ERROR, str(wrong.data))

        ok = self.client.post(
            CHANGE_URL, {"current_password": OLD_PASSWORD, "new_password": NEW_PASSWORD}, format="json"
        )
        self.assertEqual(ok.status_code, 200, ok.data)
        self.client.force_authenticate(None)
        self.assertEqual(self.login(NEW_PASSWORD).status_code, 200)

    def test_change_password_needs_sign_in(self):
        response = self.client.post(
            CHANGE_URL, {"current_password": OLD_PASSWORD, "new_password": NEW_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, 401)
