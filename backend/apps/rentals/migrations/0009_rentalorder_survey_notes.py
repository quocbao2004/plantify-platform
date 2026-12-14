from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("rentals", "0008_contract_rental_term")]

    operations = [
        migrations.AddField(
            model_name="rentalorder",
            name="survey_notes",
            field=models.TextField(blank=True, verbose_name="Ghi chú khảo sát"),
        ),
    ]
