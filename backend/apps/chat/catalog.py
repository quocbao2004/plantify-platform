import re
import unicodedata
from itertools import islice
from urllib.parse import urlsplit

from django.core.cache import cache
from django.db.models import Case, IntegerField, OuterRef, Q, Subquery, Value, When

from apps.catalog.constants.choices import CareLevel
from apps.catalog.models import Media, PlantsDetail
from apps.catalog.querysets import public_plants

from .constants import COLOR_PART, COLOR_TERMS, COLOR_WORD, COLORS
from .text import normalize

CANDIDATE_LIMIT = 8
PLACEMENTS = {
    "desk": ("để bàn", "mini", "de-ban"),
    "indoor": ("trong nhà", "nội thất", "trong-nha", "noi-that"),
    "outdoor": ("ngoài trời", "sân vườn", "ngoai-troi", "san-vuon"),
}

COLOR_SUFFIX = re.compile(rf"\b({COLOR_WORD})(?:\s+(?:tía|tia|thẫm|tham|đậm|dam|nhạt|nhat|đô|do))?$")
PLANT_COLOR = re.compile(
    rf"\b(?:{COLOR_PART}|cây|cay)\s+(?:(?:có|co|sắc|sac|ánh|anh)\s+)?(?:(?:màu|mau)\s+)?({COLOR_WORD})\b"
)


def matches_catalog_color(name, description, color):
    """True when the plant itself (not its pot) has this color: a name ending in it, or "lá/hoa ... đỏ"."""
    name = unicodedata.normalize("NFC", name.casefold()).strip()
    suffix = COLOR_SUFFIX.search(name)
    if suffix and COLOR_TERMS[suffix.group(1)] == color:
        return True
    text = unicodedata.normalize("NFC", description.casefold())
    return any(COLOR_TERMS[match.group(1)] == color for match in PLANT_COLOR.finditer(text))


def find_named_plant(text):
    # The lookup never puts raw message text into a query or a cache key.
    names = cache.get("plantify-chat:public-plant-names")
    if names is None:
        names = {}
        for plant_id, name, slug in public_plants().order_by("id").values_list("id", "name", "slug"):
            for alias in (normalize(name), normalize(slug)):
                if alias and alias not in {"cay", "canh", "co", "la"}:
                    names.setdefault(alias, plant_id)
        cache.set("plantify-chat:public-plant-names", names, 30)

    words = text.split()
    for length in range(min(len(words), 8), 0, -1):
        matches = {
            names[phrase]
            for index in range(len(words) - length + 1)
            if (phrase := " ".join(words[index:index + length])) in names
        }
        if matches:
            return next(iter(matches)) if len(matches) == 1 else None
    return None


def find_candidates(criteria, plant_id=None, *, preferred_ids=(), plants_only=False):
    price_field = "rental_price" if criteria.get("mode") == "rent" else "sale_price"
    variants = PlantsDetail.objects.filter(
        status=PlantsDetail.PlantStatus.AVAILABLE,
        stock_quantity__gt=0,
        **{f"{price_field}__gt": 0},
    )
    if "budget" in criteria:
        comparison = "lt" if criteria.get("budget_exclusive") else "lte"
        variants = variants.filter(**{f"{price_field}__{comparison}": criteria["budget"]})

    eligible = variants.filter(plant_id=OuterRef("pk")).order_by(price_field, "id")
    images = Media.objects.filter(
        plant_detail__plant_id=OuterRef("pk"),
        plant_detail_id__in=variants.order_by().values("id"),
        media_type=Media.MediaType.IMAGE,
    ).order_by("-is_primary", "display_order", "id")
    plants = public_plants().annotate(
        price_vnd=Subquery(eligible.values(price_field)[:1]),
        variant_id=Subquery(eligible.values("id")[:1]),
        image_url=Subquery(images.values("file_url")[:1]),
    ).filter(price_vnd__isnull=False)
    if plant_id is not None:
        plants = plants.filter(pk=plant_id)
    elif plants_only:
        plants = plants.exclude(Q(category__name__icontains="phụ kiện") | Q(category__slug__icontains="phu-kien"))
    if criteria.get("light"):
        plants = plants.filter(light_requirement=criteria["light"])
    if criteria.get("care"):
        plants = plants.filter(care_level=criteria["care"])
    if criteria.get("placement"):
        placement_filter = Q()
        for term in PLACEMENTS[criteria["placement"]]:
            placement_filter |= (
                Q(category__name__icontains=term) | Q(category__slug__icontains=term)
                | Q(name__icontains=term) | Q(slug__icontains=term)
            )
        plants = plants.filter(placement_filter)

    ordering = ["price_vnd", "id"]
    if criteria.get("sort") == "easy":
        plants = plants.annotate(care_order=Case(
            When(care_level=CareLevel.EASY, then=Value(0)),
            When(care_level=CareLevel.MODERATE, then=Value(1)),
            When(care_level=CareLevel.DIFFICULT, then=Value(2)),
            default=Value(3),
            output_field=IntegerField(),
        ))
        ordering.insert(0, "care_order")
    elif preferred_ids and not criteria.get("sort"):
        plants = plants.annotate(relevance=Case(
            *(When(pk=pk, then=Value(index)) for index, pk in enumerate(preferred_ids)),
            default=Value(len(preferred_ids)),
            output_field=IntegerField(),
        ))
        ordering.insert(0, "relevance")
    if color := criteria.get("color"):
        text_match = Q()
        for word in COLORS[color]:
            text_match |= Q(name__icontains=word) | Q(description__icontains=word)
        plants = plants.filter(text_match)
    candidates = plants.order_by(*ordering).values(
        "id", "variant_id", "name", "description", "category__name",
        "care_level", "light_requirement", "price_vnd", "image_url",
    )
    if not color:
        return list(candidates[:CANDIDATE_LIMIT])
    return list(islice((
        item for item in candidates.iterator(chunk_size=64)
        if matches_catalog_color(item["name"], item["description"], color)
    ), CANDIDATE_LIMIT))


def product_card(candidate, mode):
    image_url = candidate["image_url"] or ""
    try:
        parsed = urlsplit(image_url)
        local_image = (
            not parsed.scheme and not parsed.netloc
            and image_url.startswith(("/media/", "/images/home/"))
            and "\\" not in image_url and ".." not in parsed.path.split("/")
        )
        remote_image = parsed.scheme in {"https", "http"} and parsed.hostname and parsed.username is None
        if not (local_image or remote_image):
            image_url = ""
    except ValueError:
        image_url = ""
    return {
        "id": str(candidate["id"]),
        "variant_id": str(candidate["variant_id"]),
        "name": candidate["name"],
        "image_url": image_url,
        "price_vnd": float(candidate["price_vnd"]),
        "mode": mode,
        "care_level": candidate["care_level"],
        "light_requirement": candidate["light_requirement"],
    }
