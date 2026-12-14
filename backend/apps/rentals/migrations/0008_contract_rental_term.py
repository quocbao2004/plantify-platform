from django.db import migrations

OLD_KEY = "contract.rental_months"
NEW_KEY = "contract.rental_term"
OLD_UNIT = " tháng"


def use_rental_term(node):
    """The new field prints its own unit ("2 tháng 5 ngày"), so drop the one typed after it."""
    changed = False
    children = node.get("content") or []
    for index, child in enumerate(children):
        if child.get("type") == "variable" and child["attrs"]["key"] == OLD_KEY:
            child["attrs"]["key"] = NEW_KEY
            changed = True
            following = children[index + 1] if index + 1 < len(children) else {}
            if following.get("text", "").startswith(OLD_UNIT):
                following["text"] = following["text"][len(OLD_UNIT):]
        elif use_rental_term(child):
            changed = True
    # Trình soạn thảo không nhận nút chữ rỗng.
    if changed:
        node["content"] = [item for item in children if item.get("text") != ""]
    return changed


def forwards(apps, schema_editor):
    templates = apps.get_model("rentals", "ContractTemplate").objects.all()
    # Hợp đồng đã ký giữ nguyên bản in đã chốt.
    drafts = apps.get_model("rentals", "RentalContract").objects.filter(status="DRAFT")
    for document in (*templates, *drafts):
        if use_rental_term(document.content or {}):
            document.save(update_fields=["content"])


class Migration(migrations.Migration):
    dependencies = [("rentals", "0007_template_payment_plan")]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
