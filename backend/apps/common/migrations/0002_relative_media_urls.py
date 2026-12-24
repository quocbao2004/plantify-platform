"""Bỏ host localhost khỏi URL ảnh upload cũ: http://localhost:8001/media/x.jpg -> /media/x.jpg.

Chỉ đổi link trỏ tới máy local; link ngoài (CDN, https://...) giữ nguyên. Chạy lại nhiều lần vẫn an toàn.
"""
import re

from django.db import migrations

LOCAL_MEDIA_URL = re.compile(r"^https?://(?:localhost|127\.0\.0\.1)(?::\d+)?(?=/media/)")

FIELDS = [
    ("catalog", "Category", "image_url"),
    ("catalog", "Media", "file_url"),
    ("orders", "ReturnRequest", "proof_images"),
    ("payments", "Refund", "receipt_image"),
    ("rentals", "MaintenanceTask", "proof_image"),
    ("rentals", "MaintenanceTaskItem", "photo"),
    ("rentals", "PlantDamageReport", "evidence_photo"),
    ("rentals", "RentalHandover", "items"),
    ("rentals", "RentalReturn", "items"),
    ("rentals", "ShipPlants", "proof_image"),
]


def to_relative(value):
    if isinstance(value, str):
        return LOCAL_MEDIA_URL.sub("", value)
    if isinstance(value, list):
        return [to_relative(item) for item in value]
    if isinstance(value, dict):
        return {key: to_relative(item) for key, item in value.items()}
    return value


def strip_local_host(apps, schema_editor):
    db = schema_editor.connection.alias
    for app_label, model_name, field in FIELDS:
        rows = apps.get_model(app_label, model_name).objects.using(db)
        for pk, value in list(rows.values_list("pk", field)):
            relative = to_relative(value)
            if relative != value:
                # update() để không đổi updated_at của dữ liệu cũ.
                rows.filter(pk=pk).update(**{field: relative})


class Migration(migrations.Migration):
    dependencies = [
        ("common", "0001_protect_django_tables"),
        ("catalog", "0007_rental_buyouts"),
        ("orders", "0003_merge_0002_checkout_0002_returnrequest"),
        ("payments", "0004_rental_buyouts"),
        ("rentals", "0028_care_item_damage_assessment"),
    ]

    operations = [migrations.RunPython(strip_local_host, migrations.RunPython.noop)]
