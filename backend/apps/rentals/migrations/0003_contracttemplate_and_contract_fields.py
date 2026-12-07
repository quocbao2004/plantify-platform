from django.db import migrations, models
import django.db.models.deletion
import uuid


class Migration(migrations.Migration):

    dependencies = [
        ("rentals", "0002_shipplants_purchase_order"),
    ]

    operations = [
        migrations.CreateModel(
            name="ContractTemplate",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("created_at", models.DateTimeField(auto_now_add=True, db_index=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("name", models.CharField(max_length=255, verbose_name="Tên mẫu tài liệu")),
                ("description", models.TextField(blank=True, default="", verbose_name="Mô tả")),
                ("content_html", models.TextField(verbose_name="Nội dung mẫu hợp đồng (HTML + {{biến}})")),
                ("header_text", models.CharField(blank=True, default="", max_length=255, verbose_name="Đầu trang (Header)")),
                ("footer_text", models.CharField(blank=True, default="", max_length=255, verbose_name="Chân trang (Footer)")),
                ("repeat_header_footer", models.BooleanField(default=True, verbose_name="Lặp lại đầu/chân trang trên mọi trang")),
                ("is_default", models.BooleanField(db_index=True, default=False, verbose_name="Mẫu mặc định")),
            ],
            options={
                "verbose_name": "Mẫu hợp đồng thuê",
                "verbose_name_plural": "Mẫu hợp đồng thuê",
                "db_table": "contract_templates",
                "ordering": ["-is_default", "-updated_at"],
            },
        ),
        migrations.AddField(
            model_name="rentalcontract",
            name="contract_data",
            field=models.JSONField(blank=True, default=dict, verbose_name="Dữ liệu thuộc tính động của hợp đồng"),
        ),
        migrations.AddField(
            model_name="rentalcontract",
            name="template",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="contracts",
                to="rentals.contracttemplate",
                verbose_name="Mẫu hợp đồng sử dụng",
            ),
        ),
    ]
