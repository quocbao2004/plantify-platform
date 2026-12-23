"""Điền thông tin mẫu vào các ô còn trống của bên cho thuê để hợp đồng không in "......" (bản demo).

Chỉ điền ô trống, không ghi đè thông tin quản lý đã nhập.
"""
from django.db import migrations

SAMPLE_LESSOR = {
    "name": "K&B Plants",
    "address": "12 Đường số 3, Phường Tân Định, Quận 1, TP. Hồ Chí Minh",
    "tax_code": "0319999999",
    "representative": "Nguyễn Văn An",
    "position": "Giám đốc",
    "phone": "1900 6868",
    "email": "lienhe@kbplants.test",
    "bank_account": "0123456789",
    "bank_name": "Vietcombank - Chi nhánh TP. Hồ Chí Minh",
}


def fill(apps, schema_editor):
    LessorProfile = apps.get_model("rentals", "LessorProfile")
    profile = LessorProfile.objects.first() or LessorProfile()
    for name, value in SAMPLE_LESSOR.items():
        if not (getattr(profile, name) or "").strip():
            setattr(profile, name, value)
    profile.save()


class Migration(migrations.Migration):
    dependencies = [
        ("rentals", "0028_care_item_damage_assessment"),
    ]

    operations = [migrations.RunPython(fill, migrations.RunPython.noop)]
