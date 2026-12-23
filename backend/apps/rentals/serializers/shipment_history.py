def shipment_history(shipments):
    """Các mốc đã ghi nhận của từng vận đơn, kể cả lần giao bị hủy."""
    return [
        {
            "ship_code": shipment.ship_code,
            "ship_type": shipment.ship_type,
            "ship_type_display": shipment.get_ship_type_display(),
            "status": shipment.status,
            "status_display": shipment.get_status_display(),
            "scheduled_date": shipment.scheduled_date,
            "proof_image": shipment.proof_image or "",
            "events": [
                {
                    "id": event.pk,
                    "kind": event.kind,
                    "label": event.get_kind_display(),
                    "occurred_at": event.occurred_at,
                    "scheduled_for": event.scheduled_for,
                    "staff_name": event.staff_name,
                }
                for event in shipment.events.all()
            ],
        }
        for shipment in shipments
    ]
