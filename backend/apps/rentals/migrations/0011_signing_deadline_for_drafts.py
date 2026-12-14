from datetime import timedelta

from django.db import migrations
from django.utils import timezone


def forwards(apps, schema_editor):
    # Hợp đồng dự thảo có sẵn được tính đủ 3 ngày kể từ lúc cập nhật, không bị hủy ngay.
    apps.get_model("rentals", "RentalContract").objects.filter(
        status="DRAFT", sign_deadline__isnull=True
    ).update(sign_deadline=timezone.now() + timedelta(days=3))


class Migration(migrations.Migration):
    dependencies = [("rentals", "0010_contract_signing")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
