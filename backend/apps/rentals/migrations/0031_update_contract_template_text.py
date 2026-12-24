"""Cập nhật câu chữ mẫu hợp đồng: phí giao theo quận, và bồi thường theo giá trị cây.

Cây chỉ cho thuê không có giá bán, nên hợp đồng gọi mức tính bồi thường là "giá trị cây".
"""
from django.db import migrations

REPLACEMENTS = (
    (
        "Phí giao lần đầu trong nội thành là 150.000 đồng, miễn phí khi",
        "Phí giao lần đầu tính theo quận, huyện của địa điểm đặt cây và được ghi trong đơn thuê, miễn phí khi",
    ),
    ("mức bồi thường tính theo giá bán của cây tại Điều 1", "mức bồi thường tính theo giá trị cây ghi tại Điều 1"),
    ("nứt chậu): 20% giá bán", "nứt chậu): 20% giá trị cây"),
    ("thối rễ): 50% giá bán", "thối rễ): 50% giá trị cây"),
    ("chết hoặc mất: 100% giá bán", "chết hoặc mất: 100% giá trị cây"),
)


def _replace(node, pairs):
    if isinstance(node, str):
        for old, new in pairs:
            node = node.replace(old, new)
        return node
    if isinstance(node, list):
        return [_replace(item, pairs) for item in node]
    if isinstance(node, dict):
        return {key: _replace(value, pairs) for key, value in node.items()}
    return node


def _update(apps, pairs):
    # Chỉ sửa mẫu dùng cho hợp đồng mới; hợp đồng đã lập giữ nguyên nội dung khách đã xem.
    for template in apps.get_model("rentals", "ContractTemplate").objects.all():
        content = _replace(template.content, pairs)
        if content != template.content:
            template.content = content
            template.save(update_fields=["content"])


def forwards(apps, schema_editor):
    _update(apps, REPLACEMENTS)


def backwards(apps, schema_editor):
    _update(apps, [(new, old) for old, new in REPLACEMENTS])


class Migration(migrations.Migration):
    dependencies = [("rentals", "0030_unify_status_labels")]
    operations = [migrations.RunPython(forwards, backwards)]
