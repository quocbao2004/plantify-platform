from django.db import migrations

OLD_INTRO = "3.3. Bên B chọn một trong hai hình thức trả tiền thuê và không đổi trong thời hạn hợp đồng:"
OLD_CHOICES = ("☐ Trả trước toàn bộ", "☐ Trả theo tháng")


def plain_text(node):
    return node.get("text", "") + "".join(plain_text(child) for child in node.get("content") or [])


def payment_plan_paragraph():
    return {
        "type": "paragraph",
        "attrs": {"textAlign": None, "indent": 0},
        "content": [
            {"type": "text", "text": "3.3. Bên B trả tiền thuê theo hình thức: "},
            {
                "type": "variable",
                "attrs": {"key": "contract.payment_plan", "format": "default", "condition": "always"},
                "marks": [{"type": "bold"}],
            },
            {"type": "text", "text": ". Hình thức này không đổi trong thời hạn hợp đồng."},
        ],
    }


def use_payment_plan(apps, schema_editor):
    """Print the plan chosen by the customer, unless an admin has reworded the clause."""
    ContractTemplate = apps.get_model("rentals", "ContractTemplate")
    for template in ContractTemplate.objects.filter(kind="CONTRACT"):
        blocks = template.content.get("content") or []
        for index, (intro, choices) in enumerate(zip(blocks, blocks[1:])):
            parts = tuple(part.strip() for part in plain_text(choices).split("  ") if part.strip())
            if plain_text(intro).strip() == OLD_INTRO and parts == OLD_CHOICES:
                blocks[index:index + 2] = [payment_plan_paragraph()]
                template.save(update_fields=["content"])
                break


class Migration(migrations.Migration):
    dependencies = [("rentals", "0006_rental_request_fields")]

    operations = [migrations.RunPython(use_payment_plan, migrations.RunPython.noop)]
