import uuid
from django.db import models, transaction
from django.utils import timezone
from apps.common.models.base import UUIDTimeStampedModel
from .rental_contract import RentalContract
from apps.accounts.models import Staff


class ShipPlants(UUIDTimeStampedModel):
    """
    ShipPlants model for shipping and returning plants:
    Supports both direct purchase orders (orders.PurchaseOrder) and rental contracts (rentals.RentalContract).
    """
    class ShipType(models.TextChoices):
        PURCHASE = "PURCHASE", "Giao đơn mua cây"
        DELIVERY = "DELIVERY", "Giao cây thuê ban đầu"
        RETURN = "RETURN", "Thu hồi cây hết hạn"
        REPLACEMENT = "REPLACEMENT", "Giao đổi trả cây"

    class ShipStatus(models.TextChoices):
        PENDING = "PENDING", "Chưa phân công"
        ASSIGNED = "ASSIGNED", "Đã phân công"
        SHIPPING = "SHIPPING", "Đang vận chuyển"
        DELIVERED_PENDING_CONFIRM = "DELIVERED_PENDING_CONFIRM", "Chờ Admin xác nhận (POD)"
        DELIVERED = "DELIVERED", "Giao thành công"
        CANCELLED = "CANCELLED", "Hủy giao"

    ship_code = models.CharField(
        max_length=50,
        unique=True,
        db_index=True,
        verbose_name="Mã vận đơn",
    )
    purchase_order = models.ForeignKey(
        "orders.PurchaseOrder",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="ship_tasks",
        verbose_name="Đơn mua cây",
    )
    rental_contract = models.ForeignKey(
        RentalContract,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="ship_tasks",
        verbose_name="Hợp đồng thuê",
    )
    staff = models.ForeignKey(
        Staff,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="ship_tasks",
        verbose_name="Nhân viên vận chuyển",
    )
    ship_type = models.CharField(
        max_length=20,
        choices=ShipType.choices,
        default=ShipType.DELIVERY,
        verbose_name="Loại vận chuyển",
    )
    status = models.CharField(
        max_length=30,
        choices=ShipStatus.choices,
        default=ShipStatus.PENDING,
        db_index=True,
        verbose_name="Trạng thái giao nhận",
    )
    scheduled_date = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời gian dự kiến giao",
    )
    assigned_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm phân công",
    )
    # Nhân viên bấm "Nhận đơn" trước khi được bắt đầu giao. Lưu người nhận để khi
    # quản lý giao lại cho người khác thì đơn tự trở về trạng thái chưa nhận.
    accepted_by = models.ForeignKey(
        Staff,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="+",
        verbose_name="Nhân viên đã nhận đơn",
    )
    accepted_at = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời điểm nhận đơn",
    )
    delivered_date = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời gian giao thực tế",
    )
    confirmed_date = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name="Thời gian Admin xác nhận hoàn tất",
    )
    reschedule_count = models.PositiveSmallIntegerField(
        default=0,
        verbose_name="Số lần hẹn lại giao nhận",
    )
    delivery_address = models.TextField(
        verbose_name="Địa chỉ giao nhận",
    )
    recipient_name = models.CharField(
        max_length=255,
        verbose_name="Tên người nhận",
    )
    recipient_phone = models.CharField(
        max_length=20,
        verbose_name="Số điện thoại người nhận",
    )
    cod_amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền COD cần thu",
    )
    cod_collected = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền COD thực tế đã thu",
    )
    proof_image = models.TextField(
        blank=True,
        default="",
        verbose_name="Ảnh bằng chứng giao cây (POD)",
    )
    shipper_notes = models.TextField(
        blank=True,
        default="",
        verbose_name="Ghi chú từ Shipper",
    )
    admin_notes = models.TextField(
        blank=True,
        default="",
        verbose_name="Ghi chú đối soát từ Admin",
    )
    notes = models.TextField(
        blank=True,
        default="",
        verbose_name="Ghi chú giao nhận chung",
    )

    class Meta:
        db_table = "ship_plants"
        verbose_name = "Vận chuyển cây"
        verbose_name_plural = "Vận chuyển cây"
        ordering = ["-created_at"]

    @property
    def is_accepted(self) -> bool:
        return self.staff_id is not None and self.accepted_by_id == self.staff_id

    def save(self, *args, **kwargs):
        if not self.ship_code:
            self.ship_code = f"SHIP-{uuid.uuid4().hex[:8].upper()}"
        tracked = {"status", "staff", "staff_id", "accepted_by", "accepted_by_id", "scheduled_date"}
        update_fields = kwargs.get("update_fields")
        if update_fields is not None and not tracked.intersection(update_fields):
            return super().save(*args, **kwargs)
        with transaction.atomic():
            previous = (
                ShipPlants.objects.filter(pk=self.pk).values("status", "staff_id", "accepted_by_id", "scheduled_date").first()
                if not self._state.adding else None
            )
            super().save(*args, **kwargs)
            current = ShipPlants.objects.select_related("staff__user").get(pk=self.pk)
            now = timezone.now()
            events = []
            if previous is None:
                events.append(ShipmentEvent(kind=ShipmentEvent.Kind.CREATED, occurred_at=current.created_at))
            if current.scheduled_date and (previous is None or previous["scheduled_date"] != current.scheduled_date):
                events.append(ShipmentEvent(
                    kind=ShipmentEvent.Kind.SCHEDULED, occurred_at=now, scheduled_for=current.scheduled_date,
                ))
            if current.staff_id and (previous is None or previous["staff_id"] != current.staff_id):
                events.append(ShipmentEvent(
                    kind=ShipmentEvent.Kind.ASSIGNED, occurred_at=now,
                    staff_name=current.staff.user.full_name,
                ))
            if current.accepted_by_id and (previous is None or previous["accepted_by_id"] != current.accepted_by_id):
                events.append(ShipmentEvent(
                    kind=ShipmentEvent.Kind.ACCEPTED, occurred_at=current.accepted_at or now,
                    staff_name=current.accepted_by.user.full_name,
                ))
            if previous is not None and previous["status"] != current.status:
                kind = {
                    self.ShipStatus.SHIPPING: ShipmentEvent.Kind.SHIPPING,
                    self.ShipStatus.DELIVERED_PENDING_CONFIRM: ShipmentEvent.Kind.HANDOVER,
                    self.ShipStatus.DELIVERED: ShipmentEvent.Kind.DELIVERED,
                    self.ShipStatus.CANCELLED: ShipmentEvent.Kind.CANCELLED,
                }.get(current.status)
                if kind:
                    events.append(ShipmentEvent(kind=kind, occurred_at=now))
            if events:
                for event in events:
                    event.shipment = current
                ShipmentEvent.objects.bulk_create(events)

    def __str__(self):
        target = self.purchase_order.order_code if self.purchase_order else (self.rental_contract.contract_code if self.rental_contract else "")
        return f"{self.ship_code} - {target} ({self.get_ship_type_display()} - {self.get_status_display()})"


class ShipmentEvent(models.Model):
    class Kind(models.TextChoices):
        CREATED = "CREATED", "Đã tạo vận đơn"
        SCHEDULED = "SCHEDULED", "Đã cập nhật lịch giao"
        ASSIGNED = "ASSIGNED", "Đã phân công"
        ACCEPTED = "ACCEPTED", "Nhân viên đã nhận đơn"
        SHIPPING = "SHIPPING", "Đang giao"
        HANDOVER = "HANDOVER", "Đã gửi biên bản giao"
        DELIVERED = "DELIVERED", "Giao hoàn tất"
        CANCELLED = "CANCELLED", "Đã hủy vận đơn"

    shipment = models.ForeignKey(ShipPlants, on_delete=models.CASCADE, related_name="events")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    occurred_at = models.DateTimeField(default=timezone.now)
    scheduled_for = models.DateTimeField(null=True, blank=True)
    staff_name = models.CharField(max_length=255, blank=True, default="")

    class Meta:
        ordering = ["occurred_at", "id"]
