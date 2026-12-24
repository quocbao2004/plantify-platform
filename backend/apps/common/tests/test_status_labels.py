import json

from django.conf import settings
from django.test import SimpleTestCase

from apps.catalog.models import PlantAsset
from apps.orders.models import PurchaseOrder, ReturnRequest
from apps.rentals.models import (
    MaintenanceTask,
    MaintenanceTaskItem,
    PlantDamageReport,
    RentalBuyout,
    RentalContract,
    RentalExtension,
    RentalInvoice,
    RentalOrder,
    ShipPlants,
)

LABELS_FILE = settings.BASE_DIR.parent / "frontend/src/constants/statusLabels.json"
SOURCES = [
    ("order", PurchaseOrder, "status"),
    ("return", ReturnRequest, "status"),
    ("shipment", ShipPlants, "status"),
    ("rental", RentalOrder, "status"),
    ("contract", RentalContract, "status"),
    ("extension", RentalExtension, "status"),
    ("invoice", RentalInvoice, "status"),
    ("buyout", RentalBuyout, "status"),
    ("damage", PlantDamageReport, "status"),
    ("care", MaintenanceTask, "status"),
    ("careHealth", MaintenanceTask, "health_status"),
    ("careHealth", MaintenanceTaskItem, "health_status"),
    ("asset", PlantAsset, "status"),
    ("assetHealth", PlantAsset, "health_condition"),
]


class StatusLabelsTests(SimpleTestCase):
    def test_backend_and_frontend_use_the_same_status_names(self):
        labels = json.loads(LABELS_FILE.read_text(encoding="utf-8"))
        self.assertEqual(set(labels), {group for group, _, _ in SOURCES})
        for group, model, field in SOURCES:
            with self.subTest(f"{model.__name__}.{field}"):
                choices = {key: str(label) for key, label in model._meta.get_field(field).choices if key}
                self.assertEqual(choices, labels[group])
