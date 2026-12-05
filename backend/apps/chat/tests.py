import json
from ipaddress import ip_network
from types import SimpleNamespace
from unittest.mock import patch

import requests
from django.core.cache import cache, caches
from django.db import connection
from django.test import TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework.test import APIClient

from apps.catalog.models import Category, Media, Plants, PlantsDetail

from .policies import STORE_POLICIES


def gemini_response(*parts, status=200):
    body = {"candidates": [{"finishReason": "STOP", "content": {"role": "model", "parts": list(parts)}}]}
    return SimpleNamespace(status_code=status, json=lambda: body)


def tool_call(name, args, call_id="call-1"):
    return gemini_response({"functionCall": {"name": name, "args": args, "id": call_id}, "thoughtSignature": "sig"})


def final(reply, product_ids=()):
    return gemini_response({"text": json.dumps({"reply": reply, "product_ids": list(product_ids)})})


def tool_results(provider, call_index):
    parts = provider.call_args_list[call_index].kwargs["json"]["contents"][-1]["parts"]
    return [part["functionResponse"]["response"]["result"] for part in parts]


@override_settings(CHAT_ENABLED=True, CHAT_REDIS_URL="", CHAT_TRUSTED_PROXIES=(), GEMINI_API_KEY="", TESTING=True)
class ChatTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        desk = Category.objects.create(name="Cây để bàn")
        hidden_category = Category.objects.create(name="Kho nội bộ", is_active=False)
        cls.fern = Plants.objects.create(
            name="Dương xỉ", category=desk, light_requirement="LOW_LIGHT", care_level="MODERATE",
            care_guide="Tưới khi mặt đất bắt đầu khô.",
        )
        cls.fern_variant = PlantsDetail.objects.create(
            plant=cls.fern, sku="DX-1", size="S", height=30, sale_price=190000, stock_quantity=3,
        )
        Media.objects.create(plant_detail=cls.fern_variant, file_url="/media/fern.webp", is_primary=True)
        PlantsDetail.objects.create(plant=cls.fern, sku="DX-OLD", size="L", sale_price=10000, stock_quantity=0)

        cls.money = Plants.objects.create(name="Kim tiền", category=desk, light_requirement="LOW_LIGHT", care_level="EASY")
        PlantsDetail.objects.create(plant=cls.money, sku="KT-1", sale_price=240000, rental_price=80000, stock_quantity=1)

        boundary = Plants.objects.create(name="Thiết mộc lan", category=desk, light_requirement="LOW_LIGHT")
        PlantsDetail.objects.create(plant=boundary, sku="TML-1", sale_price=300000, stock_quantity=1)

        cls.hidden = {}
        for name, category, active, detail_status, stock in (
            ("Nha đam", desk, False, "AVAILABLE", 4),
            ("Phát tài", hidden_category, True, "AVAILABLE", 4),
            ("Sen đá", desk, True, "SOLD", 4),
            ("Lưỡi hổ", desk, True, "AVAILABLE", 0),
        ):
            plant = Plants.objects.create(name=name, category=category, is_active=active, light_requirement="LOW_LIGHT")
            PlantsDetail.objects.create(plant=plant, sku=name, sale_price=25000, status=detail_status, stock_quantity=stock)
            cls.hidden[name] = plant

    def setUp(self):
        cache.clear()
        caches["chat"].clear()
        self.url = reverse("api_v1:chat:message")
        self.client = APIClient()

    def post(self, message, context=None, history=None):
        body = {"message": message, "context": context or {}}
        if history is not None:
            body["history"] = history
        return self.client.post(self.url, body, format="json")

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_small_talk_is_answered_by_gemini_without_tools(self, provider):
        for message in ("xin chào", "cảm ơn nhé", "kể chuyện cười đi"):
            provider.return_value = final(f"Trả lời tự nhiên cho: {message}")
            with self.subTest(message=message):
                response = self.post(message).json()
                self.assertEqual(response["reply"], f"Trả lời tự nhiên cho: {message}")
                self.assertEqual(response["products"], [])
                payload = provider.call_args.kwargs["json"]
                self.assertEqual(payload["contents"], [{"role": "user", "parts": [{"text": message}]}])
                self.assertEqual(
                    {tool["name"] for tool in payload["tools"][0]["functionDeclarations"]},
                    {"search_products", "get_product_detail", "get_care_knowledge", "get_store_policy"},
                )
                self.assertFalse(provider.call_args.kwargs["allow_redirects"])
                self.assertEqual(provider.call_args.kwargs["headers"], {"x-goog-api-key": "fake-test-key"})

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_search_tool_returns_only_public_stock_within_budget(self, provider):
        provider.side_effect = [
            tool_call("search_products", {"max_budget": 300000, "light": "LOW_LIGHT", "placement": "desk"}),
            final("Kim tiền (240.000đ) rất hợp góc ít sáng.", [str(self.money.pk)]),
        ]
        with CaptureQueriesContext(connection) as queries:
            response = self.post("Cây để bàn ít sáng tầm 300k").json()
        results = tool_results(provider, 1)[0]
        self.assertEqual([(item["ten"], item["gia_vnd"]) for item in results["san_pham"]], [
            ("Dương xỉ", 190000), ("Kim tiền", 240000), ("Thiết mộc lan", 300000),
        ])
        second = provider.call_args_list[1].kwargs["json"]["contents"]
        self.assertEqual(second[1], {"role": "model", "parts": [{
            "functionCall": {"name": "search_products", "args": {
                "max_budget": 300000, "light": "LOW_LIGHT", "placement": "desk",
            }, "id": "call-1"}, "thoughtSignature": "sig",
        }]})
        self.assertEqual(second[2]["parts"][0]["functionResponse"]["id"], "call-1")
        self.assertEqual(response["reply"], "Kim tiền (240.000đ) rất hợp góc ít sáng.")
        self.assertEqual([(item["name"], item["price_vnd"], item["mode"]) for item in response["products"]], [
            ("Kim tiền", 240000, "buy"),
        ])
        self.assertEqual(response["context"], {"mode": "buy", "budget": 300000, "light": "LOW_LIGHT", "placement": "desk"})
        for query in queries:
            self.assertNotRegex(query["sql"].lower(), r"purchase_orders|payment|accounts_user|auth_user")

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_follow_up_uses_history_and_excludes_shown_products(self, provider):
        provider.side_effect = [
            tool_call("search_products", {"exclude_ids": [str(self.money.pk)], "mode": "rent"}),
            final("Hiện chưa có cây cho thuê nào khác.", []),
        ]
        history = [
            {"role": "user", "text": "Cây cho thuê"},
            {"role": "assistant", "text": "Bạn xem Kim tiền nhé.", "products": [{"id": str(self.money.pk), "name": "Kim tiền"}]},
        ]
        response = self.post("còn cây nào khác không?", history=history).json()
        contents = provider.call_args_list[0].kwargs["json"]["contents"]
        self.assertEqual([turn["role"] for turn in contents[:3]], ["user", "model", "user"])
        self.assertEqual(contents[2]["parts"][0]["text"], "còn cây nào khác không?")
        self.assertIn(f"Kim tiền (id {self.money.pk})", contents[1]["parts"][0]["text"])
        self.assertEqual(tool_results(provider, 1)[0]["san_pham"], [])
        self.assertEqual(response["products"], [])

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_product_detail_tool_lists_variants_care_guide_and_shows_the_card(self, provider):
        provider.side_effect = [
            tool_call("get_product_detail", {"name": "dương xỉ"}),
            final("Dương xỉ size S cao 30cm giá 190.000đ, tưới khi mặt đất bắt đầu khô nhé."),
        ]
        response = self.post("Dương xỉ có size nào, tưới thế nào?").json()
        detail = tool_results(provider, 1)[0]
        self.assertEqual(detail["huong_dan_cham_soc_cua_shop"], "Tưới khi mặt đất bắt đầu khô.")
        self.assertEqual(detail["cac_phien_ban"], [
            {"kich_thuoc": "L", "con_hang": False, "gia_ban_vnd": 10000},
            {"kich_thuoc": "S", "con_hang": True, "chieu_cao_cm": 30.0, "gia_ban_vnd": 190000},
        ])
        # The reply names the plant, so its card is shown even though product_ids was empty.
        self.assertEqual([item["name"] for item in response["products"]], ["Dương xỉ"])
        self.assertEqual(response["products"][0]["image_url"], "/media/fern.webp")
        self.assertEqual(response["products"][0]["variant_id"], str(self.fern_variant.pk))
        self.assertEqual(response["context"]["product_id"], str(self.fern.pk))

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_tools_never_reveal_hidden_products_and_unknown_ids_are_dropped(self, provider):
        hidden_id = str(self.hidden["Phát tài"].pk)
        provider.side_effect = [
            tool_call("get_product_detail", {"product_id": hidden_id}),
            final("Mình chưa thấy cây này.", [hidden_id, "not-a-product"]),
        ]
        response = self.post("Phát tài giá bao nhiêu?").json()
        self.assertIn("error", tool_results(provider, 1)[0])
        self.assertEqual(response["products"], [])

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_policy_and_care_tools_ground_answers_and_sources(self, provider):
        provider.side_effect = [
            gemini_response(
                {"functionCall": {"name": "get_store_policy", "args": {"topic": "rental_deposit"}, "id": "a"}},
                {"functionCall": {"name": "get_care_knowledge", "args": {"question": "lá ngả vàng"}, "id": "b"}},
                {"functionCall": {"name": "get_store_policy", "args": {"topic": "secret"}, "id": "c"}},
            ),
            final("Cọc bằng mức lớn hơn giữa 1 tháng thuê và 30% giá bán."),
        ]
        response = self.post("Thuê thì cọc thế nào, và lá ngả vàng là sao?").json()
        policy, care, invalid = tool_results(provider, 1)
        self.assertEqual(policy["noi_dung"], STORE_POLICIES["rental_deposit"])
        self.assertEqual(care["tieu_de"], "Lá cây chuyển vàng")
        self.assertIn("error", invalid)
        self.assertEqual(response["sources"], [{
            "title": "Lá cây chuyển vàng",
            "publisher": "University of Maryland Extension",
            "url": "https://extension.umd.edu/resource/yellowing-leaves-indoor-plants",
        }])

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_tool_loop_is_bounded_and_forces_a_final_answer(self, provider):
        provider.side_effect = [tool_call("search_products", {}) for _ in range(4)] + [final("Đây là gợi ý của mình.")]
        response = self.post("gợi ý cây").json()
        self.assertEqual(response["reply"], "Đây là gợi ý của mình.")
        self.assertEqual(provider.call_count, 5)
        modes = [call.kwargs["json"]["toolConfig"]["functionCallingConfig"]["mode"] for call in provider.call_args_list]
        self.assertEqual(modes, ["AUTO"] * 4 + ["NONE"])

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_personal_details_are_redacted_before_reaching_gemini(self, provider):
        provider.return_value = final("Mình gợi ý vài cây ít sáng nhé.")
        history = [{"role": "user", "text": "Tôi tên Nguyễn Văn A"}, {"role": "assistant", "text": "Chào bạn."}]
        response = self.post("gợi ý cây ít sáng. qa-person@example.org, 0901234567", history=history).json()
        wire = json.dumps(provider.call_args.kwargs["json"], ensure_ascii=False)
        for secret in ("qa-person", "0901234567", "Nguyễn Văn A"):
            self.assertNotIn(secret, wire)
        self.assertIn("gợi ý cây ít sáng", wire)
        self.assertNotIn("qa-person", json.dumps(response))

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_reply_is_sanitized_and_transient_errors_are_retried(self, provider):
        provider.side_effect = [
            gemini_response(status=503),
            final("**Dương xỉ** giá 190.000đ, xem https://evil.example nhé."),
        ]
        with patch("apps.chat.gemini.time.sleep"):
            response = self.post("Gợi ý cây dưới 300k").json()
        self.assertEqual(response["reply"], "Dương xỉ giá 190.000đ, xem  nhé.")
        self.assertEqual(provider.call_count, 2)

    @override_settings(GEMINI_API_KEY="fake-test-key")
    @patch("apps.chat.gemini.requests.post")
    def test_gemini_failure_falls_back_to_catalog_search(self, provider):
        provider.side_effect = requests.Timeout("provider-secret-that-must-not-be-logged")
        with self.assertLogs("plantify", level="WARNING") as logs:
            response = self.post("Cây để bàn ít sáng dưới 300k")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(logs.output, ["WARNING:plantify:Gemini chat response unavailable (Timeout)"])
        self.assertIn("Trợ lý AI đang tạm bận", response.json()["reply"])
        self.assertEqual([item["name"] for item in response.json()["products"]], ["Dương xỉ", "Kim tiền"])

    def test_without_gemini_key_the_fallback_still_filters_the_catalog(self):
        self.client.credentials(HTTP_AUTHORIZATION="Bearer ignored-by-public-chat")
        response = self.post("Cây để bàn ít sáng dưới 300k")
        self.assertEqual(response["Cache-Control"], "no-store")
        products = response.json()["products"]
        self.assertEqual([(product["name"], product["price_vnd"]) for product in products], [
            ("Dương xỉ", 190000), ("Kim tiền", 240000),
        ])
        rental = self.post("Gợi ý cây cho thuê").json()["products"]
        self.assertEqual([(item["name"], item["price_vnd"], item["mode"]) for item in rental], [("Kim tiền", 80000, "rent")])
        self.assertEqual(self.post("xin chào").json()["products"], [])

    def test_color_fallback_returns_only_plants_with_verified_color_in_stock(self):
        accessory = Category.objects.create(name="Chậu & phụ kiện")
        pot = Plants.objects.create(name="Chậu đỏ", description="Chậu gốm màu đỏ.", category=accessory)
        PlantsDetail.objects.create(plant=pot, sku="RED-POT", sale_price=65000, stock_quantity=5)
        matching = Plants.objects.create(name="Hồng môn", description="Lá xanh, hoa đỏ.", category=self.fern.category)
        PlantsDetail.objects.create(plant=matching, sku="RED-FLOWER", sale_price=280000, stock_quantity=2)
        response = self.post("Có cây nào màu đỏ không?").json()
        self.assertEqual([item["name"] for item in response["products"]], ["Hồng môn"])

    @override_settings(GEMINI_API_KEY="fake-test-key", CHAT_GEMINI_DAILY_LIMIT=1)
    @patch("apps.chat.gemini.requests.post")
    def test_gemini_daily_limit_falls_back(self, provider):
        provider.return_value = final("Chào bạn!")
        self.assertEqual(self.post("xin chào").json()["reply"], "Chào bạn!")
        self.assertIn("Trợ lý AI đang tạm bận", self.post("xin chào").json()["reply"])
        self.assertEqual(provider.call_count, 1)

    @override_settings(CHAT_REQUESTS_PER_MINUTE=2)
    def test_request_limits_use_remote_address_and_rejections_are_not_cached(self):
        long_message = self.post("a" * 501)
        self.assertEqual(long_message.status_code, 400)
        oversized_body = self.post("a" * 33000)
        self.assertEqual(oversized_body.status_code, 413)
        malformed = self.client.post(self.url, '{"message":', content_type="application/json")
        self.assertEqual(malformed.status_code, 400)
        limited = self.client.post(
            self.url, {"message": "Chào"}, format="json", HTTP_X_FORWARDED_FOR="203.0.113.35",
        )
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited["Cache-Control"], "no-store")
        other_ip = self.client.post(self.url, {"message": "Chào"}, format="json", REMOTE_ADDR="203.0.113.35")
        self.assertEqual(other_ip.status_code, 200)

    @override_settings(CHAT_REQUESTS_PER_MINUTE=1, CHAT_TRUSTED_PROXIES=(ip_network("10.0.0.0/24"),))
    def test_trusted_proxy_uses_real_client_address_before_untrusted_forwarded_hops(self):
        def via_proxy(forwarded):
            return self.client.post(self.url, {"message": "Chào"}, format="json",
                                    REMOTE_ADDR="10.0.0.4", HTTP_X_FORWARDED_FOR=forwarded)

        self.assertEqual(via_proxy("203.0.113.9, 10.0.0.3").status_code, 200)
        self.assertEqual(via_proxy("192.0.2.1, 203.0.113.9, 10.0.0.3").status_code, 429)
        self.assertEqual(via_proxy("203.0.113.10, 10.0.0.3").status_code, 200)
