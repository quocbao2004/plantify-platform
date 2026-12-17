"""Create a repeatable catalog demo (categories, plants, sizes, photos, rental plants)
without replacing existing business data."""

from collections import Counter

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from apps.catalog.constants.choices import CareLevel, LightRequirement, PlantServiceType
from apps.catalog.models import Category, Media, PlantAsset, Plants, PlantsDetail

# Ảnh nằm sẵn trong frontend/public, giao diện dùng thẳng đường dẫn này nên không phải chép file.
IMAGE_PREFIX = "/images/home/"
CATEGORY_IMAGES = {
    "cay-trong-nha": "category-indoor.webp",
    "cay-de-ban": "category-desktop.webp",
    "cay-ban-cong": "category-balcony.webp",
    "chau-phu-kien": "category-accessories.webp",
}
# Mỗi cỡ cây có vài cây cụ thể (gắn mã) để thử được luồng cho thuê.
ASSETS_PER_VARIANT = 2


CATEGORIES = (
    ("cay-trong-nha", "Cây trong nhà", "Cho góc sống thêm xanh"),
    ("cay-de-ban", "Cây để bàn", "Nhỏ xinh, nhiều cảm hứng"),
    ("cay-ban-cong", "Cây ban công", "Đón nắng, đón an yên"),
    ("chau-phu-kien", "Chậu & phụ kiện", "Một chiếc chậu, một nét riêng"),
)

PRODUCTS = (
    {
        "slug": "trau-ba-la-xe", "name": "Trầu bà lá xẻ", "category": "cay-trong-nha",
        "description": "Tán lá xanh với những đường xẻ tự nhiên, tạo điểm nhấn cho phòng khách và góc làm việc.",
        "care_instructions": "Đặt nơi có ánh sáng gián tiếp. Tưới khi lớp đất mặt khô, tránh để chậu đọng nước.",
        "light_requirement": LightRequirement.MEDIUM_LIGHT, "care_level": CareLevel.EASY,
        "sku": "KB-MONSTERA-M", "size": "M", "height_cm": 65,
        "price": 389000, "rental_price": 89000, "stock": 20,
        "image": "product-monstera.webp",
    },
    {
        "slug": "bang-singapore", "name": "Bàng Singapore", "category": "cay-trong-nha",
        "description": "Dáng cây thanh lịch cùng những chiếc lá lớn, phù hợp với không gian nhiều ánh sáng.",
        "care_instructions": "Đặt gần cửa sổ có ánh sáng gián tiếp. Tưới khi đất mặt khô và lau lá định kỳ.",
        "light_requirement": LightRequirement.MEDIUM_LIGHT, "care_level": CareLevel.MODERATE,
        "sku": "KB-FIDDLE-LEAF-L", "size": "L", "height_cm": 100,
        "price": 549000, "rental_price": 129000, "stock": 12,
        "image": "product-fiddle-leaf.webp",
    },
    {
        "slug": "luoi-ho-vien-vang", "name": "Lưỡi hổ viền vàng", "category": "cay-trong-nha",
        "description": "Lá vươn thẳng với viền vàng nổi bật, dễ bố trí trong nhiều góc nhỏ của ngôi nhà.",
        "care_instructions": "Cây chịu được ánh sáng yếu. Để đất khô giữa các lần tưới và dùng chậu thoát nước tốt.",
        "light_requirement": LightRequirement.LOW_LIGHT, "care_level": CareLevel.EASY,
        "sku": "KB-SNAKE-M", "size": "M", "height_cm": 60,
        "price": 248000, "rental_price": 59000, "stock": 25,
        "image": "product-snake.webp",
    },
    {
        "slug": "kim-tien", "name": "Kim tiền", "category": "cay-de-ban",
        "description": "Những nhánh lá xanh bóng mang lại một góc xanh gọn gàng trên bàn hoặc kệ trang trí.",
        "care_instructions": "Đặt ở nơi có ánh sáng gián tiếp hoặc bán râm. Chỉ tưới khi đất đã khô, tránh tưới quá nhiều.",
        "light_requirement": LightRequirement.LOW_LIGHT, "care_level": CareLevel.EASY,
        "sku": "KB-ZZ-M", "size": "M", "height_cm": 45,
        "price": 299000, "rental_price": 69000, "stock": 18,
        "image": "product-zz.webp",
    },
)

class Command(BaseCommand):
    help = "Seed demo categories, plants, sizes, photos and rentable plant assets."

    def handle(self, *args, **options):
        created = Counter()

        def ensure(model, defaults=None, **lookup):
            obj, is_new = model.objects.get_or_create(defaults=defaults or {}, **lookup)
            if is_new:
                created[model.__name__] += 1
            return obj, is_new

        with transaction.atomic():
            categories = {}
            for position, (slug, name, description) in enumerate(CATEGORIES):
                categories[slug], _ = ensure(Category, slug=slug, defaults={
                    "name": name, "description": description, "sort_order": position,
                    "image_url": IMAGE_PREFIX + CATEGORY_IMAGES[slug],
                })

            for item in PRODUCTS:
                plant, _ = ensure(Plants, slug=item["slug"], defaults={
                    "name": item["name"], "category": categories[item["category"]],
                    "description": item["description"], "care_guide": item["care_instructions"],
                    "light_requirement": item["light_requirement"], "care_level": item["care_level"],
                    "service_type": PlantServiceType.BOTH,
                })
                detail, _ = ensure(PlantsDetail, sku=item["sku"], defaults={
                    "plant": plant, "size": item["size"], "height": item["height_cm"],
                    "sale_price": item["price"], "rental_price": item["rental_price"],
                    "stock_quantity": item["stock"],
                })
                if detail.plant_id != plant.pk:
                    raise CommandError(f"Seed SKU {item['sku']} already belongs to another plant.")
                ensure(Media, plant_detail=detail, file_url=IMAGE_PREFIX + item["image"], defaults={
                    "is_primary": not detail.media.filter(is_primary=True).exists(),
                })
                for index in range(1, ASSETS_PER_VARIANT + 1):
                    asset, _ = ensure(PlantAsset, asset_code=f"DEMO-{item['sku']}-{index:02d}",
                                      defaults={"plant_detail": detail})
                    if asset.plant_detail_id != detail.pk:
                        raise CommandError(f"Seed asset {asset.asset_code} already belongs to another size.")

        total = sum(created.values())
        self.stdout.write(self.style.SUCCESS(f"Demo seed complete: {total} new records."))
        for model, count in sorted(created.items()):
            self.stdout.write(f"  {model}: {count}")
        if not total:
            self.stdout.write("Existing demo data preserved; no records added.")
