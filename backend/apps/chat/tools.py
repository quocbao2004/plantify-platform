"""Functions Gemini can call to look up live store data while answering a customer."""

from uuid import UUID

from django.conf import settings

from apps.catalog.constants.choices import CareLevel, LightRequirement
from apps.catalog.models import PlantsDetail
from apps.catalog.querysets import public_plants

from .catalog import find_candidates, find_named_plant
from .constants import COLORS, MAX_BUDGET, MODES, PLACEMENT_CHOICES
from .knowledge import retrieve_care_passage
from .policies import STORE_POLICIES
from .privacy import redact_for_gemini
from .text import normalize
from .vector_index import retrieve_semantic

SEARCH_LIMIT = 6
LIGHT_LABELS = {
    LightRequirement.LOW_LIGHT: "chịu được ít sáng",
    LightRequirement.MEDIUM_LIGHT: "ánh sáng gián tiếp / bán râm",
    LightRequirement.BRIGHT_DIRECT: "cần nhiều nắng",
}
CARE_LABELS = {CareLevel.EASY: "dễ chăm", CareLevel.MODERATE: "độ khó trung bình", CareLevel.DIFFICULT: "khó chăm"}

DECLARATIONS = [
    {
        "name": "search_products",
        "description": (
            "Tìm sản phẩm ĐANG CÒN HÀNG trong cửa hàng theo nhu cầu của khách. Gọi mỗi khi cần gợi ý, so sánh hay kiểm tra "
            "cửa hàng có cây phù hợp không. Kết quả có giá hiện tại. Chỉ truyền các bộ lọc khách đã nêu rõ."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Mô tả nhu cầu bằng lời, ví dụ 'cây lọc không khí cho phòng ngủ', 'quà tặng mẹ', 'kim tiền'."},
                "mode": {"type": "string", "enum": list(MODES), "description": "buy = mua, rent = thuê theo tháng. Mặc định buy."},
                "max_budget": {"type": "integer", "description": "Ngân sách tối đa (VND) cho một cây."},
                "light": {"type": "string", "enum": list(LightRequirement.values), "description": "Điều kiện ánh sáng nơi đặt cây."},
                "care": {"type": "string", "enum": list(CareLevel.values), "description": "Độ khó chăm sóc mong muốn."},
                "placement": {"type": "string", "enum": list(PLACEMENT_CHOICES), "description": "desk = để bàn, indoor = trong nhà, outdoor = ngoài trời/ban công."},
                "color": {"type": "string", "enum": list(COLORS), "description": "Màu lá/hoa khách yêu cầu."},
                "sort": {"type": "string", "enum": ["relevance", "price", "easy"], "description": "price = rẻ nhất trước, easy = dễ chăm nhất trước."},
                "exclude_ids": {"type": "array", "items": {"type": "string"}, "description": "id các sản phẩm đã giới thiệu, khi khách muốn xem lựa chọn khác."},
                "include_accessories": {"type": "boolean", "description": "true nếu khách tìm chậu/phụ kiện."},
            },
        },
    },
    {
        "name": "get_product_detail",
        "description": (
            "Xem chi tiết một sản phẩm: mô tả, hướng dẫn chăm sóc của cửa hàng, các kích thước/chiều cao, giá bán, giá thuê, còn hàng hay không. "
            "Gọi khi khách hỏi cụ thể về một cây (giá, size, cách chăm, có hợp chỗ nào không...)."
        ),
        "parameters": {
            "type": "object",
            "properties": {
                "product_id": {"type": "string", "description": "id lấy từ kết quả search_products nếu có."},
                "name": {"type": "string", "description": "Tên cây khách nhắc tới, dùng khi chưa có id."},
            },
        },
    },
    {
        "name": "get_care_knowledge",
        "description": "Tra tài liệu chăm sóc cây đã kiểm duyệt (lá vàng, tưới nước, ánh sáng, thay chậu, bón phân, sâu hại...).",
        "parameters": {
            "type": "object",
            "properties": {"question": {"type": "string", "description": "Vấn đề chăm sóc khách đang hỏi."}},
            "required": ["question"],
        },
    },
    {
        "name": "get_store_policy",
        "description": "Tra chính sách cửa hàng. Luôn gọi trước khi trả lời về đặt hàng, thanh toán, giao hàng hay dịch vụ thuê cây.",
        "parameters": {
            "type": "object",
            "properties": {"topic": {"type": "string", "enum": list(STORE_POLICIES)}},
            "required": ["topic"],
        },
    },
]


def parse_uuid(value):
    try:
        return UUID(str(value))
    except (TypeError, ValueError, AttributeError):
        return None


class ToolSession:
    """Runs the tools for one chat message and remembers what they revealed."""

    def __init__(self, context=None):
        self.context = dict(context or {})
        self.products = {}  # id -> candidate row, every product the tools returned
        self.sources = []

    def run(self, name, args):
        handler = getattr(self, f"tool_{name}", None) if name in {item["name"] for item in DECLARATIONS} else None
        if handler is None or not isinstance(args, dict):
            return {"error": "Công cụ không tồn tại."}
        return handler(**{key: value for key, value in args.items() if isinstance(key, str)})

    def remember(self, candidates, mode):
        for candidate in candidates:
            self.products[str(candidate["id"])] = {**candidate, "mode": mode}

    @staticmethod
    def summary(candidate, mode):
        item = {
            "id": str(candidate["id"]),
            "ten": candidate["name"],
            "danh_muc": candidate["category__name"],
            "mo_ta": redact_for_gemini(candidate["description"])[:300],
            "gia_vnd": int(candidate["price_vnd"]),
            "hinh_thuc": "thuê theo tháng" if mode == "rent" else "mua",
        }
        if label := LIGHT_LABELS.get(candidate["light_requirement"]):
            item["anh_sang"] = label
        if label := CARE_LABELS.get(candidate["care_level"]):
            item["do_kho"] = label
        return item

    def tool_search_products(self, query="", mode="buy", max_budget=None, light=None, care=None, placement=None,
                             color=None, sort="relevance", exclude_ids=(), include_accessories=False, **_):
        criteria = {"mode": mode if mode in MODES else "buy"}
        if type(max_budget) in (int, float) and 0 < max_budget <= MAX_BUDGET:
            criteria["budget"] = int(max_budget)
        for key, value, allowed in (
            ("light", light, LightRequirement.values), ("care", care, CareLevel.values),
            ("placement", placement, PLACEMENT_CHOICES), ("color", color, COLORS), ("sort", sort, ("price", "easy")),
        ):
            if value in allowed:
                criteria[key] = value

        query = redact_for_gemini(query if isinstance(query, str) else "")[:300]
        preferred = ()
        if query:
            named = find_named_plant(normalize(query))
            _, semantic = retrieve_semantic(query)
            preferred = tuple(dict.fromkeys(([named] if named else []) + list(semantic)))
        excluded = {str(value) for value in exclude_ids or () if isinstance(value, str)}

        rows = find_candidates(criteria, preferred_ids=preferred, plants_only=not include_accessories)
        rows = [row for row in rows if str(row["id"]) not in excluded][:SEARCH_LIMIT]
        self.remember(rows, criteria["mode"])
        self.context.update({key: value for key, value in criteria.items()})
        self.context.pop("product_id", None)
        if "budget" not in criteria:
            self.context.pop("budget", None)
        return {
            "so_ket_qua": len(rows),
            "san_pham": [self.summary(row, criteria["mode"]) for row in rows],
            **({} if rows else {"ghi_chu": "Không có sản phẩm còn hàng khớp bộ lọc. Có thể thử nới bộ lọc."}),
        }

    def tool_get_product_detail(self, product_id=None, name=None, **_):
        plant_id = parse_uuid(product_id)
        if plant_id is None and isinstance(name, str):
            plant_id = find_named_plant(normalize(name[:200]))
        plant = public_plants().filter(pk=plant_id).values(
            "id", "name", "description", "care_guide", "category__name", "light_requirement", "care_level",
        ).first() if plant_id else None
        if not plant:
            return {"error": "Không tìm thấy sản phẩm này trong cửa hàng. Hãy dùng search_products."}

        variants = []
        for variant in PlantsDetail.objects.filter(plant_id=plant["id"]).order_by("sale_price", "id").values(
            "size", "height", "sale_price", "rental_price", "stock_quantity", "status",
        ):
            in_stock = variant["status"] == PlantsDetail.PlantStatus.AVAILABLE and variant["stock_quantity"] > 0
            item = {"kich_thuoc": variant["size"] or "tiêu chuẩn", "con_hang": in_stock}
            if variant["height"]:
                item["chieu_cao_cm"] = float(variant["height"])
            if variant["sale_price"]:
                item["gia_ban_vnd"] = int(variant["sale_price"])
            if variant["rental_price"]:
                item["gia_thue_thang_vnd"] = int(variant["rental_price"])
            variants.append(item)

        mode = self.context.get("mode", "buy")
        card = find_candidates({"mode": mode}, plant["id"])
        if not card and mode == "rent":
            mode, card = "buy", find_candidates({"mode": "buy"}, plant["id"])
        self.remember(card, mode)
        self.context["product_id"] = plant["id"]
        result = {
            "id": str(plant["id"]),
            "ten": plant["name"],
            "danh_muc": plant["category__name"],
            "mo_ta": redact_for_gemini(plant["description"])[:800],
            "huong_dan_cham_soc_cua_shop": redact_for_gemini(plant["care_guide"])[:1200] or None,
            "anh_sang": LIGHT_LABELS.get(plant["light_requirement"]),
            "do_kho": CARE_LABELS.get(plant["care_level"]),
            "cac_phien_ban": variants,
        }
        return {key: value for key, value in result.items() if value not in (None, "")}

    def tool_get_care_knowledge(self, question="", **_):
        question = redact_for_gemini(question if isinstance(question, str) else "")[:300]
        passage = retrieve_care_passage(question) or retrieve_semantic(question)[0] if question else None
        if not passage:
            return {"tim_thay": False, "ghi_chu": "Không có tài liệu phù hợp; có thể dùng kiến thức chung, nói rõ là gợi ý chung."}
        source = {"title": passage.title, "publisher": passage.publisher, "url": passage.url}
        if source not in self.sources:
            self.sources.append(source)
        return {"tim_thay": True, "tieu_de": passage.title, "noi_dung": passage.text, "nguon": passage.publisher}

    def tool_get_store_policy(self, topic="", **_):
        if topic not in STORE_POLICIES:
            return {"error": "Chủ đề không hợp lệ.", "chu_de_hop_le": list(STORE_POLICIES)}
        content = STORE_POLICIES[topic]
        if topic == "shipping":
            fee = int(getattr(settings, "CHECKOUT_SHIPPING_FEE_VND", 0) or 0)
            purchase = f"Đơn mua: phí giao cố định {fee:,}đ mỗi đơn".replace(",", ".") if fee else "Đơn mua: miễn phí giao"
            content = f"{purchase}, hiển thị ở bước thanh toán. {content}"
        return {"chu_de": topic, "noi_dung": content}
