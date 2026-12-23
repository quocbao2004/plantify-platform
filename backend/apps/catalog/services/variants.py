"""Đồng bộ các phân loại (size) của một cây từ form quản trị.

Mỗi size có giá bán, giá thuê và tồn kho riêng. Form gửi lên toàn bộ danh sách
size: size có ``id`` được cập nhật, size không có ``id`` được tạo mới, size
đang có nhưng không còn trong danh sách sẽ bị xóa (trừ khi đã có cây thực tế
hoặc đơn hàng gắn với nó).
"""

import re
import uuid

from django.db.models import ProtectedError
from rest_framework import serializers

from apps.catalog.constants.choices import PlantServiceType
from apps.catalog.models import Media, PlantsDetail
from apps.catalog.utils.plant_code import (
    generate_plant_assets_for_detail,
    generate_plant_code_prefix,
    remove_vietnamese_accents,
)

SIZE_IN_USE = "Không thể xóa size {size}: đã có cây trong kho hoặc đơn hàng của size này."


def _variant_sku(prefix: str, size: str) -> str:
    size_part = re.sub(r"[^A-Za-z0-9]", "", remove_vietnamese_accents(size)).upper() or "STD"
    sku = f"SKU-{prefix}-{size_part}"
    if PlantsDetail.objects.filter(sku=sku).exists():
        sku = f"{sku}-{uuid.uuid4().hex[:4].upper()}"
    return sku


def _top_up_assets(detail: PlantsDetail, prefix: str) -> None:
    """Sinh thêm mã cây khi tồn kho mới lớn hơn số cây thực tế đang có."""
    missing = detail.stock_quantity - detail.assets.count()
    if missing > 0:
        generate_plant_assets_for_detail(plant_detail=detail, quantity=missing, prefix=prefix)


def _delete_variant(detail: PlantsDetail, keeper: PlantsDetail) -> None:
    if detail.assets.exists():
        raise serializers.ValidationError({"variant_items": SIZE_IN_USE.format(size=detail.size)})
    # Ảnh của cây gắn vào một size; chuyển sang size còn lại để không mất ảnh.
    Media.objects.filter(plant_detail=detail).update(plant_detail=keeper)
    try:
        detail.delete()
    except ProtectedError:
        raise serializers.ValidationError({"variant_items": SIZE_IN_USE.format(size=detail.size)})


def sync_plant_variants(plant, items: list[dict]) -> list[PlantsDetail]:
    """Ghi danh sách size của cây. Gọi bên trong một transaction."""
    prefix = generate_plant_code_prefix(plant.name)
    rent_allowed = plant.service_type != PlantServiceType.BUY_ONLY
    existing = {d.pk: d for d in plant.details.all()}

    saved = []
    for item in items:
        values = {
            "size": item["size"],
            "height": item.get("height"),
            "sale_price": item.get("sale_price") or 0,
            "rental_price": (item.get("rental_price") or 0) if rent_allowed else 0,
            "stock_quantity": item.get("stock_quantity") or 0,
        }
        detail = existing.pop(item["id"], None) if item.get("id") else None
        if detail is None:
            detail = PlantsDetail.objects.create(
                plant=plant,
                sku=_variant_sku(prefix, values["size"]),
                status=PlantsDetail.PlantStatus.AVAILABLE,
                **values,
            )
        else:
            for field, value in values.items():
                setattr(detail, field, value)
            detail.save(update_fields=[*values, "updated_at"])
        _top_up_assets(detail, prefix)
        saved.append(detail)

    for detail in existing.values():
        _delete_variant(detail, keeper=saved[0])
    return saved
